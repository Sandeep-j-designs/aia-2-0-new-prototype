// Matching a bill to its order, and the variance flags (P2P PRD, "Matching
// rule" and "Variance flags"). The same rule as receipt notes:
//
//   bill quotes PO nos.? ── yes ──► exact match on each PO no. + vendor
//          │ no
//          ▼
//   suggest the vendor's open orders, ranked by item + qty overlap
//          ▼
//   Needs review: the person confirms the link and sees the differences
//
// A bill with no order is a normal purchase, tagged Unordered, never held.
// Phase 1 only flags; nothing here blocks approval.
//
// One bill can cover several orders from its vendor (Zoho and Tally both
// allow it), so the link lives on each line: the order and its line, as
// Tally keeps Order No. per item line (zone 10 of the research board).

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

/**
 * Every order the bill quotes: a PO no. field can carry several
 * ("PO/26-27/0043, 0045" reads as two when the series is the same).
 */
export function ordersByRef(
  orders: PurchaseOrder[],
  vendorId: string,
  poNo: string | undefined
) {
  if (!poNo?.trim()) return []
  const refs = poNo
    .split(/[,;&\n]|\band\b/i)
    .map((ref) => ref.trim())
    .filter(Boolean)
  let series = ""
  const found: PurchaseOrder[] = []
  for (const ref of refs) {
    // "0045" after "PO/26-27/0043" borrows the series before it.
    const full = /^\d+$/.test(ref) && series ? `${series}${ref}` : ref
    series = full.slice(0, full.lastIndexOf("/") + 1) || series
    const po = orderByRef(orders, vendorId, full)
    if (po && !found.includes(po)) found.push(po)
  }
  return found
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
 * All the vendor's open orders, closest to the bill first, including ones
 * that share no item with it (Zoho's "Include n open POs" lists them all).
 */
export function openOrders(
  orders: PurchaseOrder[],
  links: LineLink[],
  voucher: Partial<PurchaseVoucher>,
  except: string[] = []
): Suggestion[] {
  const ranked = suggestOrders(orders, links, voucher, Infinity)
  const rest = orders
    .filter(
      (po) =>
        po.vendorId === voucher.vendorId &&
        isOpen(statusOf(po, links)) &&
        !ranked.some((s) => s.po.id === po.id)
    )
    .sort((a, b) => (a.poDate?.getTime() ?? 0) - (b.poDate?.getTime() ?? 0))
    .map((po) => ({ po, score: 0, items: 0 }))
  return [...ranked, ...rest].filter((s) => !except.includes(s.po.id))
}

/**
 * What a PO line can still be billed for: what receipt notes accepted and
 * nobody billed, or with nothing received, what the order hasn't billed.
 */
export function lineBillable(q: { ordered: number; received: number; billed: number }) {
  return Math.max(0, (q.received > 0 ? q.received : q.ordered) - q.billed)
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

/** A bill line's place on an order: the PO and its line. */
export type Pair = { orderId: string; lineId: string }

/**
 * Pairs each bill line with a line on one of its orders. A line someone
 * pointed at an order keeps it; the rest take the first line of the same
 * item that can still be billed, oldest order first (Tally clears orders
 * the same way). Lines marked not ordered are left out.
 */
export function pairAll(
  pos: PurchaseOrder[],
  links: LineLink[],
  voucher: Partial<PurchaseVoucher>
): Record<number, Pair> {
  const oldest = [...pos].sort(
    (a, b) => (a.poDate?.getTime() ?? 0) - (b.poDate?.getTime() ?? 0)
  )
  const lines = oldest.flatMap((po) => {
    const quantities = lineQuantities(po, links)
    return orderLines(po.order).map((line, i) => ({
      po,
      line,
      open: lineBillable(quantities[i]),
    }))
  })
  const used: Record<string, number> = {}
  const key = (orderId: string, lineId?: string) => `${orderId}:${lineId}`
  const pairs: Record<number, Pair> = {}
  for (const { line, index } of billLines(voucher)) {
    if (line.orderId === "") continue
    const qty = num(line.qty)
    const candidates = lines.filter(
      (c) =>
        c.line.itemId === line.itemId &&
        (!line.orderId || c.po.id === line.orderId)
    )
    const chosen =
      lines.find(
        (c) =>
          line.orderLineId &&
          c.line.lineId === line.orderLineId &&
          (!line.orderId || c.po.id === line.orderId)
      ) ??
      candidates.find(
        (c) => c.open - (used[key(c.po.id, c.line.lineId)] ?? 0) > 0
      ) ??
      candidates[0]
    if (!chosen) continue
    const k = key(chosen.po.id, chosen.line.lineId)
    used[k] = (used[k] ?? 0) + qty
    pairs[index] = { orderId: chosen.po.id, lineId: chosen.line.lineId ?? "" }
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
  /** The order this line is checked against, when it's on one. */
  orderId?: string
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
 * so an approved bill doesn't count against itself. One order; see
 * checkLines for a bill on several.
 */
export function checkBill(
  po: PurchaseOrder,
  links: LineLink[],
  voucher: Partial<PurchaseVoucher>,
  pairs: Record<number, string>,
  excludeBillId?: string
): LineCheck[] {
  const onOrder: Record<number, Pair> = {}
  for (const [index, lineId] of Object.entries(pairs))
    if (lineId) onOrder[Number(index)] = { orderId: po.id, lineId }
  return checkLines([po], links, voucher, onOrder, excludeBillId)
}

/**
 * The same checks for a bill on any number of orders. Lines marked not
 * ordered aren't checked; a line on none of the orders is flagged red.
 */
export function checkLines(
  pos: PurchaseOrder[],
  links: LineLink[],
  voucher: Partial<PurchaseVoucher>,
  pairs: Record<number, Pair>,
  excludeBillId?: string
): LineCheck[] {
  const others = excludeBillId
    ? links.filter((link) => link.from.docId !== excludeBillId)
    : links
  const byOrder = new Map(
    pos.map((po) => [
      po.id,
      { po, poLines: orderLines(po.order), quantities: lineQuantities(po, others) },
    ])
  )
  // Several bill lines on one PO line share what it can take.
  const used: Record<string, number> = {}

  return billLines(voucher)
    .filter(({ line }) => line.orderId !== "")
    .map(({ line, index }) => {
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
      const pair = pairs[index]
      const order = pair ? byOrder.get(pair.orderId) : undefined
      const at = order
        ? order.poLines.findIndex((l) => l.lineId === pair!.lineId)
        : -1
      if (!order || at < 0) {
        check.flags.push({
          kind: "item",
          severity: "red",
          text: `${master?.label ?? "This item"} isn't on ${
            pos.length === 1 ? pos[0].poNo : "any of the linked orders"
          }`,
        })
        return check
      }
      const { po, poLines, quantities } = order
      const poLine = poLines[at]
      const q = quantities[at]
      const usedKey = `${po.id}:${poLine.lineId}`
      check.orderId = po.id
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
          text: `Rate ₹${Math.abs(diff).toFixed(2)}/${unit} ${diff > 0 ? "above" : "below"} ${po.poNo} (${pct(ratio)})`,
        })
      }

      // Quantity: against what receipt notes accepted and nobody billed yet,
      // or, with no receipt note, against what the order hasn't billed.
      check.received = q.received > 0
      check.billable = Math.max(0, lineBillable(q) - (used[usedKey] ?? 0))
      used[usedKey] = (used[usedKey] ?? 0) + check.billQty
      const over = check.billQty - check.billable
      if (over > 0) {
        const ratio = check.billable > 0 ? over / check.billable : Infinity
        const qty = `${over.toLocaleString("en-IN")} ${unit}`.trim()
        check.flags.push({
          kind: "qty",
          severity: band(ratio, TOLERANCE.qty),
          text: check.received
            ? `${qty} more than received on ${po.poNo} and not yet billed`
            : `${qty} more than ordered on ${po.poNo} and not yet billed`,
        })
      }

      // Tax: any difference is red.
      if (poLine.gstRate && line.gstRate && poLine.gstRate !== line.gstRate)
        check.flags.push({
          kind: "tax",
          severity: "red",
          text: `GST ${line.gstRate}% on the bill, ${poLine.gstRate}% on ${po.poNo}`,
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
  orderIds: string | string[] | undefined,
  checks: LineCheck[]
): PurchaseLinkStatus {
  if (!orderIds?.length) return "unordered"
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
  pos: PurchaseOrder[],
  receipts: ReceiptNote[],
  links: LineLink[],
  voucher: Partial<PurchaseVoucher>,
  pairs: Record<number, Pair>
): Omit<LineLink, "id">[] {
  const others = links.filter((link) => link.from.docId !== bill.id)
  const out: Omit<LineLink, "id">[] = []
  const taken: Record<string, number> = {}

  for (const { line, index } of billLines(voucher)) {
    const po = pos.find((o) => o.id === pairs[index]?.orderId)
    const poLineId = pairs[index]?.lineId
    if (!po || !poLineId) continue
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
