"use client"

import * as React from "react"
import Link from "next/link"
import { format } from "date-fns"
import { toast } from "sonner"

import { cn } from "@/lib/utils"
import { findOption } from "@/lib/options"
import { items as itemMasters, vendors } from "@/lib/purchase-voucher/masters"
import { linksFrom, linksInto } from "@/lib/purchase-orders/links"
import {
  receiptLineBilling,
  receiptLineOrder,
  receiptOrders,
  receiptStatus,
  type ReceiptNote,
} from "@/lib/purchase-orders/receipt-notes"
import { godownName } from "@/lib/purchase-orders/receipt-table"
import { ChevronLeftIcon, CircleXIcon } from "@/components/icons"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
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
import { SyncCell } from "@/components/purchases/statuses"
import { Person } from "@/components/purchases/table-parts"
import { useOrders } from "./orders-provider"
import { useCan } from "@/components/rbac/role-provider"
import { ReceiptStatusCell } from "./statuses"

const date = (value?: Date) => (value ? format(value, "dd-MM-yyyy") : "—")
const qty = (value: number, unit?: string) =>
  `${value.toLocaleString("en-IN")}${unit ? ` ${unit}` : ""}`

export function ReceiptNoteScreen({ id }: { id: string }) {
  const store = useOrders()
  const grn = store.getReceipt(id)
  if (!grn)
    return (
      <Empty className="h-svh">
        <EmptyHeader>
          <EmptyTitle>This receipt note isn&apos;t here</EmptyTitle>
          <EmptyDescription>
            Receipt Notes lists every goods receipt recorded so far.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild variant="outline">
            <Link href="/receipt-notes">Back to Receipt Notes</Link>
          </Button>
        </EmptyContent>
      </Empty>
    )
  return <ReceiptView grn={grn} />
}

/**
 * One receipt note (the PO page's layout): what came in, against which
 * order lines, what was turned back and why, and what's been billed.
 */
