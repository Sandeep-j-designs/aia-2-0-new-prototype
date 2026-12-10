"use client"

import * as React from "react"
import Link from "next/link"
import { format } from "date-fns"
import { useFormContext, useWatch } from "react-hook-form"

import { cn } from "@/lib/utils"
import { formatINR } from "@/lib/format"
import { findOption } from "@/lib/options"
import { items as itemMasters } from "@/lib/purchase-voucher/masters"
import {
  isBlankItemLine,
  type PurchaseVoucher,
} from "@/lib/purchase-voucher/schema"
import { itemAmount } from "@/lib/purchase-voucher/totals"
import { useMasters } from "@/components/purchase-voucher/masters-provider"
import type { LineLink } from "@/lib/purchase-orders/links"
import {
  billLines,
  checkLines,
  lineBillable,
  openOrders,
  ordersByRef,
  pairAll,
  suggestOrders,
  worstSeverity,
  type Flag,
  type LineCheck,
  type Pair,
  type Suggestion,
} from "@/lib/purchase-orders/matching"
import {
  lineQuantities,
  orderLines,
  statusOf,
  type OrderStatus,
  type PurchaseOrder,
} from "@/lib/purchase-orders/orders"
import { ChevronDownIcon, ExternalLinkIcon } from "@/components/icons"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { TextField } from "@/components/form/text-field"
import { useReading } from "@/components/form/reading"
import { useOrders } from "./orders-provider"
import { useCan } from "@/components/rbac/role-provider"

/**
 * How the bill stands against its orders:
 * - confirmed: someone linked them in review (or it was approved linked)
 * - ref: not decided yet, but the PO nos. on the bill match exactly
 * - unordered: someone said it wasn't ordered
 * - undecided: no PO no. match; open orders, if any, wait for a click
 */
export type MatchHow = "confirmed" | "ref" | "unordered" | "undecided"

export type Match = {
  how: MatchHow
  /** Every order the bill is on, oldest first. */
  orders: PurchaseOrder[]
  /** The first of them, for single-order callers. */
  po?: PurchaseOrder
  pairs: Record<number, Pair>
  checks: LineCheck[]
  /** Closest open orders while nothing is linked (Neo reads these). */
  suggestions: Suggestion[]
  /** Every open order from the vendor that the bill isn't on yet. */
  open: Suggestion[]
  /** Orders the PO no. field quotes. */
  quoted: string[]
}

/** Works out the bill's orders, line pairs and flags from its values. */
export function resolveMatch(
  store: { orders: PurchaseOrder[]; links: LineLink[] },
  voucher: Partial<PurchaseVoucher>,
  billId?: string
): Match {
  const { orders, links } = store
  const vendorId = voucher.vendorId ?? ""
  const others = billId
    ? links.filter((link) => link.from.docId !== billId)
    : links
  const quoted = ordersByRef(orders, vendorId, voucher.poNo).map((o) => o.id)

  // Someone's pick wins; then an approved bill's own links; then the PO
  // nos. printed on the bill.
  const picked =
    voucher.orderIds ??
    (voucher.orderId === undefined
      ? undefined
      : voucher.orderId
        ? [voucher.orderId]
        : [])
  const linked = billId
    ? [
        ...new Set(
          links
            .filter((l) => l.from.docId === billId && l.to.kind === "po")
            .map((l) => l.to.docId)
        ),
      ]
    : []
  let how: MatchHow
  let ids: string[]
  if (picked !== undefined) {
    ids = picked
    how = ids.length ? "confirmed" : "unordered"
  } else if (linked.length) {
    ids = linked
    how = "confirmed"
  } else {
    ids = quoted
    how = ids.length ? "ref" : "undecided"
  }
  // A line pointed at an order brings that order onto the bill.
  for (const line of voucher.items ?? [])
    if (line?.orderId && !ids.includes(line.orderId)) {
      ids = [...ids, line.orderId]
      if (how !== "ref") how = "confirmed"
    }

  const pos = orders
    .filter((o) => ids.includes(o.id) && o.vendorId === vendorId)
    .sort((a, b) => (a.poDate?.getTime() ?? 0) - (b.poDate?.getTime() ?? 0))
  if (!pos.length && how !== "unordered") how = "undecided"
  const pairs = pos.length ? pairAll(pos, others, voucher) : {}
  return {
    how,
    orders: pos,
    po: pos[0],
    pairs,
    checks: pos.length ? checkLines(pos, links, voucher, pairs, billId) : [],
    suggestions:
      how === "undecided" ? suggestOrders(orders, others, voucher) : [],
    open: vendorId
      ? openOrders(
          orders,
          others,
          voucher,
          pos.map((o) => o.id)
        )
      : [],
    quoted,
  }
}

