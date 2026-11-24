"use client"

import * as React from "react"
import Link from "next/link"
import { format } from "date-fns"
import { useFormContext, useWatch } from "react-hook-form"

import { cn } from "@/lib/utils"
import { formatINR } from "@/lib/format"
import { findOption } from "@/lib/options"
import { items as itemMasters } from "@/lib/purchase-voucher/masters"
import type { PurchaseVoucher } from "@/lib/purchase-voucher/schema"
import type { LineLink } from "@/lib/purchase-orders/links"
import {
  checkBill,
  orderByRef,
  pairLines,
  PURCHASE_LINK_LABEL,
  purchaseLinkStatus,
  suggestOrders,
  worstSeverity,
  type Flag,
  type LineCheck,
  type Suggestion,
} from "@/lib/purchase-orders/matching"
import type { PurchaseOrder } from "@/lib/purchase-orders/orders"
import { ExternalLinkIcon } from "@/components/icons"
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
import { DotLabel } from "@/components/purchases/statuses"
import { useOrders } from "./orders-provider"
import { useCan } from "@/components/rbac/role-provider"

/**
 * How the bill stands against its order:
 * - confirmed: someone linked it in review (or it was approved linked)
 * - ref: not decided yet, but the PO no. on the bill matches exactly
 * - unordered: someone said it wasn't ordered
 * - undecided: no PO no. match; suggestions, if any, wait for a click
 */
export type MatchHow = "confirmed" | "ref" | "unordered" | "undecided"

export type Match = {
  how: MatchHow
  po?: PurchaseOrder
  pairs: Record<number, string>
  checks: LineCheck[]
  suggestions: Suggestion[]
}

/** Works out the bill's order, line pairs and flags from its values. */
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
  const ofVendor = (po?: PurchaseOrder) =>
    po && po.vendorId === vendorId ? po : undefined

  let how: MatchHow
  let po: PurchaseOrder | undefined
  // An approved bill's own links say which order it's on.
  const linkedId = billId
    ? links.find((l) => l.from.docId === billId && l.to.kind === "po")?.to
        .docId
    : undefined
  if (voucher.orderId !== undefined) {
    po = ofVendor(orders.find((o) => o.id === voucher.orderId))
    how = po ? "confirmed" : "unordered"
  } else if (linkedId) {
    po = ofVendor(orders.find((o) => o.id === linkedId))
    how = po ? "confirmed" : "undecided"
  } else {
    po = orderByRef(orders, vendorId, voucher.poNo)
    how = po ? "ref" : "undecided"
  }

  const pairs = po ? pairLines(po, others, voucher) : {}
  return {
    how,
    po,
    pairs,
    checks: po ? checkBill(po, links, voucher, pairs, billId) : [],
    suggestions:
      !po && how === "undecided" ? suggestOrders(orders, others, voucher) : [],
  }
}

/** The voucher as it's approved: the order and each line's PO line on it. */
export function withMatch(voucher: PurchaseVoucher, match: Match) {
  return {
    ...voucher,
    orderId: match.po?.id ?? "",
    items: voucher.items.map((line, index) => ({
      ...line,
      orderLineId: match.pairs[index] ?? "",
    })),
  }
}

const date = (value?: Date) => (value ? format(value, "dd-MM-yyyy") : "—")
const qty = (value: number, unit?: string) =>
  `${value.toLocaleString("en-IN")}${unit ? ` ${unit}` : ""}`

/**
 * The bill's order, under Bill Details: the PO no. it quotes, the order it
 * matched or the vendor's open orders to choose from, and each line beside
 * its PO line with the differences flagged amber or red. Nothing here holds
 * approval (PRD Phase 1); Approve asks once more when there are differences.
 */
