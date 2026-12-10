"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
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
import { CircleXIcon, MoreHorizontalIcon } from "@/components/icons"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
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
import { Person } from "@/components/purchases/table-parts"
import {
  RecordPanel,
  SyncTool,
  ToolButton,
} from "@/components/record/record-panel"
import { Activity } from "./order-view"
import { useOrders } from "./orders-provider"
import { useCan } from "@/components/rbac/role-provider"
import { ReceiptStatusCell } from "./statuses"

const date = (value?: Date) => (value ? format(value, "dd-MM-yyyy") : "—")
const qty = (value: number, unit?: string) =>
  `${value.toLocaleString("en-IN")}${unit ? ` ${unit}` : ""}`

const FORM_ID = "receipt-record"

/** A receipt link from before the panel: Receipt Notes, with it open. */
export function ReceiptNoteScreen({ id }: { id: string }) {
  const router = useRouter()
  React.useEffect(() => {
    router.replace(`/receipt-notes?id=${id}`)
  }, [router, id])
  return null
}

/**
 * One receipt note, docked beside Receipt Notes (the shared record panel,
 * as an approved bill opens beside All bills): what came in, against which
 * order lines, what was turned back and why, and what's been billed. A
 * receipt note isn't edited after it's recorded, so there's no pencil.
 */
