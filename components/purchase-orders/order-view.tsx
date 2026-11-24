"use client"

import * as React from "react"
import Link from "next/link"
import { differenceInCalendarDays, format } from "date-fns"
import { toast } from "sonner"

import { cn } from "@/lib/utils"
import { formatINR } from "@/lib/format"
import { findOption } from "@/lib/options"
import { states } from "@/lib/states"
import { TODAY } from "@/lib/purchases/bills"
import {
  branches,
  formatAddress,
  godowns,
  items as itemMasters,
  ledgers as ledgerMasters,
  vendors,
} from "@/lib/purchase-voucher/masters"
import { linksInto, type LineLink } from "@/lib/purchase-orders/links"
import {
  canCancel,
  canShortClose,
  isLate,
  isTracked,
  lineQuantities,
  orderLines,
  orderTotals,
  preClosed,
  progressOf,
  statusOf,
  type PurchaseOrder,
} from "@/lib/purchase-orders/orders"
import { receiptStatus } from "@/lib/purchase-orders/receipt-notes"
import { canReceive } from "@/lib/purchase-orders/receipt"
import { paymentTerms } from "@/lib/purchase-orders/schema"
import {
  ChevronLeftIcon,
  CircleXIcon,
  InfoIcon,
  MoreHorizontalIcon,
  TriangleAlertIcon,
} from "@/components/icons"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useCan } from "@/components/rbac/role-provider"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useBills } from "@/components/purchases/bills-provider"
import { SyncCell } from "@/components/purchases/statuses"
import { Person } from "@/components/purchases/table-parts"
import {
  CancelOrderDialog,
  HoldDialog,
  ShortCloseDialog,
} from "./order-dialogs"
import { useOrders } from "./orders-provider"
import { ProgressCell, RECEIPT_STATUS, StatusCell } from "./statuses"

const date = (value?: Date) => (value ? format(value, "dd-MM-yyyy") : "—")
const qty = (value: number, unit?: string) =>
  `${value.toLocaleString("en-IN")}${unit ? ` ${unit}` : ""}`
const daysAgo = (n: number) => (n === 1 ? "yesterday" : `${n} days ago`)

/**
 * An order's page (Fiori object page): the status and actions in the bar,
 * five key facts, the lines with what's been received and billed against
 * each, the terms, then the receipt notes and bills and the history.
 */
