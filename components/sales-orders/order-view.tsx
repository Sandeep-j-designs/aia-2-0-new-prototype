"use client"

import * as React from "react"
import Link from "next/link"
import { differenceInCalendarDays, format } from "date-fns"
import { toast } from "sonner"

import { cn } from "@/lib/utils"
import { formatINR } from "@/lib/format"
import { findOption } from "@/lib/options"
import { TODAY } from "@/lib/purchases/bills"
import { salesItems as itemMasters } from "@/lib/sales-orders/masters"
import {
  canCancel,
  isLate,
  lineQuantities,
  orderLines,
  orderTotals,
  progressOf,
  statusOf,
  type LinkedDocument,
  type SalesOrder,
} from "@/lib/sales-orders/orders"
import {
  CircleXIcon,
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
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Separator } from "@/components/ui/separator"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Activity } from "@/components/purchase-orders/order-view"
import {
  RecordPanel,
  SyncTool,
  ToolButton,
  useRecordEditing,
} from "@/components/record/record-panel"
import { SalesOrderFormScreen } from "./order-form"
import { SalesMasters } from "./order-screens"
import { CancelOrderDialog } from "./order-dialogs"
import { useSalesOrders } from "./orders-provider"
import { ProgressCell, StatusCell } from "./statuses"

const date = (value?: Date) => (value ? format(value, "dd-MM-yyyy") : "—")
const qty = (value: number, unit?: string) =>
  `${value.toLocaleString("en-IN")}${unit ? ` ${unit}` : ""}`
const daysAgo = (n: number) => (n === 1 ? "yesterday" : `${n} days ago`)

const FORM_ID = "sales-order-record-form"

/**
 * An order, docked beside Sales Orders (the shared record panel, as an
 * approved bill opens beside All bills). The order reads through its own
 * form, flattened; Edit gives the controls back in place. Under the form:
 * what's been dispatched and invoiced against each line, the delivery notes
 * and invoices, and the history.
 */
export function OrderRecordPanel({
  so,
  rows,
  onOpen,
  onClose,
  expanded,
  onExpandedChange,
  editRequest = 0,
}: {
  so: SalesOrder
  /** The list's rows, in the order the table shows them. */
  rows: SalesOrder[]
  onOpen: (so: SalesOrder) => void
  onClose: () => void
  expanded: boolean
  onExpandedChange: (expanded: boolean) => void
  /** Bumped by a row's Edit: the panel goes straight into the edit. */
  editRequest?: number
}) {
  const store = useSalesOrders()
  const [cancelling, setCancelling] = React.useState(false)
  const status = statusOf(so)
  const totals = orderTotals(so.order)
  const late = isLate(so)
  const tracked = status === "open" || status === "closed"
  const editable = so.state === "open"
  const syncable = so.syncStatus !== "synced" && so.syncStatus !== "syncing"
  const edit = useRecordEditing({ recordId: so.id, expanded, onExpandedChange })
  // A row's Edit opens the panel already editing.
  const [seenRequest, setSeenRequest] = React.useState(0)
  if (editRequest !== seenRequest) {
    setSeenRequest(editRequest)
    if (editRequest && editable) edit.startEdit()
  }
  const at = rows.findIndex((row) => row.id === so.id)

  async function sync() {
    const failed = await store.sync([so.id])
    if (failed.length)
      toast.error(`${so.soNo} didn't sync`, {
        description: failed[0].syncError,
        closeButton: true,
      })
    else
      toast.success(`${so.soNo} synced to Tally`, {
        description: "Posted as a Sales Order. It doesn't touch your books.",
      })
  }

  const banners = edit.editing ? (
    so.documents.length > 0 && (
      <Alert variant="warning">
        <TriangleAlertIcon />
        <AlertTitle>
          Goods have already been dispatched against this order
        </AlertTitle>
        <AlertDescription>
          Keep the lines that were dispatched or invoiced. Changing their item
          or cutting the quantity below what&apos;s gone out breaks the match
          with those delivery notes and invoices.
        </AlertDescription>
      </Alert>
    )
  ) : (
    <>
      {status === "cancelled" && (
        <Alert variant="destructive">
          <CircleXIcon />
          <AlertTitle>Cancelled</AlertTitle>
          <AlertDescription>{so.cancelReason}</AlertDescription>
        </Alert>
      )}
      {late && (
        <Alert variant="warning">
          <TriangleAlertIcon />
          <AlertTitle>
            Dispatch was due on {date(so.expectedDate)},{" "}
            {daysAgo(differenceInCalendarDays(TODAY, so.expectedDate!))}
          </AlertTitle>
          <AlertDescription>
            {progressOf(so, "dispatched").progress === "none"
              ? "Nothing has been dispatched yet. Let the customer know when it will go."
              : "Part of the order is still to go. Let the customer know when it will."}
          </AlertDescription>
        </Alert>
      )}
      {so.syncStatus === "failed" && so.syncError && (
        <Alert variant="destructive">
          <CircleXIcon />
          <AlertTitle>Couldn&apos;t sync to Tally</AlertTitle>
          <AlertDescription>{so.syncError}</AlertDescription>
        </Alert>
      )}
    </>
  )

  return (
    <RecordPanel
      label="Sales order"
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
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <ToolButton label="More actions">
                <MoreHorizontalIcon />
              </ToolButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-48">
              <DropdownMenuItem asChild>
                <Link href={`/sales-orders/new?from=${so.id}`}>Duplicate</Link>
              </DropdownMenuItem>
              {syncable && (
                <DropdownMenuItem onSelect={sync}>
                  Sync to Tally
                </DropdownMenuItem>
              )}
              {canCancel(so) && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => setCancelling(true)}
                  >
                    Cancel order
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          <SyncTool status={so.syncStatus} error={so.syncError} />
        </>
      }
    >
      <SalesMasters>
        <SalesOrderFormScreen
          key={so.id}
          resetKey={edit.version}
          embedded
          reading={!edit.editing}
          formId={FORM_ID}
          defaultValues={so.order}
          banner={banners}
          intro={
            <header className="flex items-center gap-3 border-b pb-5">
              <h1 className="shrink-0 text-heading-xlarge font-light">
                {so.soNo}
              </h1>
              <span className="flex min-w-0">
                <StatusCell status={status} />
              </span>
              <span className="ml-auto shrink-0 text-heading-medium tabular-nums">
                {formatINR(totals.total)}
              </span>
            </header>
          }
          onSubmit={(order) => {
            store.save(so.id, order, "open")
            edit.leaveEdit()
            toast.success(`${order.soNo} saved`, {
              description:
                so.syncStatus === "synced"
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
                          Dispatched and Invoiced
                        </h2>
                        <div className="flex items-center gap-5">
                          <ProgressCell
                            kind="dispatched"
                            labelled
                            {...progressOf(so, "dispatched")}
                          />
                          <ProgressCell
                            kind="invoiced"
                            labelled
                            {...progressOf(so, "invoiced")}
                          />
                        </div>
                      </div>
                      <ProgressTable so={so} />
                    </section>
                  </>
                )}
                <Separator />
                <section className="flex flex-col gap-3">
                  <h2 className="text-heading-xsmall text-heading">
                    Delivery Notes and Invoices
                  </h2>
                  <LinkedDocuments so={so} />
                </section>
                <Separator />
                <section className="flex flex-col gap-3">
                  <h2 className="text-heading-xsmall text-heading">Activity</h2>
                  <Activity history={so.history} />
                </section>
              </>
            )
          }
        />
      </SalesMasters>

      <CancelOrderDialog
        so={cancelling ? so : null}
        onOpenChange={setCancelling}
        onConfirm={(reason) => {
          store.cancel(so.id, reason)
          setCancelling(false)
          toast(`${so.soNo} cancelled`, {
            description:
              so.syncStatus === "synced"
                ? "Sync it to Tally again to cancel it there too."
                : undefined,
            closeButton: true,
          })
        }}
      />
    </RecordPanel>
  )
}

