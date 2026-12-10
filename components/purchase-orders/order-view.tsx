"use client"

import * as React from "react"
import Link from "next/link"
import { differenceInCalendarDays, format } from "date-fns"
import { toast } from "sonner"

import { cn } from "@/lib/utils"
import { formatINR } from "@/lib/format"
import { findOption } from "@/lib/options"
import { TODAY } from "@/lib/purchases/bills"
import { godowns, items as itemMasters } from "@/lib/purchase-voucher/masters"
import { canBill } from "@/lib/purchase-orders/bill-from-order"
import { linksInto, type LineLink } from "@/lib/purchase-orders/links"
import {
  canCancel,
  canShortClose,
  editIssues,
  hasActivity,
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
import {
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
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useBills } from "@/components/purchases/bills-provider"
import {
  CancelOrderDialog,
  HoldDialog,
  ShortCloseDialog,
} from "./order-dialogs"
import { MastersProvider } from "@/components/purchase-voucher/masters-provider"
import {
  RecordPanel,
  SyncTool,
  ToolButton,
  useRecordEditing,
} from "@/components/record/record-panel"
import { PurchaseOrderFormScreen } from "./order-form"
import { useOrders } from "./orders-provider"
import { ProgressCell, RECEIPT_STATUS, StatusCell } from "./statuses"

const date = (value?: Date) => (value ? format(value, "dd-MM-yyyy") : "—")
const qty = (value: number, unit?: string) =>
  `${value.toLocaleString("en-IN")}${unit ? ` ${unit}` : ""}`
const daysAgo = (n: number) => (n === 1 ? "yesterday" : `${n} days ago`)

const FORM_ID = "order-record-form"

/**
 * An order, docked beside Purchase Orders (the shared record panel, as an
 * approved bill opens beside All bills). The order reads through its own
 * form, flattened; Edit gives the controls back in place. Under the form:
 * what's been received and billed against each line, the receipt notes and
 * bills, and the history. Its actions sit in the panel's toolbar.
 */
export function OrderRecordPanel({
  po,
  rows,
  onOpen,
  onClose,
  expanded,
  onExpandedChange,
  editRequest = 0,
}: {
  po: PurchaseOrder
  /** The list's rows, in the order the table shows them. */
  rows: PurchaseOrder[]
  onOpen: (po: PurchaseOrder) => void
  onClose: () => void
  expanded: boolean
  onExpandedChange: (expanded: boolean) => void
  /** Bumped by a row's Edit: the panel goes straight into the edit. */
  editRequest?: number
}) {
  const store = useOrders()
  const [dialog, setDialog] = React.useState<
    "cancel" | "short-close" | "hold" | null
  >(null)
  const mayEdit = useCan("po.edit")
  const mayClose = useCan("po.close")
  const mayReceive = useCan("grn.edit")
  const maySync = useCan("sync")
  const mayBill = useCan("purchase.edit")
  const links = store.links
  const status = statusOf(po, links)
  const totals = orderTotals(po.order)
  const late = isLate(po, links)
  const tracked = isTracked(status)
  const editable = mayEdit && po.state === "open"
  const receivable = canReceive(po, links) && mayReceive
  const billable = canBill(po, links) && mayBill
  const cancellable = canCancel(po, links) && mayClose
  const closable = canShortClose(po, links) && mayClose
  const holdable = mayClose && (po.state === "open" || po.state === "on-hold")
  const syncable =
    maySync && po.syncStatus !== "synced" && po.syncStatus !== "syncing"
  const edit = useRecordEditing({ recordId: po.id, expanded, onExpandedChange })
  // A row's Edit opens the panel already editing.
  const [seenRequest, setSeenRequest] = React.useState(0)
  if (editRequest !== seenRequest) {
    setSeenRequest(editRequest)
    if (editRequest && editable) edit.startEdit()
  }
  const at = rows.findIndex((row) => row.id === po.id)
  const remaining = orderLines(po.order).flatMap((line, index) => {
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

  const banners = edit.editing ? (
    hasActivity(po, links) && (
      <Alert variant="warning">
        <TriangleAlertIcon />
        <AlertTitle>Goods have already come in against this order</AlertTitle>
        <AlertDescription>
          Keep the lines that were received or billed. Changing their item or
          cutting the quantity below what&apos;s arrived breaks the match with
          those receipt notes and bills.
        </AlertDescription>
      </Alert>
    )
  ) : (
    <>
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
            {remaining.length > 0 && ` Won't come: ${remaining.join(", ")}.`}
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
    </>
  )

  const hasMenu = mayEdit || syncable || holdable || closable || cancellable

  return (
    <RecordPanel
      label="Purchase order"
      noun="order"
      at={at}
      count={rows.length}
      onStep={(by) => onOpen(rows[at + by])}
      onClose={onClose}
      expanded={expanded}
      onExpandedChange={onExpandedChange}
      editing={edit.editing}
      onEdit={editable ? edit.startEdit : undefined}
      onCancelEdit={edit.cancelEdit}
      formId={FORM_ID}
      tools={
        <>
          {hasMenu && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <ToolButton label="More actions">
                  <MoreHorizontalIcon />
                </ToolButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-48">
                {mayEdit && (
                  <DropdownMenuItem asChild>
                    <Link href={`/purchase-orders/new?from=${po.id}`}>
                      Duplicate
                    </Link>
                  </DropdownMenuItem>
                )}
                {syncable && (
                  <DropdownMenuItem onSelect={sync}>
                    Sync to Tally
                  </DropdownMenuItem>
                )}
                {holdable && (
                  <DropdownMenuItem
                    onSelect={() =>
                      po.state === "on-hold" ? resume() : setDialog("hold")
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
          <SyncTool status={po.syncStatus} error={po.syncError} />
        </>
      }
      actions={
        (receivable || billable) && (
          <span className="mr-1.5 flex gap-1.5">
            {receivable && (
              <Button size="sm" variant="outline" asChild>
                <Link href={`/purchase-orders/${po.id}/receive`}>
                  Record receipt
                </Link>
              </Button>
            )}
            {billable && (
              // Zoho's Convert to Bill: a new bill with what's left to bill.
              <Button size="sm" variant="outline" asChild>
                <Link href={`/purchase-vouchers/new?po=${po.id}`}>
                  Create bill
                </Link>
              </Button>
            )}
          </span>
        )
      }
    >
      <MastersProvider>
        <PurchaseOrderFormScreen
          key={po.id}
          resetKey={edit.version}
          embedded
          reading={!edit.editing}
          formId={FORM_ID}
          defaultValues={po.order}
          banner={banners}
          intro={
            <header className="flex items-center gap-3 border-b pb-5">
              <h1 className="shrink-0 text-heading-xlarge font-light">
                {po.poNo}
              </h1>
              <span className="flex min-w-0">
                <StatusCell status={status} />
              </span>
              <span className="ml-auto shrink-0 text-heading-medium tabular-nums">
                {formatINR(totals.total)}
              </span>
            </header>
          }
          checkLines={(order) => editIssues(po, links, order)}
          onSubmit={(order) => {
            store.save(po.id, order, "open")
            edit.leaveEdit()
            toast.success(`${order.poNo} saved`, {
              description:
                po.syncStatus === "synced"
                  ? "Sync it to Tally to update the order there."
                  : undefined,
            })
          }}
          after={
            !edit.editing && (
              <>
                {tracked && (
                  <>
                    <Separator />
                    <section className="flex flex-col gap-3">
                      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                        <h2 className="text-heading-xsmall text-heading">
                          Received and Billed
                        </h2>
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
                      </div>
                      <ProgressTable po={po} links={links} />
                    </section>
                  </>
                )}
                <Separator />
                <section className="flex flex-col gap-3">
                  <h2 className="text-heading-xsmall text-heading">
                    Receipt Notes and Bills
                  </h2>
                  <LinkedDocuments po={po} links={links} />
                </section>
                <Separator />
                <section className="flex flex-col gap-3">
                  <h2 className="text-heading-xsmall text-heading">Activity</h2>
                  <Activity history={po.history} />
                </section>
              </>
            )
          }
        />
      </MastersProvider>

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
    </RecordPanel>
  )
}

/** The order's history, oldest first, on a thread. */
export function Activity({
  history,
}: {
  history: { text: string; by: string; at: Date }[]
}) {
  return (
    <ol className="flex flex-col">
      {history.map((event, index) => (
        <li key={index} className="relative flex gap-3 pb-4 last:pb-0">
          {/* The thread between events. */}
          {index < history.length - 1 && (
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
  )
}

/**
 * Ordered, received, billed and pending per line (PO/SO research §5).
 * Pending = ordered less the larger of received and billed. Rates and
 * amounts are on the form above.
 */
function ProgressTable({
  po,
  links,
}: {
  po: PurchaseOrder
  links: LineLink[]
}) {
  const lines = orderLines(po.order)
  const quantities = lineQuantities(po, links)
  const num = "text-right tabular-nums"

  return (
    <div className="overflow-hidden rounded-lg border">
      <Table columnLines className="table-fixed">
        <TableHeader className="bg-table-header">
          <TableRow>
            <TableHead>Item</TableHead>
            <TableHead className={cn("w-20", num)}>Ordered</TableHead>
            <TableHead className={cn("w-20", num)}>Received</TableHead>
            <TableHead className={cn("w-20", num)}>Billed</TableHead>
            <TableHead className={cn("w-20", num)}>
              {po.state === "short-closed" ? "Pre-closed" : "Pending"}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {lines.map((line, index) => {
            const master = findOption(itemMasters, line.itemId)
            const q = quantities[index]
            return (
              <TableRow key={index}>
                <TableCell>
                  <span
                    className="block truncate"
                    title={master?.label ?? line.description}
                  >
                    {master?.label ?? line.description}
                  </span>
                </TableCell>
                <TableCell className={num}>
                  {qty(q.ordered, master?.unit)}
                </TableCell>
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
                <TableCell className={cn(num, q.billed === 0 && "text-label")}>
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
              </TableRow>
            )
          })}
        </TableBody>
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
              ? `/receipt-notes?id=${grn.id}`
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
                    {grn &&
                      ` · ${RECEIPT_STATUS[receiptStatus(grn, links)].label}`}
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
