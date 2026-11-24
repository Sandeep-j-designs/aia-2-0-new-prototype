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
} from "@/lib/purchase-voucher/masters"
import {
  customers,
  salesItems as itemMasters,
  salesLedgers as ledgerMasters,
} from "@/lib/sales-orders/masters"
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
import { paymentTerms } from "@/lib/sales-orders/schema"
import {
  ChevronLeftIcon,
  CircleXIcon,
  TriangleAlertIcon,
} from "@/components/icons"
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
import { SyncCell } from "@/components/purchases/statuses"
import { Person } from "@/components/purchases/table-parts"
import { CancelOrderDialog } from "./order-dialogs"
import { useSalesOrders } from "./orders-provider"
import { ProgressCell, StatusCell } from "./statuses"

const date = (value?: Date) => (value ? format(value, "dd-MM-yyyy") : "—")
const qty = (value: number, unit?: string) =>
  `${value.toLocaleString("en-IN")}${unit ? ` ${unit}` : ""}`
const daysAgo = (n: number) => (n === 1 ? "yesterday" : `${n} days ago`)

/**
 * An order's page (Fiori object page): the status and actions in the bar,
 * five key facts, the lines with what's been dispatched and invoiced against
 * each, the terms, then the delivery notes and invoices and the history.
 */
export function OrderView({ so }: { so: SalesOrder }) {
  const store = useSalesOrders()
  const [cancelling, setCancelling] = React.useState(false)
  const status = statusOf(so)
  const customer = findOption(customers, so.customerId)
  const order = so.order
  const totals = orderTotals(order)
  const late = isLate(so)
  const tracked = status === "open" || status === "closed"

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

  return (
    <div className="flex h-svh flex-col">
      <header className="flex h-top-bar shrink-0 items-center gap-2 border-b bg-background pr-6 pl-4">
        <Button variant="ghost" size="icon" asChild>
          <Link href="/sales-orders" aria-label="Back to Sales Orders">
            <ChevronLeftIcon />
          </Link>
        </Button>
        <h1 className="flex min-w-0 items-baseline gap-2 text-heading-xsmall">
          <span className="shrink-0">Sales Order</span>
          <span className="truncate text-body-medium text-label">
            {so.soNo}
          </span>
        </h1>
        <span className="ml-2">
          <StatusCell status={status} />
        </span>
        <div className="ml-auto flex items-center gap-2">
          {canCancel(so) && (
            <Button
              variant="destructive-ghost"
              onClick={() => setCancelling(true)}
            >
              Cancel order
            </Button>
          )}
          {so.syncStatus !== "synced" && (
            <Button
              variant="outline"
              disabled={so.syncStatus === "syncing"}
              onClick={sync}
            >
              {so.syncStatus === "syncing" ? "Syncing…" : "Sync to Tally"}
            </Button>
          )}
          <Button variant="outline" asChild>
            <Link href={`/sales-orders/new?from=${so.id}`}>Duplicate</Link>
          </Button>
          {so.state === "open" && (
            <Button asChild>
              <Link href={`/sales-orders/${so.id}?edit=1`}>Edit</Link>
            </Button>
          )}
        </div>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto bg-background">
        <div className="flex flex-col gap-6 px-8 pt-6 pb-20">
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

          <dl className="grid grid-cols-2 gap-x-8 gap-y-4 lg:grid-cols-5">
            <Fact label="Customer">
              <span className="block truncate">{customer?.label ?? "—"}</span>
              <span className="block text-body-small text-label">
                {customer?.gstin || "Unregistered"}
              </span>
            </Fact>
            <Fact label="SO date">{date(so.soDate)}</Fact>
            <Fact label="Ship by">
              <span className={cn(late && "text-(--aia-text-danger)")}>
                {date(so.expectedDate)}
              </span>
            </Fact>
            <Fact label="Dispatch from">
              {findOption(godowns, order.dispatchFromId ?? "")?.label ?? "—"}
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
              )}
            </div>
            <LinesTable so={so} />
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
              <Fact label="Customer PO no.">{order.customerPoRef || "—"}</Fact>
              <Fact label="Supply">
                {stateName(order.sourceState)} →{" "}
                {stateName(order.destinationState)}
              </Fact>
              <Fact label="Customer address" className="col-span-2">
                {(() => {
                  const address = customer?.addresses.find(
                    (a) => a.id === order.billingAddressId
                  )
                  return address ? formatAddress(address) : "—"
                })()}
              </Fact>
              <Fact label="Raised by">
                <Person name={so.raisedBy} />
              </Fact>
              <Fact label="Sync status">
                {so.state === "draft" ? (
                  "—"
                ) : (
                  <SyncCell status={so.syncStatus} reason={so.syncError} />
                )}
              </Fact>
              {order.notes && (
                <Fact label="Notes to customer" className="col-span-2">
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
                Delivery Notes and Invoices
              </h2>
              <LinkedDocuments so={so} />
            </section>
            <section className="flex flex-col gap-3">
              <h2 className="text-heading-xsmall text-heading">Activity</h2>
              <ol className="flex flex-col">
                {so.history.map((event, index) => (
                  <li
                    key={index}
                    className="relative flex gap-3 pb-4 last:pb-0"
                  >
                    {/* The thread between events. */}
                    {index < so.history.length - 1 && (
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
 * Ordered, dispatched, invoiced and pending per line (PO/SO research §5).
 * Pending = ordered less the larger of dispatched and invoiced.
 */
function LinesTable({ so }: { so: SalesOrder }) {
  const lines = orderLines(so.order)
  const quantities = lineQuantities(so)
  const charges = (so.order.ledgers ?? []).filter((line) => line?.ledgerId)
  const totals = orderTotals(so.order)
  const tracked = statusOf(so) === "open" || statusOf(so) === "closed"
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
                <TableHead className={cn("w-32", num)}>Dispatched</TableHead>
                <TableHead className={cn("w-32", num)}>Invoiced</TableHead>
                <TableHead className={cn("w-32", num)}>Pending</TableHead>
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
                GST is added on the invoice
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
