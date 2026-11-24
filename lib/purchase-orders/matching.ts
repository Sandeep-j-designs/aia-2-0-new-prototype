// Matching a bill to its order, and the variance flags (P2P PRD, "Matching
// rule" and "Variance flags"). The same rule as receipt notes:
//
//   bill quotes a PO no.? ── yes ──► exact match on PO no. + vendor
//          │ no
//          ▼
//   suggest the vendor's open orders, ranked by item + qty overlap
//          ▼
//   Needs review: the person confirms the link and sees the differences
//
// A bill with no order is a normal purchase, tagged Unordered, never held.
// Phase 1 only flags; nothing here blocks approval.

import { findOption } from "@/lib/options"
import { items as itemMasters } from "@/lib/purchase-voucher/masters"
import {
  isBlankItemLine,
  type ItemLine,
  type PurchaseVoucher,
} from "@/lib/purchase-voucher/schema"
import { linkedInto, type LineLink } from "./links"
import {
  isOpen,
  lineQuantities,
  orderLines,
  statusOf,
  type PurchaseOrder,
} from "./orders"
import type { ReceiptNote } from "./receipt-notes"

/**
 * Amber inside these, red outside. PRD open question #4 suggests rate ±2%
 * and qty ±5%; product hasn't settled them, so they live here, one place.
 */
export const TOLERANCE = { rate: 0.02, qty: 0.05 }

const num = (value: unknown) => Number(value) || 0
const normalise = (poNo: string) => poNo.trim().toLowerCase()

/** The bill's item lines that hold something, with their place in the form. */
export function billLines(voucher: Partial<PurchaseVoucher>) {
  return (voucher.items ?? [])
    .map((line, index) => ({ line: line as ItemLine, index }))
    .filter(({ line }) => line && !isBlankItemLine(line))
}

/** Exact match on PO no. and vendor, case-insensitive (PRD). */
export function orderByRef(
  orders: PurchaseOrder[],
  vendorId: string,
  poNo: string | undefined
) {
  if (!poNo?.trim()) return undefined
  return orders.find(
    (po) =>
      po.state !== "draft" &&
      po.vendorId === vendorId &&
      normalise(po.poNo) === normalise(poNo)
  )
}

export type Suggestion = { po: PurchaseOrder; score: number; items: number }

/**
 * The vendor's open orders, best first: one point per bill item the order
 * carries, plus up to one more for how much of the bill's quantity it can
 * still take. Orders that share nothing with the bill aren't suggested.
 */
