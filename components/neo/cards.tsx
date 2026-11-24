"use client"

import type { DefaultValues } from "react-hook-form"

import { stores } from "@/lib/neo/bridge"
import { dayFull, hrefOf, money, qty } from "@/lib/neo/records"
import type { NeoCard, NeoRef } from "@/lib/neo/types"
import { findOption } from "@/lib/options"
import {
  checkBill,
  TOLERANCE,
  type LineCheck,
} from "@/lib/purchase-orders/matching"
import {
  lineQuantities,
  orderLines,
  orderTotals,
  vendorName,
  type PurchaseOrder,
} from "@/lib/purchase-orders/orders"
import { paymentTerms } from "@/lib/purchase-orders/schema"
import {
  godowns,
  items as itemMasters,
  ledgers as ledgerMasters,
} from "@/lib/purchase-voucher/masters"
import type {
  ItemLine,
  LedgerLine,
  PurchaseVoucher,
} from "@/lib/purchase-voucher/schema"
import { voucherTotal } from "@/lib/purchases/bills"
import { salesItems, salesLedgers } from "@/lib/sales-orders/masters"
import {
  customerName,
  lineQuantities as soQuantities,
  orderTotals as soTotals,
  type SalesOrder,
} from "@/lib/sales-orders/orders"
import type { SalesOrderForm } from "@/lib/sales-orders/schema"
import type { PurchaseOrderForm } from "@/lib/purchase-orders/schema"
import { cn } from "@/lib/utils"
import { ArrowUpRight } from "./icons"

/**
 * Neo's documents, read at full size beside the chat. Each is the record as
 * it will be (a preview to raise or record) or as it is (a live one, read
 * from the store). They read like the PO page, quieter: facts first, then
 * the lines, then the total.
 */

const num = (value: unknown) => Number(value) || 0
const termLabel = (id?: string) =>
  paymentTerms.find((t) => t.value === id)?.label ?? "—"

function Page({
  kind,
  no,
  status,
  open,
  children,
}: {
  kind: string
  no?: string
  status?: string
  /** Opens the record's own page. */
  open?: () => void
  children: React.ReactNode
}) {
  return (
    <article className="@container mx-auto flex max-w-[880px] flex-col gap-6 px-6 py-6">
      <header className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-body-small text-subtle">{kind}</p>
          <h3 className="truncate text-heading-large text-foreground">
            {no || "—"}
          </h3>
        </div>
        <div className="flex flex-none items-center gap-2">
          {status && (
            <span className="flex items-center gap-1.5 text-body-small text-subtle">
              <span className="size-1.5 rounded-full bg-current" />
              {status}
            </span>
          )}
          {open && (
            <button
              type="button"
              onClick={open}
              className="flex h-7 items-center gap-1 rounded-md px-2 text-label-small text-brand outline-none hover:bg-hover focus-visible:shadow-focus-ring"
            >
              Open
              <ArrowUpRight className="size-3.5" />
            </button>
          )}
        </div>
      </header>
      {children}
    </article>
  )
}