export function OrderMatchCard({ billId }: { billId?: string }) {
  const store = useOrders()
  const mayConfirm = useCan("links.confirm")
  // Reading, or a role that can't confirm links: no link buttons.
  const reading = useReading() || !mayConfirm
  const { control, setValue, getValues } = useFormContext<PurchaseVoucher>()
  // Every value the match reads, so it recomputes as the form changes.
  useWatch({ control, name: ["vendorId", "poNo", "orderId", "items"] })
  const voucher = getValues()
  const match = resolveMatch(store, voucher, billId)
  const status = purchaseLinkStatus(match.po?.id, match.checks)
  const worst = worstSeverity(match.checks)
  const setOrder = (id: string | undefined) =>
    setValue("orderId", id, { shouldDirty: true })

  if (!voucher.vendorId) return null

  return (
    <Card>
      <CardHeader className="flex flex-row items-center gap-3">
        <CardTitle>Purchase Order</CardTitle>
        <DotLabel
          tone={
            match.suggestions.length
              ? "information"
              : status === "unordered"
                ? "neutral"
              : worst === "red"
                ? "danger"
                : worst === "amber"
                  ? "warning"
                  : "success"
          }
        >
          {match.suggestions.length
            ? `Not linked yet · ${match.suggestions.length} open ${match.suggestions.length === 1 ? "order" : "orders"} to check`
            : PURCHASE_LINK_LABEL[status]}
          {worst &&
            ` · ${countFlags(match.checks)} ${countFlags(match.checks) === 1 ? "difference" : "differences"}`}
        </DotLabel>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="grid items-end gap-x-5 gap-y-4 @2xl:grid-cols-4">
          <TextField
            control={control}
            name="poNo"
            label="PO No on Bill"
            placeholder="As printed on the bill"
          />
          <div className="flex min-h-9 items-center gap-3 @2xl:col-span-3">
            <MatchLine match={match} voucher={voucher} />
            {!reading && match.po && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="ml-auto"
                onClick={() => setOrder("")}
              >
                Not ordered
              </Button>
            )}
            {!reading && match.how === "unordered" && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="ml-auto"
                onClick={() => setOrder(undefined)}
              >
                Link to an order
              </Button>
            )}
          </div>
        </div>

        {match.po && <ChecksTable match={match} />}

        {!match.po && match.suggestions.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-body-small text-label">
              Open orders from this vendor, closest first. Link the one this
              bill is for, or leave it unordered.
            </p>
            <ul className="flex flex-col divide-y rounded-lg border">
              {match.suggestions.map(({ po }) => (
                <SuggestionRow
                  key={po.id}
                  po={po}
                  reading={reading}
                  onLink={() => setOrder(po.id)}
                />
              ))}
            </ul>
            {!reading && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="self-start"
                onClick={() => setOrder("")}
              >
                Not ordered
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

const countFlags = (checks: LineCheck[]) =>
  checks.reduce((total, c) => total + c.flags.length, 0)

function MatchLine({
  match,
  voucher,
}: {
  match: Match
  voucher: Partial<PurchaseVoucher>
}) {
  const store = useOrders()
  if (match.po) {
    const receipts = new Set(
      store.links
        .filter(
          (l) =>
            l.from.kind === "grn" &&
            l.to.docId === match.po!.id &&
            match.checks.some((c) => c.poLineId === l.to.lineId)
        )
        .map((l) => l.from.docNo)
    )
    return (
      <p className="min-w-0 text-body-medium">
        <OrderLink po={match.po} />
        <span className="text-label">
          {" · "}
          {match.how === "ref"
            ? "matched by the PO no. on the bill"
            : "linked"}
          {receipts.size > 0 &&
            ` · against ${[...receipts].join(", ")}`}
        </span>
      </p>
    )
  }
  if (match.how === "unordered")
    return (
      <p className="text-body-medium text-label">
        Not ordered. It posts as a normal purchase.
      </p>
    )
  return (
    <p className="text-body-medium text-label">
      {voucher.poNo?.trim()
        ? `No order ${voucher.poNo.trim()} from this vendor.`
        : match.suggestions.length
          ? "The bill doesn't quote a PO no."
          : "No open orders from this vendor. It posts as an unordered purchase."}
    </p>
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

function SuggestionRow({
  po,
  reading,
  onLink,
}: {
  po: PurchaseOrder
  reading: boolean
  onLink: () => void
}) {
  const store = useOrders()
  const lines = (po.order.items ?? []).filter((l) => l?.itemId)
  const what = lines
    .map((l) => findOption(itemMasters, l!.itemId ?? "")?.label)
    .filter(Boolean)
    .join(", ")
  const billed = store.links.filter(
    (l) => l.to.docId === po.id && l.from.kind === "bill"
  ).length
  return (
    <li className="flex items-center gap-4 px-4 py-2.5">
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-body-medium">
          <OrderLink po={po} />
          <span className="text-label"> · {date(po.poDate)}</span>
        </span>
        <span className="truncate text-body-small text-label">
          {what} · {formatINR(po.amount)}
          {billed ? " · part billed" : ""}
        </span>
      </div>
      {!reading && (
        <Button type="button" variant="outline" size="sm" onClick={onLink}>
          Link
        </Button>
      )}
    </li>
  )
}

/** Each bill line beside its PO line, with what differs. */
function ChecksTable({ match }: { match: Match }) {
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
          {match.checks.map((check) => {
            const master = findOption(itemMasters, check.itemId)
            const unit = master?.unit
            const has = (kind: Flag["kind"]) =>
              check.flags.find((f) => f.kind === kind)?.severity
            return (
              <React.Fragment key={check.index}>
                <TableRow
                  className={cn(check.flags.length && "border-b-0")}
                >
                  <TableCell>
                    <span className="block truncate">
                      {master?.label ?? "—"}
                    </span>
                    <span className="block text-body-small text-label">
                      Line {check.index + 1}
                    </span>
                  </TableCell>
                  <TableCell className={cn(num, tone(has("qty")))}>
                    {qty(check.billQty, unit)}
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
                {check.flags.length > 0 && (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={6} className="pt-0">
                      <FlagList flags={check.flags} />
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
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {count === 1
              ? `This bill differs from ${match?.po?.poNo}`
              : `${count} differences from ${match?.po?.poNo}`}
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