/**
 * Ordered, dispatched, invoiced and pending per line (PO/SO research §5).
 * Pending = ordered less the larger of dispatched and invoiced. Rates and
 * amounts are on the form above.
 */
function ProgressTable({ so }: { so: SalesOrder }) {
  const lines = orderLines(so.order)
  const quantities = lineQuantities(so)
  const num = "text-right tabular-nums"

  return (
    <div className="overflow-hidden rounded-lg border">
      <Table columnLines className="table-fixed">
        <TableHeader className="bg-table-header">
          <TableRow>
            <TableHead>Item</TableHead>
            <TableHead className={cn("w-20", num)}>Ordered</TableHead>
            <TableHead className={cn("w-20", num)}>Dispatched</TableHead>
            <TableHead className={cn("w-20", num)}>Invoiced</TableHead>
            <TableHead className={cn("w-20", num)}>Pending</TableHead>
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
                  className={cn(num, q.dispatched === 0 && "text-label")}
                >
                  {qty(q.dispatched)}
                </TableCell>
                <TableCell
                  className={cn(num, q.invoiced === 0 && "text-label")}
                >
                  {qty(q.invoiced)}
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

/** What's gone out and been invoiced against the order. */
function LinkedDocuments({ so }: { so: SalesOrder }) {
  const lines = orderLines(so.order)

  if (so.documents.length === 0)
    return (
      <p className="rounded-lg border border-dashed px-4 py-6 text-center text-body-medium text-label">
        {so.state === "open"
          ? "Nothing dispatched or invoiced yet. Delivery notes and invoices raised against this SO show here."
          : "Nothing was dispatched or invoiced against this order."}
      </p>
    )

  const summary = (doc: LinkedDocument) =>
    lines
      .flatMap((line, index) => {
        const n = doc.qty[index] ?? 0
        if (!n) return []
        const master = findOption(itemMasters, line.itemId)
        return [
          `${qty(n, master?.unit)} ${master?.label.toLowerCase() ?? ""}`.trim(),
        ]
      })
      .join(", ")

  const documents = [...so.documents].sort(
    (a, b) => b.date.getTime() - a.date.getTime()
  )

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
            return (
              <TableRow key={doc.no}>
                <TableCell>
                  <span className="block text-body-small text-label">
                    {doc.kind === "note" ? "Delivery note" : "Sales invoice"}
                  </span>
                  <span>{doc.no}</span>
                </TableCell>
                <TableCell>{date(doc.date)}</TableCell>
                <TableCell className="whitespace-normal">
                  {summary(doc)}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