function Facts({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-3 @[36rem]:grid-cols-3">
      {rows.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-body-small text-subtle">{label}</dt>
          <dd className="truncate text-body-medium text-foreground">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** A ruled table in the Foundations table look: header tint, figures right. */
function Lines({
  head,
  rows,
  foot,
}: {
  head: { label: string; num?: boolean }[]
  rows: React.ReactNode[][]
  foot?: React.ReactNode[]
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full border-collapse text-body-medium">
        <thead>
          <tr className="bg-table-header">
            {head.map((h) => (
              <th
                key={h.label}
                className={cn(
                  "h-row-header border-b border-border px-cell text-left text-body-small font-normal whitespace-nowrap text-muted-foreground",
                  h.num && "text-right"
                )}
              >
                {h.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-b border-border last:border-0">
              {row.map((cell, j) => (
                <td
                  key={j}
                  className={cn(
                    "px-cell py-2.5 align-top text-foreground",
                    head[j]?.num && "text-right whitespace-nowrap tabular-nums"
                  )}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {foot && (
          <tfoot>
            <tr className="border-t border-border bg-muted">
              {foot.map((cell, j) => (
                <td
                  key={j}
                  className={cn(
                    "px-cell py-2.5 text-body-medium-strong text-foreground",
                    head[j]?.num && "text-right whitespace-nowrap tabular-nums"
                  )}
                >
                  {cell}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  )
}

function Total({
  label,
  value,
  note,
}: {
  label: string
  value: number
  note?: string
}) {
  return (
    <div className="flex items-end justify-between gap-4 rounded-lg bg-secondary px-4 py-3">
      <div>
        <p className="text-heading-small text-foreground">{label}</p>
        {note && <p className="text-body-small text-subtle">{note}</p>}
      </div>
      <p className="text-metric-medium whitespace-nowrap text-foreground tabular-nums">
        {money(value)}
      </p>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Purchase order

const STATUS: Record<string, string> = {
  draft: "Draft",
  "to-receive-and-bill": "To receive and bill",
  "to-receive": "To receive",
  "to-bill": "To bill",
  completed: "Completed",
  "on-hold": "On hold",
  "short-closed": "Short-closed",
  cancelled: "Cancelled",
  open: "Open",
  closed: "Closed",
}

function OrderBody({
  form,
  po,
}: {
  form: DefaultValues<PurchaseOrderForm>
  po?: PurchaseOrder
}) {
  const lines = orderLines(form)
  const charges = ((form.ledgers ?? []) as LedgerLine[]).filter(
    (l) => l?.ledgerId && num(l.amount) > 0
  )
  const quantities = po ? lineQuantities(po, stores().orders.links) : undefined
  const totals = orderTotals(form)
  return (
    <>
      <Facts
        rows={[
          ["Vendor", vendorName(form.vendorId ?? "")],
          ["PO date", dayFull(form.poDate as Date | undefined)],
          ["Delivery by", dayFull(form.expectedDate as Date | undefined)],
          ["Payment terms", termLabel(form.paymentTermsId)],
          [
            "Deliver to",
            findOption(godowns, form.deliverToId ?? "")?.label ?? "—",
          ],
          ["Vendor's quote", form.quoteRef || "—"],
        ]}
      />
      <Lines
        head={[
          { label: "Item" },
          { label: "Qty", num: true },
          { label: "Rate", num: true },
          ...(quantities
            ? [
                { label: "Received", num: true },
                { label: "Billed", num: true },
              ]
            : []),
          { label: "Amount", num: true },
        ]}
        rows={[
          ...lines.map((line, i) => {
            const master = findOption(itemMasters, line.itemId)
            const q = quantities?.[i]
            return [
              <span key="i" className="block min-w-40">
                {master?.label ?? line.itemId}
                <span className="block text-body-small text-subtle">
                  HSN {line.hsn || master?.hsn} · GST {line.gstRate}% on the
                  bill
                </span>
              </span>,
              qty(num(line.qty), master?.unit),
              money(num(line.rate)),
              ...(q ? [qty(q.received), qty(q.billed)] : []),
              money(num(line.amount)),
            ]
          }),
          ...charges.map((line) => [
            findOption(ledgerMasters, line.ledgerId)?.label ?? line.ledgerId,
            "",
            "",
            ...(quantities ? ["", ""] : []),
            money(num(line.amount)),
          ]),
        ]}
      />
      <Total
        label="Order value"
        value={totals.total}
        note="GST is added on the bill, not the order."
      />
      {form.notes ? (
        <p className="text-body-medium text-subtle">{form.notes}</p>
      ) : null}
    </>
  )
}

export function OrderDoc({
  card,
  onRef,
}: {
  card: Extract<NeoCard, { kind: "order" }>
  onRef: (ref: NeoRef) => void
}) {
  const s = stores()
  const po = card.id ? s.orders.get(card.id) : undefined
  if (po)
    return (
      <Page
        kind="Purchase order"
        no={po.poNo}
        status={STATUS[po.state === "open" ? "open" : po.state]}
        open={() => onRef({ label: po.poNo, href: hrefOf.po(po.id) })}
      >
        <OrderBody form={po.order} po={po} />
      </Page>
    )
  const form = card.draft?.form
  if (!form) return null
  const base = card.draft?.baseId ? s.orders.get(card.draft.baseId) : undefined
  return (
    <Page
      kind={
        base
          ? "Purchase order, with your changes"
          : "Purchase order, not raised yet"
      }
      no={form.poNo}
      status={base ? "Changes to save" : "Preview"}
    >
      <OrderBody form={form} po={base} />
    </Page>
  )
}

// ---------------------------------------------------------------------------
// Sales order

function SalesBody({
  form,
  so,
}: {
  form: DefaultValues<SalesOrderForm>
  so?: SalesOrder
}) {
  const lines = ((form.items ?? []) as ItemLine[]).filter(
    (l) => l?.itemId && num(l.qty) > 0
  )
  const charges = ((form.ledgers ?? []) as LedgerLine[]).filter(
    (l) => l?.ledgerId && num(l.amount) > 0
  )
  const quantities = so ? soQuantities(so) : undefined
  return (
    <>
      <Facts
        rows={[
          ["Customer", customerName(form.customerId ?? "")],
          ["SO date", dayFull(form.soDate as Date | undefined)],
          ["Ship by", dayFull(form.expectedDate as Date | undefined)],
          ["Payment terms", termLabel(form.paymentTermsId)],
          [
            "Dispatch from",
            findOption(godowns, form.dispatchFromId ?? "")?.label ?? "—",
          ],
          ["Customer's PO", form.customerPoRef || "—"],
        ]}
      />
      <Lines
        head={[
          { label: "Item" },
          { label: "Qty", num: true },
          { label: "Rate", num: true },
          ...(quantities
            ? [
                { label: "Dispatched", num: true },
                { label: "Invoiced", num: true },
              ]
            : []),
          { label: "Amount", num: true },
        ]}
        rows={[
          ...lines.map((line, i) => {
            const master = findOption(salesItems, line.itemId)
            const q = quantities?.[i]
            return [
              <span key="i" className="block min-w-40">
                {master?.label ?? line.itemId}
                <span className="block text-body-small text-subtle">
                  HSN {line.hsn || master?.hsn} · GST {line.gstRate}% on the
                  invoice
                </span>
              </span>,
              qty(num(line.qty), master?.unit),
              money(num(line.rate)),
              ...(q ? [qty(q.dispatched), qty(q.invoiced)] : []),
              money(num(line.amount)),
            ]
          }),
          ...charges.map((line) => [
            findOption(salesLedgers, line.ledgerId)?.label ?? line.ledgerId,
            "",
            "",
            ...(quantities ? ["", ""] : []),
            money(num(line.amount)),
          ]),
        ]}
      />
      <Total
        label="Order value"
        value={soTotals(form).total}
        note="GST is added on the invoice, not the order."
      />
    </>
  )
}

export function SalesOrderDoc({
  card,
  onRef,
}: {
  card: Extract<NeoCard, { kind: "sales-order" }>
  onRef: (ref: NeoRef) => void
}) {
  const s = stores()
  const so = card.id ? s.sales.get(card.id) : undefined
  if (so)
    return (
      <Page
        kind="Sales order"
        no={so.soNo}
        status={STATUS[so.state]}
        open={() => onRef({ label: so.soNo, href: hrefOf.so(so.id) })}
      >
        <SalesBody form={so.order} so={so} />
      </Page>
    )
  const form = card.draft?.form
  if (!form) return null
  const base = card.draft?.baseId ? s.sales.get(card.draft.baseId) : undefined
  return (
    <Page
      kind={
        base ? "Sales order, with your changes" : "Sales order, not raised yet"
      }
      no={form.soNo}
      status={base ? "Changes to save" : "Preview"}
    >
      <SalesBody form={form} so={base} />
    </Page>
  )
}

// ---------------------------------------------------------------------------
// Receipt note

export function ReceiptDoc({
  card,
  onRef,
}: {
  card: Extract<NeoCard, { kind: "receipt" }>
  onRef: (ref: NeoRef) => void
}) {
  const s = stores()
  const grn = card.id ? s.orders.getReceipt(card.id) : undefined
  if (grn)
    return (
      <Page
        kind="Receipt note"
        no={grn.grnNo}
        status={grn.syncStatus === "synced" ? "Synced" : "Not synced"}
        open={() => onRef({ label: grn.grnNo, href: hrefOf.grn(grn.id) })}
      >
        <Facts
          rows={[
            ["Vendor", vendorName(grn.vendorId)],
            ["Received on", dayFull(grn.date)],
            ["Godown", findOption(godowns, grn.godownId)?.label ?? "—"],
            ["Challan no.", grn.challanNo || "—"],
          ]}
        />
        <Lines
          head={[
            { label: "Item" },
            { label: "Accepted", num: true },
            { label: "Rejected", num: true },
          ]}
          rows={grn.lines.map((line) => {
            const master = findOption(itemMasters, line.itemId)
            return [
              <span key="i">
                {master?.label}
                {line.reason && (
                  <span className="block text-body-small text-subtle">
                    Rejected: {line.reason}
                  </span>
                )}
              </span>,
              qty(line.accepted, master?.unit),
              line.rejected ? qty(line.rejected, master?.unit) : "—",
            ]
          })}
        />
      </Page>
    )
  const draft = card.draft
  if (!draft) return null
  const f = draft.form
  return (
    <Page
      kind="Receipt note, not recorded yet"
      no={f.receiptNo}
      status="Preview"
    >
      <Facts
        rows={[
          ["Vendor", vendorName(draft.vendorId)],
          ["Received on", dayFull(f.receiptDate)],
          ["Godown", findOption(godowns, f.godownId)?.label ?? "—"],
          ["Challan no.", f.challanNo || "—"],
          ["Vehicle no.", f.vehicleNo || "—"],
        ]}
      />
      <Lines
        head={[
          { label: "Item" },
          { label: "PO" },
          { label: "Ordered", num: true },
          { label: "Already in", num: true },
          { label: "Accepted", num: true },
          { label: "Rejected", num: true },
        ]}
        rows={draft.rows.map((row, i) => {
          const master = findOption(itemMasters, row.itemId)
          const line = f.lines[i]
          const extra = Math.max(
            0,
            row.received + num(line.accepted) - row.ordered
          )
          const over = extra
            ? {
                over: extra,
                severity:
                  extra / row.ordered <= TOLERANCE.qty + 1e-9
                    ? ("amber" as const)
                    : ("red" as const),
              }
            : null
          return [
            <span key="i">
              {master?.label}
              {line.reason && (
                <span className="block text-body-small text-subtle">
                  Rejected: {line.reason}
                </span>
              )}
              {over && (
                <span
                  className={cn(
                    "block text-body-small",
                    over.severity === "red"
                      ? "text-destructive"
                      : "text-warning"
                  )}
                >
                  {qty(over.over, master?.unit)} more than ordered
                  {over.severity === "amber"
                    ? `, within the ${TOLERANCE.qty * 100}% allowance`
                    : `, past the ${TOLERANCE.qty * 100}% allowance`}
                </span>
              )}
            </span>,
            row.poNo,
            qty(row.ordered, master?.unit),
            qty(row.received, master?.unit),
            line.accepted ? qty(num(line.accepted), master?.unit) : "—",
            line.rejected ? qty(num(line.rejected), master?.unit) : "—",
          ]
        })}
      />
      <p className="text-body-small text-subtle">
        Accepted goods count towards each order. Rejected goods go back to the
        vendor and post as Rejections Out in Tally.
      </p>
    </Page>
  )
}

// ---------------------------------------------------------------------------
// Bill beside its PO

function FlagText({ check }: { check: LineCheck }) {
  if (!check.flags.length)
    return <span className="text-body-small text-success">Matches the PO</span>
  return (
    <span className="flex flex-col">
      {check.flags.map((flag) => (
        <span
          key={flag.text}
          className={cn(
            "text-body-small",
            flag.severity === "red" ? "text-destructive" : "text-warning"
          )}
        >
          {flag.text}
        </span>
      ))}
    </span>
  )
}

export function BillMatchDoc({
  card,
  onRef,
}: {
  card: Extract<NeoCard, { kind: "bill-match" }>
  onRef: (ref: NeoRef) => void
}) {
  const s = stores()
  const bill = s.bills.get(card.billId)
  if (!bill) return null
  const po = card.orderId ? s.orders.get(card.orderId) : undefined
  const voucher = bill.voucher
  const lines = ((voucher.items ?? []) as ItemLine[])
    .map((line, index) => ({ line, index }))
    .filter(({ line }) => line?.itemId)
  const pairs = po
    ? Object.fromEntries(
        lines.map(({ line, index }) => [
          index,
          line.orderLineId ||
            orderLines(po.order).find((l) => l.itemId === line.itemId)
              ?.lineId ||
            "",
        ])
      )
    : {}
  const checks = po
    ? checkBill(
        po,
        s.orders.links,
        voucher as Partial<PurchaseVoucher>,
        pairs,
        bill.id
      )
    : []
  return (
    <Page
      kind={po ? `Bill against ${po.poNo}` : "Bill, unordered"}
      no={bill.voucherNo || bill.file?.name}
      status={bill.status === "approved" ? "Approved" : "To review"}
      open={() => onRef({ label: bill.voucherNo, href: hrefOf.bill(bill) })}
    >
      <Facts
        rows={[
          ["Vendor", vendorName(bill.vendorId)],
          ["Supplier invoice", bill.invoiceNo || "—"],
          ["Bill date", dayFull(bill.billDate)],
          ["PO on the bill", (voucher.poNo as string) || "—"],
          ["Matched to", po ? po.poNo : "No order"],
          ["Grand total", money(voucherTotal(voucher))],
        ]}
      />
      <Lines
        head={[
          { label: "Item" },
          { label: "Billed", num: true },
          { label: "Rate", num: true },
          ...(po
            ? [
                { label: "PO rate", num: true },
                { label: "Can bill", num: true },
              ]
            : []),
          { label: "Check" },
        ]}
        rows={lines.map(({ line, index }) => {
          const master = findOption(itemMasters, line.itemId)
          const check = checks.find((c) => c.index === index)
          return [
            master?.label ?? line.itemId,
            qty(num(line.qty), master?.unit),
            money(num(line.rate)),
            ...(po
              ? [
                  check?.poRate !== undefined ? money(check.poRate) : "—",
                  check?.billable !== undefined
                    ? qty(check.billable, master?.unit)
                    : "—",
                ]
              : []),
            check ? (
              <FlagText key="f" check={check} />
            ) : (
              <span key="f" className="text-body-small text-subtle">
                No order to check against
              </span>
            ),
          ]
        })}
      />
      <p className="text-body-small text-subtle">
        Amber is inside the allowance (rate ±{TOLERANCE.rate * 100}%, qty ±
        {TOLERANCE.qty * 100}%), red is outside it. Neither stops approval.
      </p>
    </Page>
  )
}