export function suggestOrders(
  orders: PurchaseOrder[],
  links: LineLink[],
  voucher: Partial<PurchaseVoucher>,
  limit = 3
): Suggestion[] {
  const lines = billLines(voucher)
  return orders
    .filter(
      (po) =>
        po.vendorId === voucher.vendorId && isOpen(statusOf(po, links))
    )
    .map((po) => {
      const poLines = orderLines(po.order)
      const quantities = lineQuantities(po, links)
      let items = 0
      let fit = 0
      for (const { line } of lines) {
        const at = poLines.findIndex((l) => l.itemId === line.itemId)
        if (at < 0) continue
        items += 1
        const open = Math.max(0, quantities[at].ordered - quantities[at].billed)
        const want = num(line.qty)
        fit += want > 0 ? Math.min(open, want) / want : 0
      }
      return { po, items, score: items + (lines.length ? fit / lines.length : 0) }
    })
    .filter((s) => s.items > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
}

/**
 * Pairs each bill line with a PO line of the same item, the first that can
 * still be billed. A line someone already paired keeps its pairing.
 */
export function pairLines(
  po: PurchaseOrder,
  links: LineLink[],
  voucher: Partial<PurchaseVoucher>
): Record<number, string> {
  const poLines = orderLines(po.order)
  const quantities = lineQuantities(po, links)
  const pairs: Record<number, string> = {}
  for (const { line, index } of billLines(voucher)) {
    if (
      line.orderLineId &&
      poLines.some((l) => l.lineId === line.orderLineId)
    ) {
      pairs[index] = line.orderLineId
      continue
    }
    const candidates = poLines
      .map((l, i) => ({ l, q: quantities[i] }))
      .filter(({ l }) => l.itemId === line.itemId)
    const open =
      candidates.find(({ q }) => q.billed < q.ordered) ?? candidates[0]
    pairs[index] = open?.l.lineId ?? ""
  }
  return pairs
}

export type FlagKind = "rate" | "qty" | "tax" | "item"
export type Severity = "amber" | "red"
export type Flag = { kind: FlagKind; severity: Severity; text: string }

export type LineCheck = {
  index: number
  itemId: string
  billQty: number
  billRate: number
  billGst: string
  poLineId?: string
  poRate?: number
  poGst?: string
  /** What this bill line may bill: receipt notes' accepted, not yet billed,
   * or the order's unbilled quantity when nothing was received. */
  billable?: number
  /** Whether the billable figure comes from receipt notes (3-way). */
  received: boolean
  flags: Flag[]
}

const band = (ratio: number, limit: number): Severity =>
  ratio <= limit + 1e-9 ? "amber" : "red"

const pct = (ratio: number) =>
  `${(Math.round(ratio * 1000) / 10).toLocaleString("en-IN")}%`

/**
 * Checks every bill line against its PO line and receipt notes:
 * rate vs PO rate, qty vs accepted (or ordered), GST rate vs PO, and items
 * the order doesn't have. `excludeBillId` leaves out this bill's own links,
 * so an approved bill doesn't count against itself.
 */
export function checkBill(
  po: PurchaseOrder,
  links: LineLink[],
  voucher: Partial<PurchaseVoucher>,
  pairs: Record<number, string>,
  excludeBillId?: string
): LineCheck[] {
  const others = excludeBillId
    ? links.filter((link) => link.from.docId !== excludeBillId)
    : links
  const poLines = orderLines(po.order)
  const quantities = lineQuantities(po, others)
  // Several bill lines on one PO line share what it can take.
  const used: Record<string, number> = {}

  return billLines(voucher).map(({ line, index }) => {
    const master = findOption(itemMasters, line.itemId)
    const unit = master?.unit ?? ""
    const check: LineCheck = {
      index,
      itemId: line.itemId,
      billQty: num(line.qty),
      billRate: num(line.rate),
      billGst: line.gstRate,
      received: false,
      flags: [],
    }
    const at = poLines.findIndex((l) => l.lineId === pairs[index])
    if (at < 0) {
      check.flags.push({
        kind: "item",
        severity: "red",
        text: `${master?.label ?? "This item"} isn't on ${po.poNo}`,
      })
      return check
    }
    const poLine = poLines[at]
    const q = quantities[at]
    check.poLineId = poLine.lineId
    check.poRate = num(poLine.rate)
    check.poGst = poLine.gstRate

    // Rate: bill vs PO.
    if (check.poRate > 0 && check.billRate !== check.poRate) {
      const diff = check.billRate - check.poRate
      const ratio = Math.abs(diff) / check.poRate
      check.flags.push({
        kind: "rate",
        severity: band(ratio, TOLERANCE.rate),
        text: `Rate ₹${Math.abs(diff).toFixed(2)}/${unit} ${diff > 0 ? "above" : "below"} the PO (${pct(ratio)})`,
      })
    }

    // Quantity: against what receipt notes accepted and nobody billed yet,
    // or, with no receipt note, against what the order hasn't billed.
    const receivedUnbilled = Math.max(0, q.received - q.billed)
    check.received = q.received > 0
    const billable =
      (check.received ? receivedUnbilled : Math.max(0, q.ordered - q.billed)) -
      (used[poLine.lineId ?? ""] ?? 0)
    used[poLine.lineId ?? ""] =
      (used[poLine.lineId ?? ""] ?? 0) + check.billQty
    check.billable = Math.max(0, billable)
    const over = check.billQty - check.billable
    if (over > 0) {
      const ratio = check.billable > 0 ? over / check.billable : Infinity
      const qty = `${over.toLocaleString("en-IN")} ${unit}`.trim()
      check.flags.push({
        kind: "qty",
        severity: band(ratio, TOLERANCE.qty),
        text: check.received
          ? `${qty} more than received and not yet billed`
          : `${qty} more than ordered and not yet billed`,
      })
    }

    // Tax: any difference is red.
    if (poLine.gstRate && line.gstRate && poLine.gstRate !== line.gstRate)
      check.flags.push({
        kind: "tax",
        severity: "red",
        text: `GST ${line.gstRate}% on the bill, ${poLine.gstRate}% on the PO`,
      })

    return check
  })
}

export const worstSeverity = (checks: LineCheck[]): Severity | null =>
  checks.some((c) => c.flags.some((f) => f.severity === "red"))
    ? "red"
    : checks.some((c) => c.flags.length)
      ? "amber"
      : null

export type PurchaseLinkStatus = "unordered" | "po" | "po-grn"

/** The PRD's purchase status, from where the bill's quantities went. */
export function purchaseLinkStatus(
  orderId: string | undefined,
  checks: LineCheck[]
): PurchaseLinkStatus {
  if (!orderId) return "unordered"
  return checks.some((c) => c.received) ? "po-grn" : "po"
}

export const PURCHASE_LINK_LABEL: Record<PurchaseLinkStatus, string> = {
  unordered: "Unordered",
  po: "Linked to PO",
  "po-grn": "Linked to PO + GRN",
}

/**
 * The links a bill makes when it's approved: each line to its PO line for
 * the billed quantity, and to receipt note lines on that PO line, first
 * come first billed, for as much as they still have unbilled. Tally does
 * the same pairing with the receipt note's tracking no.
 */
export function billLinks(
  bill: { id: string; voucherNo: string; date: Date },
  po: PurchaseOrder,
  receipts: ReceiptNote[],
  links: LineLink[],
  voucher: Partial<PurchaseVoucher>,
  pairs: Record<number, string>
): Omit<LineLink, "id">[] {
  const others = links.filter((link) => link.from.docId !== bill.id)
  const out: Omit<LineLink, "id">[] = []
  const taken: Record<string, number> = {}

  for (const { line, index } of billLines(voucher)) {
    const poLineId = pairs[index]
    if (!poLineId) continue
    const qty = num(line.qty)
    const from = {
      kind: "bill" as const,
      docId: bill.id,
      docNo: bill.voucherNo,
      lineId: line.lineId ?? `${bill.id}-l${index + 1}`,
    }
    out.push({
      from,
      to: { kind: "po", docId: po.id, docNo: po.poNo, lineId: poLineId },
      qty,
      date: bill.date,
    })
    // Receipt lines on this PO line, oldest first.
    const receiptLines = others
      .filter(
        (link) =>
          link.from.kind === "grn" &&
          link.to.docId === po.id &&
          link.to.lineId === poLineId
      )
      .map((link) => ({
        link,
        grn: receipts.find((g) => g.id === link.from.docId),
      }))
      .sort(
        (a, b) => (a.grn?.date.getTime() ?? 0) - (b.grn?.date.getTime() ?? 0)
      )
    let rest = qty
    for (const { link } of receiptLines) {
      if (rest <= 0) break
      const key = `${link.from.docId}:${link.from.lineId}`
      const open =
        link.qty -
        linkedInto(
          others,
          { docId: link.from.docId, lineId: link.from.lineId },
          "bill"
        ) -
        (taken[key] ?? 0)
      if (open <= 0) continue
      const take = Math.min(open, rest)
      taken[key] = (taken[key] ?? 0) + take
      rest -= take
      out.push({
        from,
        to: {
          kind: "grn",
          docId: link.from.docId,
          docNo: link.from.docNo,
          lineId: link.from.lineId,
        },
        qty: take,
        date: bill.date,
      })
    }
  }
  return out
}