export function OrderView({ po }: { po: PurchaseOrder }) {
  const store = useOrders()
  const [dialog, setDialog] = React.useState<
    "cancel" | "short-close" | "hold" | null
  >(null)
  const mayEdit = useCan("po.edit")
  const mayClose = useCan("po.close")
  const mayReceive = useCan("grn.edit")
  const maySync = useCan("sync")
  const links = store.links
  const status = statusOf(po, links)
  const vendor = findOption(vendors, po.vendorId)
  const order = po.order
  const totals = orderTotals(order)
  const late = isLate(po, links)
  const tracked = isTracked(status)
  const receivable = canReceive(po, links) && mayReceive
  const cancellable = canCancel(po, links) && mayClose
  const closable = canShortClose(po, links) && mayClose
  const holdable = mayClose && (po.state === "open" || po.state === "on-hold")
  const remaining = orderLines(order).flatMap((line, index) => {
    const n = preClosed(po, links)[index]
    if (!n) return []
    const master = findOption(itemMasters, line.itemId)
    return [`${qty(n, master?.unit)} ${master?.label.toLowerCase() ?? ""}`]
  })

  function resume() {
    store.resume(po.id)
    toast(`${po.poNo} is open again`, { closeButton: true })
  }

  async function sync() {
    const failed = await store.sync([po.id])
    if (failed.length)
      toast.error(`${po.poNo} didn't sync`, {
        description: failed[0].syncError,
        closeButton: true,
      })
    else
      toast.success(`${po.poNo} synced to Tally`, {
        description: "Posted as a Purchase Order. It doesn't touch your books.",
      })
  }

  return (
    <div className="flex h-svh flex-col">
      <header className="flex h-top-bar shrink-0 items-center gap-2 border-b bg-background pr-6 pl-4">
        <Button variant="ghost" size="icon" asChild>
          <Link href="/purchase-orders" aria-label="Back to Purchase Orders">
            <ChevronLeftIcon />
          </Link>
        </Button>
        <h1 className="flex min-w-0 items-baseline gap-2 text-heading-xsmall">
          <span className="shrink-0">Purchase Order</span>
          <span className="truncate text-body-medium text-label">
            {po.poNo}
          </span>
        </h1>
        <span className="ml-2">
          <StatusCell status={status} />
        </span>
        <div className="ml-auto flex items-center gap-2">
          {(mayEdit || holdable || closable || cancellable) && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="More actions">
                  <MoreHorizontalIcon />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                {mayEdit && (
                  <DropdownMenuItem asChild>
                    <Link href={`/purchase-orders/new?from=${po.id}`}>
                      Duplicate
                    </Link>
                  </DropdownMenuItem>
                )}
                {holdable && (
                  <DropdownMenuItem
                    onSelect={() =>
                      po.state === "on-hold"
                        ? resume()
                        : setDialog("hold")
                    }
                  >
                    {po.state === "on-hold" ? "Take off hold" : "Put on hold"}
                  </DropdownMenuItem>
                )}
                {closable && (
                  <DropdownMenuItem onSelect={() => setDialog("short-close")}>
                    Close short
                  </DropdownMenuItem>
                )}
                {cancellable && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      variant="destructive"
                      onSelect={() => setDialog("cancel")}
                    >
                      Cancel order
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {maySync && po.syncStatus !== "synced" && po.state !== "draft" && (
            <Button
              variant="outline"
              disabled={po.syncStatus === "syncing"}
              onClick={sync}
            >
              {po.syncStatus === "syncing" ? "Syncing…" : "Sync to Tally"}
            </Button>
          )}
          {mayEdit && po.state === "open" && (
            <Button variant={receivable ? "outline" : "default"} asChild>
              <Link href={`/purchase-orders/${po.id}?edit=1`}>Edit</Link>
            </Button>
          )}
          {receivable && (
            <Button asChild>
              <Link href={`/purchase-orders/${po.id}/receive`}>
                Record receipt
              </Link>
            </Button>
          )}
        </div>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto bg-background">
        <div className="flex flex-col gap-6 px-8 pt-6 pb-20">
          {po.state === "on-hold" && (
            <Alert variant="warning">
              <TriangleAlertIcon />
              <AlertTitle>On hold</AlertTitle>
              <AlertDescription>
                {po.holdReason ??
                  "Nothing can be received against it until it's taken off hold."}
              </AlertDescription>
            </Alert>
          )}
          {po.state === "short-closed" && (
            <Alert>
              <InfoIcon />
              <AlertTitle>Closed short</AlertTitle>
              <AlertDescription>
                {po.closeReason}
                {po.closeReason && !/[.!?]$/.test(po.closeReason) && "."}
                {remaining.length > 0 &&
                  ` Won't come: ${remaining.join(", ")}.`}
              </AlertDescription>
            </Alert>
          )}
          {status === "cancelled" && (
            <Alert variant="destructive">
              <CircleXIcon />
              <AlertTitle>Cancelled</AlertTitle>
              <AlertDescription>{po.cancelReason}</AlertDescription>
            </Alert>
          )}
          {late && (
            <Alert variant="warning">
              <TriangleAlertIcon />
              <AlertTitle>
                Delivery was due on {date(po.expectedDate)},{" "}
                {daysAgo(differenceInCalendarDays(TODAY, po.expectedDate!))}
              </AlertTitle>
              <AlertDescription>
                {progressOf(po, links, "received").progress === "none"
                  ? "Nothing has been received yet. Check with the vendor."
                  : "Part of the order is still to come. Check with the vendor."}
              </AlertDescription>
            </Alert>
          )}
          {po.syncStatus === "failed" && po.syncError && (
            <Alert variant="destructive">
              <CircleXIcon />
              <AlertTitle>Couldn&apos;t sync to Tally</AlertTitle>
              <AlertDescription>{po.syncError}</AlertDescription>
            </Alert>
          )}

          <dl className="grid grid-cols-2 gap-x-8 gap-y-4 lg:grid-cols-5">
            <Fact label="Vendor">
              <span className="block truncate">{vendor?.label ?? "—"}</span>
              <span className="block text-body-small text-label">
                {vendor?.gstin || "Unregistered"}
              </span>
            </Fact>
            <Fact label="PO date">{date(po.poDate)}</Fact>
            <Fact label="Delivery by">
              <span className={cn(late && "text-(--aia-text-danger)")}>
                {date(po.expectedDate)}
              </span>
            </Fact>
            <Fact label="Deliver to">
              {findOption(godowns, order.deliverToId ?? "")?.label ?? "—"}
            </Fact>
            <Fact label="Order value">
              <span className="text-heading-small tabular-nums">
                {formatINR(totals.total)}
              </span>
              <span className="block text-body-small text-label">
                Before GST
              </span>
            </Fact>
          </dl>

          <Separator />

          <section className="flex flex-col gap-3">
            <div className="flex items-center gap-6">
              <h2 className="text-heading-xsmall text-heading">Lines</h2>
              {tracked && (
                <div className="flex items-center gap-5">
                  <ProgressCell
                    kind="received"
                    labelled
                    {...progressOf(po, links, "received")}
                  />
                  <ProgressCell
                    kind="billed"
                    labelled
                    {...progressOf(po, links, "billed")}
                  />
                </div>
              )}
            </div>
            <LinesTable po={po} links={links} />
          </section>

          <Separator />

          <section className="flex flex-col gap-4">
            <h2 className="text-heading-xsmall text-heading">Order Details</h2>
            <dl className="grid grid-cols-2 gap-x-8 gap-y-4 lg:grid-cols-4">
              <Fact label="GST registration">
                {findOption(branches, order.branchId ?? "")?.description ?? "—"}
              </Fact>
              <Fact label="Payment terms">
                {findOption(paymentTerms, order.paymentTermsId ?? "")?.label ??
                  "—"}
              </Fact>
              <Fact label="Vendor quote ref">{order.quoteRef || "—"}</Fact>
              <Fact label="Supply">
                {stateName(order.sourceState)} →{" "}
                {stateName(order.destinationState)}
              </Fact>
              <Fact label="Vendor address" className="col-span-2">
                {(() => {
                  const address = vendor?.addresses.find(
                    (a) => a.id === order.billingAddressId
                  )
                  return address ? formatAddress(address) : "—"
                })()}
              </Fact>
              <Fact label="Raised by">
                <Person name={po.raisedBy} />
              </Fact>
              <Fact label="Sync status">
                {po.state === "draft" ? (
                  "—"
                ) : (
                  <SyncCell status={po.syncStatus} reason={po.syncError} />
                )}
              </Fact>
              {order.notes && (
                <Fact label="Notes to vendor" className="col-span-2">
                  <span className="whitespace-pre-line">{order.notes}</span>
                </Fact>
              )}
              {order.terms && (
                <Fact label="Terms and conditions" className="col-span-2">
                  <span className="whitespace-pre-line text-label">
                    {order.terms}
                  </span>
                </Fact>
              )}
            </dl>
          </section>

          <Separator />

          <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
            <section className="flex flex-col gap-3">
              <h2 className="text-heading-xsmall text-heading">
                Receipt Notes and Bills
              </h2>
              <LinkedDocuments po={po} links={links} />
            </section>
            <section className="flex flex-col gap-3">
              <h2 className="text-heading-xsmall text-heading">Activity</h2>
              <ol className="flex flex-col">
                {po.history.map((event, index) => (
                  <li
                    key={index}
                    className="relative flex gap-3 pb-4 last:pb-0"
                  >
                    {/* The thread between events. */}
                    {index < po.history.length - 1 && (
                      <span
                        aria-hidden
                        className="absolute top-3 bottom-0 left-[3px] w-px bg-border"
                      />
                    )}
                    <span
                      aria-hidden
                      className="mt-1.5 size-[7px] shrink-0 rounded-full bg-(--aia-icon-subtlest)"
                    />
                    <div className="flex min-w-0 flex-col">
                      <span className="text-body-medium">{event.text}</span>
                      <span className="text-body-small text-label">
                        {event.by} · {format(event.at, "dd-MM-yyyy")}
                      </span>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        </div>
      </main>

      <ShortCloseDialog
        po={dialog === "short-close" ? po : null}
        remaining={remaining}
        onOpenChange={(open) => !open && setDialog(null)}
        onConfirm={(reason) => {
          store.shortClose(po.id, reason)
          setDialog(null)
          toast(`${po.poNo} closed short`, {
            description:
              po.syncStatus === "synced"
                ? "Sync it to Tally to pre-close the rest there."
                : undefined,
            closeButton: true,
          })
        }}
      />
      <HoldDialog
        po={dialog === "hold" ? po : null}
        onOpenChange={(open) => !open && setDialog(null)}
        onConfirm={(reason) => {
          store.hold(po.id, reason)
          setDialog(null)
          toast(`${po.poNo} is on hold`, { closeButton: true })
        }}
      />
      <CancelOrderDialog
        po={dialog === "cancel" ? po : null}
        onOpenChange={(open) => !open && setDialog(null)}
        onConfirm={(reason) => {
          store.cancel(po.id, reason)
          setDialog(null)
          toast(`${po.poNo} cancelled`, {
            description:
              po.syncStatus === "synced"
                ? "Sync it to Tally again to cancel it there too."
                : undefined,
            closeButton: true,
          })
        }}
      />
    </div>
  )

  function stateName(code?: string) {
    return findOption(states, code ?? "")?.label ?? "—"
  }
}

function Fact({
  label,
  className,
  children,
}: {
  label: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", className)}>
      <dt className="text-body-small text-label">{label}</dt>
      <dd className="min-w-0 text-body-medium">{children}</dd>
    </div>
  )
}

/**
 * Ordered, received, billed and pending per line (PO/SO research §5).
 * Pending = ordered less the larger of received and billed.
 */
function LinesTable({ po, links }: { po: PurchaseOrder; links: LineLink[] }) {
  const lines = orderLines(po.order)
  const quantities = lineQuantities(po, links)
  const charges = (po.order.ledgers ?? []).filter((line) => line?.ledgerId)
  const totals = orderTotals(po.order)
  const tracked = isTracked(statusOf(po, links))
  const num = "text-right tabular-nums"

  return (
    <div className="overflow-hidden rounded-lg border">
      <Table columnLines className="table-fixed">
        <TableHeader className="bg-table-header">
          <TableRow>
            <TableHead className="w-10 text-right">#</TableHead>
            <TableHead>Item</TableHead>
            <TableHead className={cn("w-32", num)}>Ordered</TableHead>
            {tracked && (
              <>
                <TableHead className={cn("w-32", num)}>Received</TableHead>
                <TableHead className={cn("w-32", num)}>Billed</TableHead>
                <TableHead className={cn("w-32", num)}>
                  {po.state === "short-closed" ? "Pre-closed" : "Pending"}
                </TableHead>
              </>
            )}
            <TableHead className={cn("w-28", num)}>Rate</TableHead>
            <TableHead className={cn("w-24", num)}>Discount</TableHead>
            <TableHead className={cn("w-40", num)}>Amount</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {lines.map((line, index) => {
            const master = findOption(itemMasters, line.itemId)
            const q = quantities[index]
            return (
              <TableRow key={index}>
                <TableCell className={cn(num, "text-label")}>
                  {index + 1}
                </TableCell>
                <TableCell>
                  <span className="block truncate">
                    {master?.label ?? line.description}
                  </span>
                  <span className="block truncate text-body-small text-label">
                    HSN {line.hsn || "—"}
                    {line.description ? ` · ${line.description}` : ""}
                  </span>
                </TableCell>
                <TableCell className={num}>
                  {qty(q.ordered, master?.unit)}
                </TableCell>
                {tracked && (
                  <>
                    <TableCell
                      className={cn(num, q.received === 0 && "text-label")}
                    >
                      {qty(q.received)}
                      {q.received > q.ordered && (
                        <span className="block text-body-small text-(--aia-text-warning)">
                          {qty(q.received - q.ordered)} over
                        </span>
                      )}
                    </TableCell>
                    <TableCell
                      className={cn(num, q.billed === 0 && "text-label")}
                    >
                      {qty(q.billed)}
                    </TableCell>
                    <TableCell
                      className={cn(
                        num,
                        q.pending > 0 ? "text-body-medium-strong" : "text-label"
                      )}
                    >
                      {qty(q.pending)}
                    </TableCell>
                  </>
                )}
                <TableCell className={num}>
                  {formatINR(Number(line.rate) || 0)}
                </TableCell>
                <TableCell className={cn(num, !line.discount && "text-label")}>
                  {line.discount ? `${line.discount}%` : "—"}
                </TableCell>
                <TableCell className={num}>
                  {formatINR(Number(line.amount) || 0)}
                </TableCell>
              </TableRow>
            )
          })}
          {charges.map((line, index) => (
            <TableRow key={`charge-${index}`}>
              <TableCell />
              <TableCell colSpan={tracked ? 7 : 4}>
                <span className="block truncate">
                  {findOption(ledgerMasters, line!.ledgerId ?? "")?.label}
                </span>
                {line!.description && (
                  <span className="block truncate text-body-small text-label">
                    {line!.description}
                  </span>
                )}
              </TableCell>
              <TableCell className={num}>
                {formatINR(Number(line!.amount) || 0)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
        <TableFooter>
          <TableRow className="bg-secondary hover:bg-secondary">
            <TableCell />
            <TableCell
              colSpan={tracked ? 7 : 4}
              className="text-heading-xsmall"
            >
              Order value
              <span className="ml-2 text-body-small text-label">
                GST is added on the bill
              </span>
            </TableCell>
            <TableCell
              className={cn(num, "text-body-medium-strong text-primary")}
            >
              {formatINR(totals.total)}
            </TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    </div>
  )
}

/**
 * What's come in against the order, from the line links: each receipt note
 * and bill once, with the quantities it put against this order's lines. A
 * receipt note opens on its own page; a bill opens if it's in Purchases.
 */
function LinkedDocuments({
  po,
  links,
}: {
  po: PurchaseOrder
  links: LineLink[]
}) {
  const store = useOrders()
  const bills = useBills()
  const lines = orderLines(po.order)
  const into = linksInto(links, po.id)

  if (into.length === 0)
    return (
      <p className="rounded-lg border border-dashed px-4 py-6 text-center text-body-medium text-label">
        {po.state === "open"
          ? "Nothing received or billed yet. Receipt notes and bills that quote this PO number show here."
          : "Nothing was received or billed against this order."}
      </p>
    )

  // One row per document, its links summed per PO line.
  const documents = [
    ...into
      .reduce((map, link) => {
        const doc = map.get(link.from.docId) ?? {
          kind: link.from.kind,
          docId: link.from.docId,
          no: link.from.docNo,
          date: link.date,
          qty: new Map<string, number>(),
        }
        doc.qty.set(
          link.to.lineId,
          (doc.qty.get(link.to.lineId) ?? 0) + link.qty
        )
        return map.set(link.from.docId, doc)
      }, new Map<string, { kind: string; docId: string; no: string; date: Date; qty: Map<string, number> }>())
      .values(),
  ]

  const describe = (counts: (lineId: string, itemId: string) => number) =>
    lines
      .flatMap((line) => {
        const n = counts(line.lineId ?? "", line.itemId)
        if (!n) return []
        const master = findOption(itemMasters, line.itemId)
        return [
          `${qty(n, master?.unit)} ${master?.label.toLowerCase() ?? ""}`.trim(),
        ]
      })
      .join(", ")

  return (
    <div className="overflow-hidden rounded-lg border">
      <Table columnLines className="table-fixed">
        <TableHeader className="bg-table-header">
          <TableRow>
            <TableHead className="w-40">Document</TableHead>
            <TableHead className="w-28">Date</TableHead>
            <TableHead>Quantity</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {documents.map((doc) => {
            const grn =
              doc.kind === "grn" ? store.getReceipt(doc.docId) : undefined
            const bill =
              doc.kind === "bill"
                ? bills.bills.find(
                    (b) => b.voucherNo === doc.no && b.status === "approved"
                  )
                : undefined
            const href = grn
              ? `/receipt-notes/${grn.id}`
              : bill
                ? `/purchase-vouchers/${bill.id}?from=all`
                : undefined
            const accepted = describe((lineId) => doc.qty.get(lineId) ?? 0)
            // Rejections on this order's lines, from the receipt note itself.
            const rejectedLines =
              grn?.lines.filter(
                (line) =>
                  line.rejected > 0 &&
                  links.some(
                    (link) =>
                      link.from.lineId === line.lineId &&
                      link.to.docId === po.id
                  )
              ) ?? []
            const detail = grn
              ? [
                  grn.challanNo && `Challan ${grn.challanNo}`,
                  findOption(godowns, grn.godownId)?.label,
                  ...rejectedLines.map(
                    (line) =>
                      `Rejected ${qty(line.rejected, findOption(itemMasters, line.itemId)?.unit)}${line.reason ? ` (${line.reason})` : ""}`
                  ),
                ]
                  .filter(Boolean)
                  .join(" · ")
              : ""
            return (
              <TableRow key={doc.docId}>
                <TableCell>
                  <span className="block text-body-small text-label">
                    {doc.kind === "grn" ? "Receipt note" : "Bill"}
                    {grn && ` · ${RECEIPT_STATUS[receiptStatus(grn, links)].label}`}
                  </span>
                  {href ? (
                    <Link
                      href={href}
                      className="rounded-sm text-(--aia-link) outline-none hover:underline focus-visible:shadow-focus-ring"
                    >
                      {doc.no}
                    </Link>
                  ) : (
                    <span>{doc.no}</span>
                  )}
                </TableCell>
                <TableCell>{date(doc.date)}</TableCell>
                <TableCell className="whitespace-normal">
                  {accepted || "Nothing accepted"}
                  {detail && (
                    <span className="block text-body-small text-label">
                      {detail}
                    </span>
                  )}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}