function ReceiptView({ grn }: { grn: ReceiptNote }) {
  const store = useOrders()
  const bills = useBills()
  const maySync = useCan("sync")
  const links = store.links
  const vendor = findOption(vendors, grn.vendorId)
  const status = receiptStatus(grn, links)
  const orders = receiptOrders(grn, links)
  const billing = receiptLineBilling(grn, links)
  const rejected = grn.lines.some((line) => line.rejected > 0)
  const num = "text-right tabular-nums"

  // Bills that drew on this receipt note, once each.
  const billDocs = [
    ...new Map(
      linksInto(links, grn.id)
        .filter((link) => link.from.kind === "bill")
        .map((link) => [link.from.docId, link])
    ).values(),
  ]

  async function sync() {
    const failed = await store.syncReceipts([grn.id])
    if (failed.length)
      toast.error(`${grn.grnNo} didn't sync`, {
        description: failed[0].syncError,
        closeButton: true,
      })
    else
      toast.success(`${grn.grnNo} synced to Tally`, {
        description: rejected
          ? "Posted as a Receipt Note, with the rejected goods as Rejections Out."
          : "Posted as a Receipt Note against its order.",
      })
  }

  return (
    <div className="flex h-svh flex-col">
      <header className="flex h-top-bar shrink-0 items-center gap-2 border-b bg-background pr-6 pl-4">
        <Button variant="ghost" size="icon" asChild>
          <Link href="/receipt-notes" aria-label="Back to Receipt Notes">
            <ChevronLeftIcon />
          </Link>
        </Button>
        <h1 className="flex min-w-0 items-baseline gap-2 text-heading-xsmall">
          <span className="shrink-0">Receipt Note</span>
          <span className="truncate text-body-medium text-label">
            {grn.grnNo}
          </span>
        </h1>
        <span className="ml-2">
          <ReceiptStatusCell status={status} />
        </span>
        <div className="ml-auto flex items-center gap-2">
          {maySync && grn.syncStatus !== "synced" && (
            <Button
              variant="outline"
              disabled={grn.syncStatus === "syncing"}
              onClick={sync}
            >
              {grn.syncStatus === "syncing" ? "Syncing…" : "Sync to Tally"}
            </Button>
          )}
        </div>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto bg-background">
        <div className="flex flex-col gap-6 px-8 pt-6 pb-20">
          {grn.syncStatus === "failed" && grn.syncError && (
            <Alert variant="destructive">
              <CircleXIcon />
              <AlertTitle>Couldn&apos;t sync to Tally</AlertTitle>
              <AlertDescription>{grn.syncError}</AlertDescription>
            </Alert>
          )}

          <dl className="grid grid-cols-2 gap-x-8 gap-y-4 lg:grid-cols-5">
            <Fact label="Vendor">
              <span className="block truncate">{vendor?.label ?? "—"}</span>
              <span className="block text-body-small text-label">
                {vendor?.gstin || "Unregistered"}
              </span>
            </Fact>
            <Fact label="Receipt date">{date(grn.date)}</Fact>
            <Fact label="Received at">{godownName(grn.godownId) || "—"}</Fact>
            <Fact label="Purchase order">
              {orders.length
                ? orders.map((order, index) => (
                    <React.Fragment key={order.id}>
                      {index > 0 && ", "}
                      <Link
                        href={`/purchase-orders/${order.id}`}
                        className="rounded-sm text-(--aia-link) outline-none hover:underline focus-visible:shadow-focus-ring"
                      >
                        {order.no}
                      </Link>
                    </React.Fragment>
                  ))
                : "—"}
            </Fact>
            <Fact label="Delivery challan">
              {grn.challanNo ?? "—"}
              {grn.challanDate && (
                <span className="block text-body-small text-label">
                  {date(grn.challanDate)}
                </span>
              )}
            </Fact>
          </dl>

          <Separator />

          <section className="flex flex-col gap-3">
            <h2 className="text-heading-xsmall text-heading">Lines</h2>
            <div className="overflow-hidden rounded-lg border">
              <Table columnLines className="table-fixed">
                <TableHeader className="bg-table-header">
                  <TableRow>
                    <TableHead className="w-10 text-right">#</TableHead>
                    <TableHead>Item</TableHead>
                    <TableHead className="w-36">PO no.</TableHead>
                    <TableHead className={cn("w-32", num)}>Received</TableHead>
                    <TableHead className={cn("w-32", num)}>Accepted</TableHead>
                    <TableHead className={cn("w-32", num)}>Rejected</TableHead>
                    <TableHead className={cn("w-32", num)}>Billed</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {grn.lines.map((line, index) => {
                    const master = findOption(itemMasters, line.itemId)
                    const order = receiptLineOrder(grn, line.lineId, links)
                    const billed = billing[index].billed
                    return (
                      <TableRow key={line.lineId} className="align-top">
                        <TableCell className={cn(num, "text-label")}>
                          {index + 1}
                        </TableCell>
                        <TableCell>
                          <span className="block truncate">
                            {master?.label ?? "—"}
                          </span>
                          {line.reason && (
                            <span className="block text-body-small whitespace-normal text-label">
                              Rejected: {line.reason}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-label">
                          {order?.docNo ?? "—"}
                        </TableCell>
                        <TableCell className={num}>
                          {qty(line.received, master?.unit)}
                        </TableCell>
                        <TableCell className={num}>
                          {qty(line.accepted)}
                        </TableCell>
                        <TableCell
                          className={cn(
                            num,
                            line.rejected === 0
                              ? "text-label"
                              : "text-(--aia-text-danger)"
                          )}
                        >
                          {qty(line.rejected)}
                        </TableCell>
                        <TableCell
                          className={cn(num, billed === 0 && "text-label")}
                        >
                          {qty(billed)}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          </section>

          <Separator />

          <section className="flex flex-col gap-4">
            <h2 className="text-heading-xsmall text-heading">
              Receipt Details
            </h2>
            <dl className="grid grid-cols-2 gap-x-8 gap-y-4 lg:grid-cols-4">
              <Fact label="Vehicle no">{grn.vehicleNo ?? "—"}</Fact>
              <Fact label="Recorded by">
                <Person name={grn.recordedBy} />
              </Fact>
              <Fact label="Sync status">
                <SyncCell status={grn.syncStatus} reason={grn.syncError} />
              </Fact>
              <Fact label="Revision">{grn.rev}</Fact>
              {grn.notes && (
                <Fact label="Notes" className="col-span-2">
                  <span className="whitespace-pre-line">{grn.notes}</span>
                </Fact>
              )}
            </dl>
          </section>

          <Separator />

          <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
            <section className="flex flex-col gap-3">
              <h2 className="text-heading-xsmall text-heading">Bills</h2>
              {billDocs.length === 0 ? (
                <p className="rounded-lg border border-dashed px-4 py-6 text-center text-body-medium text-label">
                  {status === "returned"
                    ? "Everything on this receipt went back to the vendor, so there's nothing to bill."
                    : "No bill yet. The vendor's bill links here when it quotes the PO number."}
                </p>
              ) : (
                <ul className="flex flex-col divide-y rounded-lg border">
                  {billDocs.map((link) => {
                    const bill = bills.bills.find(
                      (b) =>
                        b.voucherNo === link.from.docNo &&
                        b.status === "approved"
                    )
                    const total = linksFrom(links, link.from.docId)
                      .filter((l) => l.to.docId === grn.id)
                      .reduce((sum, l) => sum + l.qty, 0)
                    return (
                      <li
                        key={link.from.docId}
                        className="flex items-center justify-between gap-4 px-4 py-3"
                      >
                        {bill ? (
                          <Link
                            href={`/purchase-vouchers/${bill.id}?from=all`}
                            className="rounded-sm text-(--aia-link) outline-none hover:underline focus-visible:shadow-focus-ring"
                          >
                            {link.from.docNo}
                          </Link>
                        ) : (
                          <span>{link.from.docNo}</span>
                        )}
                        <span className="text-body-small text-label">
                          {date(link.date)} ·{" "}
                          {total.toLocaleString("en-IN")} billed
                        </span>
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
            <section className="flex flex-col gap-3">
              <h2 className="text-heading-xsmall text-heading">Activity</h2>
              <ol className="flex flex-col">
                {grn.history.map((event, index) => (
                  <li
                    key={index}
                    className="relative flex gap-3 pb-4 last:pb-0"
                  >
                    {index < grn.history.length - 1 && (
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
    </div>
  )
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