export function ReceiptRecordPanel({
  grn,
  rows,
  onOpen,
  onClose,
  expanded,
  onExpandedChange,
  mapHref,
}: {
  grn: ReceiptNote
  /** The list's rows, in the order the table shows them. */
  rows: ReceiptNote[]
  onOpen: (grn: ReceiptNote) => void
  onClose: () => void
  expanded: boolean
  onExpandedChange: (expanded: boolean) => void
  /** Where "Show on map" goes; left out on the map itself. */
  mapHref?: string
}) {
  const router = useRouter()
  const store = useOrders()
  const bills = useBills()
  const maySync = useCan("sync")
  const links = store.links
  const vendor = findOption(vendors, grn.vendorId)
  const status = receiptStatus(grn, links)
  const orders = receiptOrders(grn, links)
  const billing = receiptLineBilling(grn, links)
  const rejected = grn.lines.some((line) => line.rejected > 0)
  // One order: it's named above, so the lines needn't repeat it.
  const manyOrders = orders.length > 1
  const num = "text-right tabular-nums"
  const at = rows.findIndex((row) => row.id === grn.id)
  const syncable =
    maySync && grn.syncStatus !== "synced" && grn.syncStatus !== "syncing"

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
    <RecordPanel
      label="Receipt note"
      noun="receipt note"
      at={at}
      count={rows.length}
      onStep={(by) => onOpen(rows[at + by])}
      onClose={onClose}
      expanded={expanded}
      onExpandedChange={onExpandedChange}
      editing={false}
      onCancelEdit={() => {}}
      formId={FORM_ID}
      tools={
        <>
          {(syncable || mapHref) && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <ToolButton label="More actions">
                  <MoreHorizontalIcon />
                </ToolButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-48">
                {mapHref && (
                  <DropdownMenuItem onSelect={() => router.push(mapHref)}>
                    Show on map
                  </DropdownMenuItem>
                )}
                {syncable && (
                  <DropdownMenuItem onSelect={sync}>
                    Sync to Tally
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <SyncTool status={grn.syncStatus} error={grn.syncError} />
        </>
      }
    >
      <main className="@container relative h-full min-h-0 flex-1 overflow-y-auto bg-background">
        <div className="flex flex-col gap-6 px-8 pt-6 pb-20">
          <header className="flex items-center gap-3 border-b pb-5">
            <h1 className="shrink-0 text-heading-xlarge font-light">
              {grn.grnNo}
            </h1>
            <span className="flex min-w-0">
              <ReceiptStatusCell status={status} />
            </span>
            <span className="ml-auto shrink-0 text-heading-medium tabular-nums">
              {date(grn.date)}
            </span>
          </header>

          {grn.syncStatus === "failed" && grn.syncError && (
            <Alert variant="destructive">
              <CircleXIcon />
              <AlertTitle>Couldn&apos;t sync to Tally</AlertTitle>
              <AlertDescription>{grn.syncError}</AlertDescription>
            </Alert>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Receipt Details</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-x-5 gap-y-4 @md:grid-cols-2 @2xl:grid-cols-4">
                <Fact label="Vendor">
                  <span className="block truncate">{vendor?.label ?? "—"}</span>
                  <span className="block text-body-small text-label">
                    {vendor?.gstin || "Unregistered"}
                  </span>
                </Fact>
                <Fact label="Receipt Date">{date(grn.date)}</Fact>
                <Fact label="Received At">
                  {godownName(grn.godownId) || "—"}
                </Fact>
                <Fact label="Purchase Order">
                  {orders.length
                    ? orders.map((order, index) => (
                        <React.Fragment key={order.id}>
                          {index > 0 && ", "}
                          <Link
                            href={`/purchase-orders?id=${order.id}`}
                            className="rounded-sm text-(--aia-link) outline-none hover:underline focus-visible:shadow-focus-ring"
                          >
                            {order.no}
                          </Link>
                        </React.Fragment>
                      ))
                    : "—"}
                </Fact>
                <Fact label="Delivery Challan">
                  {grn.challanNo ?? "—"}
                  {grn.challanDate && (
                    <span className="block text-body-small text-label">
                      {date(grn.challanDate)}
                    </span>
                  )}
                </Fact>
                <Fact label="Vehicle No">{grn.vehicleNo ?? "—"}</Fact>
                <Fact label="Recorded By">
                  <Person name={grn.recordedBy} />
                </Fact>
                <Fact label="Revision">{grn.rev}</Fact>
                {grn.notes && (
                  <Fact label="Notes" className="@md:col-span-2">
                    <span className="whitespace-pre-line">{grn.notes}</span>
                  </Fact>
                )}
              </dl>
            </CardContent>
          </Card>

          <Separator />

          <section className="flex flex-col gap-3">
            <h2 className="text-heading-xsmall text-heading">Lines</h2>
            <div className="overflow-hidden rounded-lg border">
              <Table columnLines className="table-fixed">
                <TableHeader className="bg-table-header">
                  <TableRow>
                    <TableHead>Item</TableHead>
                    {manyOrders && (
                      <TableHead className="w-32">PO no.</TableHead>
                    )}
                    <TableHead className={cn("w-20", num)}>Received</TableHead>
                    <TableHead className={cn("w-20", num)}>Accepted</TableHead>
                    <TableHead className={cn("w-20", num)}>Rejected</TableHead>
                    <TableHead className={cn("w-20", num)}>Billed</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {grn.lines.map((line, index) => {
                    const master = findOption(itemMasters, line.itemId)
                    const order = receiptLineOrder(grn, line.lineId, links)
                    const billed = billing[index].billed
                    return (
                      <TableRow key={line.lineId} className="align-top">
                        <TableCell>
                          <span
                            className="block truncate"
                            title={master?.label}
                          >
                            {master?.label ?? "—"}
                          </span>
                          {line.reason && (
                            <span className="block text-body-small whitespace-normal text-label">
                              Rejected: {line.reason}
                            </span>
                          )}
                        </TableCell>
                        {manyOrders && (
                          <TableCell className="text-label">
                            {order?.docNo ?? "—"}
                          </TableCell>
                        )}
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
                      b.voucherNo === link.from.docNo && b.status === "approved"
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
                        {date(link.date)} · {total.toLocaleString("en-IN")}{" "}
                        billed
                      </span>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
          <Separator />

          <section className="flex flex-col gap-3">
            <h2 className="text-heading-xsmall text-heading">Activity</h2>
            <Activity history={grn.history} />
          </section>
        </div>
      </main>
    </RecordPanel>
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
      <dt className="text-label-small text-label">{label}</dt>
      <dd className="min-w-0 text-body-medium">{children}</dd>
    </div>
  )
}