/** The voucher as it's approved: its orders and each line's place on them. */
export function withMatch(voucher: PurchaseVoucher, match: Match) {
  return {
    ...voucher,
    orderIds: match.orders.map((o) => o.id),
    orderId: match.po?.id ?? "",
    items: voucher.items.map((line, index) => ({
      ...line,
      orderId: match.pairs[index]?.orderId ?? line.orderId,
      orderLineId: match.pairs[index]?.lineId ?? "",
    })),
  }
}

/** The match for the form it sits in, recomputed as the form changes. */
export function useBillMatch(billId?: string) {
  const store = useOrders()
  const { control, getValues } = useFormContext<PurchaseVoucher>()
  // Every value the match reads, so it recomputes as the form changes.
  useWatch({
    control,
    name: ["vendorId", "poNo", "orderId", "orderIds", "items"],
  })
  const voucher = getValues()
  return { voucher, match: resolveMatch(store, voucher, billId) }
}

const date = (value?: Date) => (value ? format(value, "dd-MM-yyyy") : "—")
const qty = (value: number, unit?: string) =>
  `${value.toLocaleString("en-IN")}${unit ? ` ${unit}` : ""}`
const plural = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`

/** Receipt notes behind one PO line, as Tally's Tracking No. would show. */
function receiptsOn(links: LineLink[], orderId: string, lineId?: string) {
  return [
    ...new Set(
      links
        .filter(
          (l) =>
            l.from.kind === "grn" &&
            l.to.docId === orderId &&
            (lineId === undefined || l.to.lineId === lineId)
        )
        .map((l) => l.from.docNo)
    ),
  ]
}

/**
 * An order's lines with what each can still be billed for (Zoho's
 * "Quantity yet to receive" in the PO picker, here as still to bill).
 */
function openLines(po: PurchaseOrder, links: LineLink[]) {
  const quantities = lineQuantities(po, links)
  return orderLines(po.order).map((line, i) => ({
    line,
    q: quantities[i],
    billable: lineBillable(quantities[i]),
  }))
}

/**
 * The bill's purchase orders, under Bill Details: the PO nos. it quotes,
 * each linked order with its lines beside the bill's and the differences
 * flagged amber or red, and the vendor's other open orders one click away
 * (Zoho's "Include n open POs"). A bill can be on several orders. Nothing
 * here holds approval (PRD Phase 1); Approve asks once more when there are
 * differences.
 */
export function OrderMatchCard({
  billId,
  appendLines = false,
}: {
  billId?: string
  /**
   * A bill typed in by hand takes the lines of the orders it's linked to,
   * as Zoho and Tally fill them. An uploaded bill keeps the invoice's
   * lines; orders only explain them.
   */
  appendLines?: boolean
}) {
  const store = useOrders()
  const mayConfirm = useCan("links.confirm")
  // Reading, or a role that can't confirm links: no link buttons.
  const reading = useReading() || !mayConfirm
  const { control, setValue, getValues } = useFormContext<PurchaseVoucher>()
  const { voucher, match } = useBillMatch(billId)
  const [choosing, setChoosing] = React.useState(false)
  const worst = worstSeverity(match.checks)
  // The live list: a vendor created on this bill has a name too.
  const { vendors } = useMasters()
  const vendor = findOption(vendors, voucher.vendorId ?? "")?.label
  const others = billId
    ? store.links.filter((l) => l.from.docId !== billId)
    : store.links

  /** Sets the bill's orders; lines on an order that's gone go back to auto. */
  function setOrders(ids: string[] | undefined) {
    const items = getValues("items")
    items.forEach((line, index) => {
      if (line.orderId && !ids?.includes(line.orderId)) {
        setValue(`items.${index}.orderId`, undefined)
        setValue(`items.${index}.orderLineId`, "")
      }
    })
    setValue("orderIds", ids, { shouldDirty: true })
  }

  function addOrders(picked: PurchaseOrder[]) {
    setOrders([
      ...match.orders.map((o) => o.id),
      ...picked.map((o) => o.id),
    ])
    if (!appendLines) return
    // Typed bill: bring in each order line that isn't on the bill yet.
    const items = getValues("items").filter((l) => !isBlankItemLine(l))
    const taken = new Set(Object.values(match.pairs).map((p) => p.lineId))
    const added = picked.flatMap((po) =>
      openLines(po, others)
        .filter(
          ({ line, billable }) =>
            billable > 0 &&
            !taken.has(line.lineId ?? "") &&
            !items.some((l) => l.itemId === line.itemId && !l.orderId)
        )
        .map(({ line, billable }) => {
          const next = { ...line, qty: String(billable) }
          return {
            ...next,
            lineId: undefined,
            orderId: po.id,
            orderLineId: line.lineId ?? "",
            amount: itemAmount(next),
          }
        })
    )
    if (added.length)
      setValue("items", [...items, ...added], { shouldDirty: true })
  }

  if (!voucher.vendorId) return null

  const unplaced = match.checks.filter((c) => !c.orderId)
  const notOrdered = billLines(voucher).filter(
    ({ line }) => line.orderId === ""
  )
  const leftOn = (po: PurchaseOrder) =>
    openLines(po, others).filter(({ billable }) => billable > 0).length
  const openToBill = match.open.reduce((total, { po }) => total + leftOn(po), 0)
  const closed =
    match.open.length || match.orders.length
      ? []
      : store.orders.filter((o) => o.vendorId === voucher.vendorId)
  const unordered = match.how === "unordered"
  const ref = voucher.poNo?.trim()
  const notFound = ref && !match.quoted.length ? `No order ${ref} from ${vendor}. ` : ""
  const receipts = [
    ...new Set(
      match.checks.flatMap((c) =>
        c.orderId ? receiptsOn(store.links, c.orderId, c.poLineId) : []
      )
    ),
  ]

  // The row's value: what the bill is linked to, then one quiet line on how
  // or what's left. Everything else lives in the menu.
  let value: React.ReactNode
  let detail: React.ReactNode
  if (unordered) {
    value = "Not ordered"
    detail = "Posts as a normal purchase."
  } else if (match.orders.length) {
    value = match.orders.map((po, i) => (
      <React.Fragment key={po.id}>
        {i > 0 && ", "}
        <OrderLink po={po} />
      </React.Fragment>
    ))
    const how = match.orders.every((o) => match.quoted.includes(o.id))
      ? "Matched by the PO no. on the bill"
      : `${notFound}Linked by hand`
    detail = (
      <>
        {how}
        {receipts.length > 0 && (
          <>
            {" · received on "}
            {receipts.map((no, i) => (
              <React.Fragment key={no}>
                {i > 0 && ", "}
                <span className="whitespace-nowrap">{no}</span>
              </React.Fragment>
            ))}
          </>
        )}
        {worst ? (
          <span className={tone(worst)}>
            {" · "}
            {plural(countFlags(match.checks), "difference")} from the order
          </span>
        ) : (
          " · matches the order"
        )}
      </>
    )
  } else if (match.open.length) {
    value = "None yet"
    detail = `${notFound}${plural(match.open.length, "open order")} from ${vendor}${
      openToBill ? ` · ${plural(openToBill, "item")} left to bill` : ""
    }`
  } else {
    value = "None"
    detail = closed.length ? (
      <ClosedOrders orders={closed} links={others} />
    ) : (
      `${notFound}${vendor} has no purchase orders. This bill posts as a normal purchase.`
    )
  }

  const row = "flex min-h-14 items-start gap-4 px-4 py-3"
  const key = "w-32 shrink-0 pt-px text-label-medium text-label"

  return (
    <Card>
      <CardHeader>
        <CardTitle>Purchase Orders</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <dl className="divide-y rounded-lg border">
          <div className={row}>
            <dt className={key}>Linked order</dt>
            <dd className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-body-medium">{value}</span>
              <span className="text-body-small text-label">{detail}</span>
            </dd>
            {!reading && (match.open.length > 0 || match.orders.length > 0 || unordered) && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="outline" size="sm" className="shrink-0">
                    {match.orders.length || unordered ? "Change" : "Choose order"}
                    <ChevronDownIcon />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-72">
                  {match.open.length > 0 && (
                    <>
                      <DropdownMenuLabel>
                        {match.orders.length ? "Add an open order" : `Open orders from ${vendor}`}
                      </DropdownMenuLabel>
                      {match.open.map(({ po }) => (
                        <DropdownMenuItem key={po.id} onSelect={() => addOrders([po])}>
                          <span className="flex min-w-0 flex-1 justify-between gap-4">
                            <span>{po.poNo}</span>
                            <span className="text-label tabular-nums">
                              {leftOn(po) ? `${plural(leftOn(po), "item")} left` : "nothing left"}
                            </span>
                          </span>
                        </DropdownMenuItem>
                      ))}
                      {match.open.length > 1 && (
                        <DropdownMenuItem onSelect={() => setChoosing(true)}>
                          Choose several…
                        </DropdownMenuItem>
                      )}
                    </>
                  )}
                  {match.orders.length > 0 && (
                    <>
                      {match.open.length > 0 && <DropdownMenuSeparator />}
                      {match.orders.map((po) => (
                        <DropdownMenuItem
                          key={po.id}
                          onSelect={() =>
                            setOrders(match.orders.filter((o) => o.id !== po.id).map((o) => o.id))
                          }
                        >
                          Unlink {po.poNo}
                        </DropdownMenuItem>
                      ))}
                    </>
                  )}
                  <DropdownMenuSeparator />
                  {unordered ? (
                    <DropdownMenuItem onSelect={() => setOrders(undefined)}>
                      Undo not ordered
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem onSelect={() => setOrders([])}>
                      <span className="flex flex-col">
                        Not ordered
                        <span className="text-body-small text-label">
                          Post as a normal purchase
                        </span>
                      </span>
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
          <div className={cn(row, "items-center")}>
            {/* The field carries its own (visually hidden) label. */}
            <dt aria-hidden className={cn(key, "pt-0")}>
              PO no. on bill
            </dt>
            <dd className="max-w-64 min-w-0 flex-1">
              <TextField
                control={control}
                name="poNo"
                label="PO no. on bill"
                hideLabel
                placeholder="As printed on the bill"
              />
            </dd>
          </div>
        </dl>

        {match.orders.map((po) => (
          <OrderBlock
            key={po.id}
            po={po}
            match={match}
            showHeader={match.orders.length > 1}
          />
        ))}

        {unplaced.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-body-medium">
              Not on {match.orders.length === 1 ? match.orders[0].poNo : "these orders"}
              <span className="text-label">
                {" · "}pick an order on the line, or mark it not ordered
              </span>
            </p>
            <ChecksTable checks={unplaced} />
          </div>
        )}

        {notOrdered.length > 0 && match.orders.length > 0 && (
          <p className="text-body-small text-label">
            {plural(notOrdered.length, "line")} marked not ordered:{" "}
            {notOrdered
              .map(({ index }) => `line ${index + 1}`)
              .join(", ")}
            . {notOrdered.length === 1 ? "It posts" : "They post"} as a normal
            purchase.
          </p>
        )}
      </CardContent>

      <OpenOrdersDialog
        open={choosing}
        onOpenChange={setChoosing}
        vendor={vendor ?? "this vendor"}
        choices={match.open}
        links={others}
        appendLines={appendLines}
        preselect={
          match.orders.length ? [] : match.suggestions.slice(0, 1).map((s) => s.po.id)
        }
        onLink={(picked) => {
          addOrders(picked)
          setChoosing(false)
        }}
      />
    </Card>
  )
}

const countFlags = (checks: LineCheck[]) =>
  checks.reduce((total, c) => total + c.flags.length, 0)

const CLOSED_WHY: Partial<Record<OrderStatus, string>> = {
  draft: "still a draft (raise it to bill against it)",
  done: "fully billed",
  "on-hold": "on hold",
  "short-closed": "closed short",
  cancelled: "cancelled",
}

/**
 * A vendor whose orders can't take this bill: each one and why, so "no
 * open orders" never reads as "no orders".
 */
function ClosedOrders({
  orders,
  links,
}: {
  orders: PurchaseOrder[]
  links: LineLink[]
}) {
  const newest = [...orders].sort(
    (a, b) => (b.poDate?.getTime() ?? 0) - (a.poDate?.getTime() ?? 0)
  )
  const shown = newest.slice(0, 3)
  return (
    <>
      {shown.map((po, i) => (
        <React.Fragment key={po.id}>
          {i > 0 && "; "}
          <OrderLink po={po} /> is {CLOSED_WHY[statusOf(po, links)] ?? "closed"}
        </React.Fragment>
      ))}
      {newest.length > shown.length &&
        `; ${plural(newest.length - shown.length, "older order")}`}
      . This bill posts as a normal purchase.
    </>
  )
}

/** One linked order: where it came from, then its lines beside the bill's. */
function OrderBlock({
  po,
  match,
  showHeader,
}: {
  po: PurchaseOrder
  match: Match
  /** Only with several orders: one order is already named above. */
  showHeader: boolean
}) {
  const store = useOrders()
  const checks = match.checks.filter((c) => c.orderId === po.id)
  const receipts = [
    ...new Set(
      checks.flatMap((c) => receiptsOn(store.links, po.id, c.poLineId))
    ),
  ]
  return (
    <div className="flex flex-col gap-2">
      {showHeader && (
        <p className="min-w-0 text-body-medium">
          <OrderLink po={po} />
          <span className="text-label">
            {" · "}
            {date(po.poDate)}
            {receipts.length > 0 && ` · received on ${receipts.join(", ")}`}
          </span>
        </p>
      )}
      {checks.length ? (
        <ChecksTable checks={checks} />
      ) : (
        <p className="text-body-small text-label">
          No line on the bill is on {po.poNo} yet. Pick it in the Order column
          under Item Details.
        </p>
      )}
    </div>
  )
}

/** Opens in a new tab, so the bill under review isn't lost. */
function OrderLink({ po }: { po: PurchaseOrder }) {
  return (
    <Link
      href={`/purchase-orders?id=${po.id}`}
      target="_blank"
      className="inline-flex items-center gap-1 rounded-sm text-(--aia-link) outline-none hover:underline focus-visible:shadow-focus-ring"
    >
      {po.poNo}
      <ExternalLinkIcon className="size-3.5" />
    </Link>
  )
}

/**
 * The vendor's open orders with what each line can still be billed for,
 * ticked several at a time (Zoho's Open Purchase Orders picker, 06–07 on
 * the board). Orders that share items with the bill come first.
 */
function OpenOrdersDialog({
  open,
  onOpenChange,
  vendor,
  choices,
  links,
  appendLines,
  preselect,
  onLink,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  vendor: string
  choices: Suggestion[]
  links: LineLink[]
  appendLines: boolean
  preselect: string[]
  onLink: (picked: PurchaseOrder[]) => void
}) {
  const [ticked, setTicked] = React.useState<string[]>([])
  // Each opening starts from the closest order, ticked.
  const [wasOpen, setWasOpen] = React.useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setTicked(preselect)
  }
  const toggle = (id: string, on: boolean) =>
    setTicked((list) => (on ? [...list, id] : list.filter((x) => x !== id)))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Open orders from {vendor}</DialogTitle>
          <DialogDescription>
            {appendLines
              ? "Tick the orders this bill is for. Lines the bill doesn't have yet are added with what's left to bill."
              : "Tick the orders this bill is for. The bill's lines are matched to them by item; nothing is added to the bill."}
          </DialogDescription>
        </DialogHeader>
        <ul className="-mx-4 -mb-4 flex max-h-[min(24rem,60vh)] flex-col divide-y overflow-y-auto border-t">
          {choices.map(({ po, items }) => {
            const id = `pick-${po.id}`
            const lines = openLines(po, links)
            return (
              <li key={po.id} className="flex gap-3 px-4 py-3">
                <Checkbox
                  id={id}
                  className="mt-0.5"
                  checked={ticked.includes(po.id)}
                  onCheckedChange={(on) => toggle(po.id, on === true)}
                />
                <label htmlFor={id} className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex items-baseline gap-2 text-body-medium">
                    {po.poNo}
                    <span className="text-label">
                      {date(po.poDate)} · {formatINR(po.amount)}
                    </span>
                    <span className="ml-auto shrink-0 text-body-small text-label">
                      {items
                        ? `${plural(items, "item")} on the bill`
                        : "No items on the bill"}
                    </span>
                  </span>
                  {lines.map(({ line, q, billable }) => {
                    const master = findOption(itemMasters, line.itemId)
                    return (
                      <span
                        key={line.lineId}
                        className="flex gap-2 text-body-small text-label"
                      >
                        <span className="min-w-0 truncate">{master?.label}</span>
                        <span className="ml-auto shrink-0 tabular-nums">
                          {billable
                            ? `${qty(billable, master?.unit)} to bill`
                            : "billed"}
                          {q.received > 0 &&
                            q.received < q.ordered &&
                            ` · ${qty(q.received)} of ${qty(q.ordered)} received`}
                          {q.received === 0 && " · nothing received"}
                        </span>
                      </span>
                    )
                  })}
                </label>
              </li>
            )
          })}
        </ul>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Cancel
            </Button>
          </DialogClose>
          <Button
            type="button"
            disabled={!ticked.length}
            onClick={() =>
              onLink(choices.filter((c) => ticked.includes(c.po.id)).map((c) => c.po))
            }
          >
            {ticked.length > 1 ? `Link ${ticked.length} orders` : "Link order"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const AUTO = "auto"
const NONE = "none"

/**
 * The Order cell on a bill line: which order line it bills, and the
 * receipt note behind it. Tally keeps this in Item Allocations behind
 * F12; here it sits on the line itself (research takeaway 1). Choosing an
 * order the bill isn't on yet links it.
 */
/**
 * Under a bill line's Quantity: how much of what the order line can still
 * bill this line takes. A neutral bar fills toward the allowance; past it,
 * the overrun takes the end of the bar in amber (within tolerance) or red,
 * and the field's border follows (see ItemDetailsCard). Read, it shows only
 * when the line is over.
 */
export function LineQtyAllowance({
  index,
  billId,
}: {
  index: number
  billId?: string
}) {
  const reading = useReading()
  const { voucher, match } = useBillMatch(billId)
  const check = match.checks.find((c) => c.index === index)
  if (!check || check.billable === undefined) return null
  const { billQty, billable } = check
  const severity = check.flags.find((f) => f.kind === "qty")?.severity
  if (reading && !severity) return null

  const unit = findOption(itemMasters, voucher.items?.[index]?.itemId)?.unit
  const over = Math.max(0, billQty - billable)
  // Under the allowance the track is the allowance; over it, the track is
  // the bill's quantity, so the overrun reads as a share of what was typed.
  const within = severity
    ? billQty > 0 ? billable / billQty : 0
    : billable > 0 ? Math.min(1, billQty / billable) : 0
  const source = check.received ? "received" : "ordered"

  return (
    <div
      data-over={severity}
      className="mt-1.5 flex flex-col gap-1"
      title={`${qty(billable, unit)} ${source}, not yet billed`}
    >
      <div className="relative h-0.5 overflow-hidden rounded-full bg-(--aia-background-accent-gray-subtler)">
        <span
          aria-hidden
          style={{ transform: `scaleX(${within})` }}
          className="absolute inset-0 origin-left bg-(--aia-background-accent-gray-subtle) transition-transform duration-200 ease-out motion-reduce:transition-none"
        />
        {severity && (
          <span
            aria-hidden
            style={{ left: `${within * 100}%` }}
            className={cn(
              "absolute inset-y-0 right-0 border-l border-background",
              severity === "red"
                ? "bg-(--aia-icon-danger)"
                : "bg-(--aia-icon-warning)"
            )}
          />
        )}
      </div>
      <span className="truncate text-right text-body-small tabular-nums">
        {severity ? (
          <span className={tone(severity)}>
            {billable > 0
              ? `${over.toLocaleString("en-IN")} over ${billable.toLocaleString("en-IN")}`
              : `Nothing left to bill`}
          </span>
        ) : (
          <span className="text-(--aia-text-subtlest)">
            of {billable.toLocaleString("en-IN")}
          </span>
        )}
        <span className="sr-only">
          {` ${unit ?? ""} ${source} and not yet billed${
            severity === "red"
              ? ", outside tolerance"
              : severity
                ? ", within tolerance"
                : ""
          }`}
        </span>
      </span>
    </div>
  )
}

export function LineOrderCell({
  index,
  billId,
}: {
  index: number
  billId?: string
}) {
  const store = useOrders()
  const mayConfirm = useCan("links.confirm")
  const reading = useReading() || !mayConfirm
  const { setValue } = useFormContext<PurchaseVoucher>()
  const { voucher, match } = useBillMatch(billId)
  const line = voucher.items?.[index]
  if (!voucher.vendorId || !line || isBlankItemLine(line)) return null

  const others = billId
    ? store.links.filter((l) => l.from.docId !== billId)
    : store.links
  const pair = match.pairs[index]
  const po = match.orders.find((o) => o.id === pair?.orderId)
  const receipts = po ? receiptsOn(store.links, po.id, pair?.lineId) : []
  const unit = findOption(itemMasters, line.itemId)?.unit
  const choices = [...match.orders, ...match.open.map((s) => s.po)].flatMap(
    (order) =>
      openLines(order, others)
        .filter(({ line: l }) => l.itemId === line.itemId)
        .map(({ line: l, billable }) => ({ order, lineId: l.lineId ?? "", billable }))
  )
  const value =
    line.orderId === ""
      ? NONE
      : line.orderId && pair
        ? `${pair.orderId}:${pair.lineId}`
        : AUTO

  const text =
    line.orderId === "" ? (
      <span className="text-label">Not ordered</span>
    ) : po ? (
      <span className="flex min-w-0 flex-col items-start leading-tight">
        <span className="max-w-full truncate">{po.poNo}</span>
        {receipts.length > 0 && (
          <span className="max-w-full truncate text-body-small text-label">
            {receipts.join(", ")}
          </span>
        )}
      </span>
    ) : match.orders.length ? (
      <span className="text-(--aia-text-danger)">Not on an order</span>
    ) : (
      <span className="text-label">—</span>
    )

  if (reading || (!choices.length && !match.orders.length && line.orderId !== ""))
    return <div className="flex min-h-control-large items-center">{text}</div>

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          aria-label={`Order for line ${index + 1}`}
          className="h-auto min-h-control-large w-full justify-between gap-2 px-2 text-left font-normal"
        >
          {text}
          <ChevronDownIcon className="size-4 shrink-0 text-label" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-72">
        <DropdownMenuRadioGroup
          value={value}
          onValueChange={(next) => {
            const [orderId, lineId] =
              next === AUTO ? [undefined, ""] : next === NONE ? ["", ""] : next.split(":")
            setValue(`items.${index}.orderId`, orderId, { shouldDirty: true })
            setValue(`items.${index}.orderLineId`, lineId)
            // Picking an order keeps the bill's list in step.
            if (orderId && voucher.orderIds !== undefined && !voucher.orderIds.includes(orderId))
              setValue("orderIds", [...voucher.orderIds, orderId])
          }}
        >
          {choices.length > 0 && (
            <DropdownMenuLabel>Orders with this item</DropdownMenuLabel>
          )}
          {choices.map(({ order, lineId, billable }) => (
            <DropdownMenuRadioItem key={`${order.id}:${lineId}`} value={`${order.id}:${lineId}`}>
              <span className="flex min-w-0 flex-1 justify-between gap-4">
                <span>{order.poNo}</span>
                <span className="text-label tabular-nums">
                  {billable ? `${qty(billable, unit)} to bill` : "billed"}
                </span>
              </span>
            </DropdownMenuRadioItem>
          ))}
          {choices.length > 0 && <DropdownMenuSeparator />}
          <DropdownMenuRadioItem value={AUTO}>Match automatically</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value={NONE}>Not ordered</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Each bill line beside its PO line, with what differs. */
function ChecksTable({ checks }: { checks: LineCheck[] }) {
  const num = "text-right tabular-nums"
  return (
    // Beside a document or in the record panel the form is narrow; the
    // table keeps a readable width and slides, as the line items table does.
    <div className="overflow-x-auto rounded-lg border">
      <Table columnLines className="min-w-[42rem] table-fixed">
        <TableHeader className="bg-table-header">
          <TableRow>
            <TableHead>Item</TableHead>
            <TableHead className={cn("w-28", num)}>Billed</TableHead>
            <TableHead className={cn("w-36", num)}>Can Bill</TableHead>
            <TableHead className={cn("w-28", num)}>Bill Rate</TableHead>
            <TableHead className={cn("w-28", num)}>PO Rate</TableHead>
            <TableHead className={cn("w-20", num)}>GST</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {checks.map((check) => {
            const master = findOption(itemMasters, check.itemId)
            const unit = master?.unit
            const has = (kind: Flag["kind"]) =>
              check.flags.find((f) => f.kind === kind)?.severity
            // Quantity shows in its own cells and at the field; the
            // sentence is kept for the approve dialog.
            const notes = check.flags.filter((f) => f.kind !== "qty")
            return (
              <React.Fragment key={check.index}>
                <TableRow
                  className={cn(notes.length && "border-b-0")}
                >
                  <TableCell>
                    <span className="block truncate">
                      {master?.label ?? "—"}
                    </span>
                    <span className="block text-body-small text-label">
                      Line {check.index + 1}
                    </span>
                  </TableCell>
                  <TableCell className={num}>
                    <span className={tone(has("qty"))}>
                      {qty(check.billQty, unit)}
                    </span>
                    {has("qty") && check.billable !== undefined && (
                      <span
                        className={cn("block text-body-small", tone(has("qty")))}
                      >
                        {qty(Math.max(0, check.billQty - check.billable), unit)} over
                      </span>
                    )}
                  </TableCell>
                  <TableCell className={num}>
                    {check.billable === undefined ? (
                      "—"
                    ) : (
                      <>
                        {qty(check.billable, unit)}
                        <span className="block text-body-small text-label">
                          {check.received ? "received" : "ordered"}, unbilled
                        </span>
                      </>
                    )}
                  </TableCell>
                  <TableCell className={cn(num, tone(has("rate")))}>
                    {formatINR(check.billRate)}
                  </TableCell>
                  <TableCell className={num}>
                    {check.poRate === undefined ? "—" : formatINR(check.poRate)}
                  </TableCell>
                  <TableCell className={cn(num, tone(has("tax")))}>
                    {check.billGst ? `${check.billGst}%` : "—"}
                    {check.poGst && check.poGst !== check.billGst && (
                      <span className="block text-body-small text-label">
                        PO {check.poGst}%
                      </span>
                    )}
                  </TableCell>
                </TableRow>
                {notes.length > 0 && (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={6} className="pt-0">
                      <FlagList flags={notes} />
                    </TableCell>
                  </TableRow>
                )}
              </React.Fragment>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}

const tone = (severity?: Flag["severity"]) =>
  severity === "red"
    ? "text-(--aia-text-danger)"
    : severity === "amber"
      ? "text-(--aia-text-warning)"
      : undefined

/** Plain lines in the flag's colour: no boxes (simple error states). */
export function FlagList({ flags }: { flags: Flag[] }) {
  return (
    <ul className="flex flex-col gap-0.5">
      {flags.map((flag, index) => (
        <li
          key={index}
          className={cn(
            "flex items-center gap-2 text-body-small",
            tone(flag.severity)
          )}
        >
          <span
            aria-hidden
            className={cn(
              "size-1.5 shrink-0 rounded-full",
              flag.severity === "red"
                ? "bg-(--aia-icon-danger)"
                : "bg-(--aia-icon-warning)"
            )}
          />
          {flag.text}
          <span className="sr-only">
            ({flag.severity === "red" ? "outside tolerance" : "within tolerance"})
          </span>
        </li>
      ))}
    </ul>
  )
}

/**
 * Approve with differences: the PRD's "must see the difference before
 * confirming". Approval isn't held; this is the one look before it goes.
 */
export function DifferencesDialog({
  match,
  open,
  onOpenChange,
  onConfirm,
  confirmLabel = "Approve anyway",
}: {
  match: Match | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
  confirmLabel?: string
}) {
  const checks = match?.checks.filter((c) => c.flags.length) ?? []
  const count = checks.reduce((total, c) => total + c.flags.length, 0)
  const against =
    (match?.orders.length ?? 0) > 1
      ? "its orders"
      : (match?.po?.poNo ?? "the order")
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {count === 1
              ? `This bill differs from ${against}`
              : `${count} differences from ${against}`}
          </AlertDialogTitle>
          <AlertDialogDescription>
            Check these before you approve. Amber is within tolerance; red is
            outside it.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="flex flex-col gap-3">
          {checks.map((check) => (
            <div key={check.index} className="flex flex-col gap-1">
              <span className="text-body-medium">
                {findOption(itemMasters, check.itemId)?.label ?? "Line"} · line{" "}
                {check.index + 1}
              </span>
              <FlagList flags={check.flags} />
            </div>
          ))}
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>Back to the bill</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>{confirmLabel}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
