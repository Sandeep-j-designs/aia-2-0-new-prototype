// The money and the waiting behind the Purchases Map (P2P PRD, "Linkage
// dashboard"). The map shows how documents connect; this works out what's
// still open between them: what hasn't arrived, what arrived and wasn't
// billed, what was billed and isn't paid, how much each is worth and how
// long it has waited. The totals strip, the ageing on the map's missing
// steps, the differences on bill cards and the export all read from here.
// DEV: GET /purchase-orders/pipeline returns PipelineTotals for the filters.

import { differenceInCalendarDays } from "date-fns"

import { findOption } from "@/lib/options"
import { formatINR } from "@/lib/format"
import { TODAY, type PurchaseBill } from "@/lib/purchases/bills"
import { items as itemMasters } from "@/lib/purchase-voucher/masters"
import type { PurchaseVoucher } from "@/lib/purchase-voucher/schema"
import type { LineLink } from "./links"
import {
  billLines,
  checkLines,
  pairAll,
  worstSeverity,
  type LineCheck,
  type Pair,
} from "./matching"
import { orderLines, statusOf, vendorName, type PurchaseOrder } from "./orders"
import { receiptLineBilling, type ReceiptNote } from "./receipt-notes"
import type { RegisterOrder, RegisterTab } from "./register"

const num = (value: unknown) => Number(value) || 0
/** A stored bill's form values, as the matching rules read them. */
export const voucherOf = (bill: PurchaseBill) =>
  bill.voucher as Partial<PurchaseVoucher>
export const n = (value: number) => value.toLocaleString("en-IN")

/** Days from a date to the prototype's today; negative is still ahead. */
export const daysSince = (date: Date) => differenceInCalendarDays(TODAY, date)

export const plural = (count: number, word: string, many = `${word}s`) =>
  `${count} ${count === 1 ? word : many}`

/** "₹4.3 L", "₹1.2 Cr", "₹38,500": short enough for a card. */
export function shortINR(value: number) {
  const abs = Math.abs(value)
  if (abs >= 1e7) return `₹${trim(value / 1e7)} Cr`
  if (abs >= 1e5) return `₹${trim(value / 1e5)} L`
  return formatINR(Math.round(value)).replace(/\.\d+$/, "")
}
const trim = (v: number) => (Math.round(v * 10) / 10).toString()

export const unitOf = (itemId: string | undefined) =>
  (itemId && findOption(itemMasters, itemId)?.unit) || ""

/**
 * Ageing bands, a proposal until product settles them (PRD open question #4
 * leaves tolerances open, and these sit beside them): a receipt note waits
 * amber for a bill from day one and turns red past a month, which is when
 * the books close without it.
 */
export const AGE = { late: 30 }

// ---------------------------------------------------------------------------
// What's left on one document, in the fewest words that still mean something:
// quantities when every line counts in the same unit, rupees when they don't.

type Left = { qty: number; value: number; unit: string }

function sayLeft(parts: Left[], verb: string) {
  const live = parts.filter((p) => p.qty > 0)
  if (!live.length) return ""
  const units = new Set(live.map((p) => p.unit))
  if (units.size === 1) {
    const qty = live.reduce((s, p) => s + p.qty, 0)
    return `${n(qty)} ${[...units][0]} ${verb}`.replace("  ", " ")
  }
  return `${shortINR(live.reduce((s, p) => s + p.value, 0))} ${verb}`
}

/** "2,000 nos to receive · 1,000 to bill" for an order card. */
export function orderLeft(po: PurchaseOrder, links: LineLink[]) {
  const status = statusOf(po, links)
  if (status === "draft") return `${shortINR(po.amount)} · not sent`
  if (status === "cancelled") return "Cancelled"
  if (status === "short-closed") return "Closed short"
  const parts = orderParts(po, links)
  const receive = sayLeft(
    parts.map((p) => ({ ...p.unitOf, qty: p.toReceive, value: p.toReceive * p.rate })),
    "to receive"
  )
  const bill = sayLeft(
    parts.map((p) => ({ ...p.unitOf, qty: p.toBill, value: p.toBill * p.rate })),
    "to bill"
  )
  if (!receive && !bill) return "All received and billed"
  // One line, so the next step only: goods first, as the status reads.
  // What's left to bill shows on the receipt notes beside it.
  return receive || bill
}

function orderParts(po: PurchaseOrder, links: LineLink[]) {
  return orderLines(po.order).map((line) => {
    const lineId = line.lineId ?? ""
    const ordered = num(line.qty)
    const into = links.filter((l) => l.to.docId === po.id && l.to.lineId === lineId)
    const received = into.filter((l) => l.from.kind === "grn").reduce((s, l) => s + l.qty, 0)
    const billed = into.filter((l) => l.from.kind === "bill").reduce((s, l) => s + l.qty, 0)
    return {
      lineId,
      itemId: line.itemId,
      unitOf: { unit: unitOf(line.itemId) },
      rate: num(line.rate),
      ordered,
      received,
      billed,
      toReceive: Math.max(0, ordered - received),
      // Billed past what came in isn't "to bill"; the red branch says it.
      toBill: Math.max(0, received - billed),
    }
  })
}

/** The PO line a receipt-note line came in against, for its rate. */
function receiptRate(
  grn: ReceiptNote,
  lineId: string,
  links: LineLink[],
  orders: PurchaseOrder[]
) {
  const to = links.find(
    (l) => l.from.docId === grn.id && l.from.lineId === lineId && l.to.kind === "po"
  )?.to
  const po = to && orders.find((o) => o.id === to.docId)
  const line = po && orderLines(po.order).find((l) => l.lineId === to!.lineId)
  return num(line?.rate)
}

/** Accepted and not yet billed on a receipt note, per line, with value. */
export function receiptUnbilled(
  grn: ReceiptNote,
  links: LineLink[],
  orders: PurchaseOrder[]
) {
  const billing = receiptLineBilling(grn, links)
  return grn.lines.map((line, i) => {
    const qty = Math.max(0, billing[i].accepted - billing[i].billed)
    return {
      qty,
      unit: unitOf(line.itemId),
      value: qty * receiptRate(grn, line.lineId, links, orders),
      rejected: line.rejected,
    }
  })
}

/** "1,800 nos to bill · 200 rejected" for a receipt-note card. */
export function receiptLeft(
  grn: ReceiptNote,
  links: LineLink[],
  orders: PurchaseOrder[]
) {
  const parts = receiptUnbilled(grn, links, orders)
  const rejected = grn.lines.reduce((s, l) => s + l.rejected, 0)
  const left = sayLeft(parts, "to bill") || "All billed"
  return rejected ? `${left} · ${n(rejected)} rejected` : left
}

// ---------------------------------------------------------------------------
// Bills: the PRD's variance flags, worked out the same way the bill screen
// does (matching.ts), so the card and the review screen never disagree.

export type BillNote = {
  text: string
  tone: "red" | "amber" | "quiet"
  /** Every flag in full, for the card's tooltip. */
  detail: string[]
}

/** Each bill line's PO line: as the person set it, else as the links say. */
function billPairs(bill: PurchaseBill, links: LineLink[]): Record<number, Pair> {
  const own = links.filter((l) => l.from.docId === bill.id && l.to.kind === "po")
  const pairs: Record<number, Pair> = {}
  for (const { line, index } of billLines(voucherOf(bill))) {
    if (line.orderId && line.orderLineId) {
      pairs[index] = { orderId: line.orderId, lineId: line.orderLineId }
      continue
    }
    const lineId = line.lineId ?? `${bill.id}-l${index + 1}`
    const link = own.find((l) => l.from.lineId === lineId)
    if (link) pairs[index] = { orderId: link.to.docId, lineId: link.to.lineId }
  }
  return pairs
}

export function billChecks(
  bill: PurchaseBill,
  links: LineLink[],
  orders: PurchaseOrder[],
  quoted: PurchaseOrder[] = []
): LineCheck[] {
  if (bill.status === "review") {
    if (!quoted.length) return []
    const voucher = voucherOf(bill)
    return checkLines(quoted, links, voucher, pairAll(quoted, links, voucher))
  }
  const ids = new Set(
    links.filter((l) => l.from.docId === bill.id && l.to.kind === "po").map((l) => l.to.docId)
  )
  const pos = orders.filter((po) => ids.has(po.id))
  if (!pos.length) return []
  const pairs = billPairs(bill, links)
  // A bill line the links don't place stays out, rather than reading as
  // "not on the order" for a bill someone already approved.
  const voucher = {
    ...voucherOf(bill),
    items: (voucherOf(bill).items ?? []).map((line, i) =>
      pairs[i] ? line : { ...line, orderId: "" }
    ),
  }
  return checkLines(pos, links, voucher, pairs, bill.id)
}

const FLAG_WORD: Record<string, string> = {
  rate: "Rate",
  qty: "Qty",
  tax: "GST",
  item: "Item",
}

/** The bill card's third line: its worst differences, else how it matched. */
export function billNote(
  bill: PurchaseBill,
  checks: LineCheck[],
  linked: { grn: boolean; po: boolean }
): BillNote {
  const flags = checks.flatMap((c) => c.flags)
  const worst = worstSeverity(checks)
  if (worst) {
    const kinds = [...new Set(flags.map((f) => f.kind))]
    const rate = checks
      .flatMap((c) =>
        c.flags.some((f) => f.kind === "rate") && c.poRate
          ? [((c.billRate - c.poRate) / c.poRate) * 100]
          : []
      )
      .sort((a, b) => Math.abs(b) - Math.abs(a))[0]
    const words = kinds.map((k) =>
      k === "rate" && rate !== undefined
        ? `Rate ${rate > 0 ? "+" : "−"}${Math.abs(rate).toFixed(1)}%`
        : FLAG_WORD[k]
    )
    return {
      text: words.join(" · "),
      tone: worst,
      detail: flags.map((f) => f.text),
    }
  }
  if (!linked.po)
    return bill.status === "review"
      ? { text: "No order chosen yet", tone: "amber", detail: [] }
      : { text: "Unordered", tone: "quiet", detail: [] }
  return {
    text: linked.grn ? "Matches PO and receipt" : "Matches PO",
    tone: "quiet",
    detail: [],
  }
}

/** Payment, from Tally's payment vouchers against the bill no. (PRD #5). */
export function payment(bill: PurchaseBill) {
  if (bill.paymentStatus === "paid")
    return { text: "Paid", tone: "done" as const, overdue: 0 }
  const due = bill.dueDate ? -daysSince(bill.dueDate) : undefined
  const part = bill.paymentStatus === "partial"
  if (due !== undefined && due < 0)
    return {
      text: `${part ? "Part paid · " : ""}${-due}d overdue`,
      tone: "wait" as const,
      overdue: -due,
    }
  if (part) return { text: "Part paid", tone: "quiet" as const, overdue: 0 }
  if (due === undefined)
    return { text: "Unpaid", tone: "quiet" as const, overdue: 0 }
  return {
    text: due === 0 ? "Due today" : `Due in ${plural(due, "day")}`,
    tone: "quiet" as const,
    overdue: 0,
  }
}

// ---------------------------------------------------------------------------
// The four totals over the map, and what each lights when it's picked.

export type MapHighlight =
  | RegisterTab
  | "open"
  | "billed-unpaid"

export const MAP_HIGHLIGHTS: { value: MapHighlight; label: string }[] = [
  { value: "all", label: "Nothing highlighted" },
  { value: "open", label: "Open orders" },
  { value: "awaiting-goods", label: "Pending receipt" },
  { value: "awaiting-bill", label: "Received, not billed" },
  { value: "billed-unpaid", label: "Billed, unpaid" },
  { value: "billed-not-received", label: "Billed, not received" },
  { value: "over-billed", label: "Billed over received" },
]

export type Total = {
  key: Extract<MapHighlight, "open" | "awaiting-goods" | "awaiting-bill" | "billed-unpaid">
  label: string
  count: number
  noun: string
  value: number
  /** "oldest 9 days", "2 late": what makes it urgent, if anything. */
  age?: { text: string; tone: "wait" | "over" }
}

const ENDED = new Set(["done", "short-closed", "cancelled", "draft"])

/** Approved bills against these orders, each once. */
function orderBills(
  register: RegisterOrder[],
  links: LineLink[],
  bills: PurchaseBill[]
) {
  const ids = new Set(register.map((g) => g.po.id))
  const billIds = new Set(
    links.filter((l) => l.from.kind === "bill" && ids.has(l.to.docId)).map((l) => l.from.docId)
  )
  // Bills that billed a receipt note of these orders count too.
  const grnIds = receiptIds(register, links)
  links
    .filter((l) => l.from.kind === "bill" && grnIds.has(l.to.docId))
    .forEach((l) => billIds.add(l.from.docId))
  return bills.filter((b) => billIds.has(b.id) && b.status === "approved")
}

function receiptIds(register: RegisterOrder[], links: LineLink[]) {
  const ids = new Set(register.map((g) => g.po.id))
  return new Set(
    links.filter((l) => l.from.kind === "grn" && ids.has(l.to.docId)).map((l) => l.from.docId)
  )
}

export function pipelineTotals({
  register,
  receipts,
  links,
  bills,
}: {
  register: RegisterOrder[]
  receipts: ReceiptNote[]
  links: LineLink[]
  bills: PurchaseBill[]
}): Total[] {
  const orders = register.map((g) => g.po)
  const open = orders.filter((po) => !ENDED.has(statusOf(po, links)))

  // Pending receipt: open orders with goods still to come.
  const pending = open.filter((po) => po.state === "open")
  let pendingValue = 0
  let late = 0
  const waiting = pending.filter((po) => {
    const parts = orderParts(po, links)
    const left = parts.reduce((s, p) => s + p.toReceive * p.rate, 0)
    pendingValue += left
    if (left > 0 && po.expectedDate && daysSince(po.expectedDate) > 0) late += 1
    return left > 0
  })

  // Received, not billed: receipt notes with accepted goods no bill covers.
  const grnIds = receiptIds(register, links)
  let unbilledValue = 0
  let oldest = 0
  const unbilled = receipts.filter((grn) => {
    if (!grnIds.has(grn.id)) return false
    const parts = receiptUnbilled(grn, links, orders)
    const value = parts.reduce((s, p) => s + p.value, 0)
    const qty = parts.reduce((s, p) => s + p.qty, 0)
    unbilledValue += value
    if (qty > 0) oldest = Math.max(oldest, daysSince(grn.date))
    return qty > 0
  })

  // Billed, unpaid: approved bills behind these orders, not yet paid.
  const unpaid = orderBills(register, links, bills).filter(
    (b) => b.paymentStatus !== "paid"
  )
  const overdue = unpaid.filter((b) => payment(b).overdue > 0).length

  return [
    {
      key: "open",
      label: "Open orders",
      count: open.length,
      noun: "order",
      value: open.reduce((s, po) => s + po.amount, 0),
    },
    {
      key: "awaiting-goods",
      label: "Pending receipt",
      count: waiting.length,
      noun: "order",
      value: pendingValue,
      age: late ? { text: `${late} late`, tone: "wait" } : undefined,
    },
    {
      key: "awaiting-bill",
      label: "Received, not billed",
      count: unbilled.length,
      noun: "receipt note",
      value: unbilledValue,
      age: unbilled.length
        ? {
            text: `oldest ${plural(oldest, "day")}`,
            tone: oldest >= AGE.late ? "over" : "wait",
          }
        : undefined,
    },
    {
      key: "billed-unpaid",
      label: "Billed, unpaid",
      count: unpaid.length,
      noun: "bill",
      value: unpaid.reduce((s, b) => s + b.amount, 0),
      age: overdue ? { text: `${overdue} overdue`, tone: "wait" } : undefined,
    },
  ]
}

/** The documents a highlight keeps at full strength. */
export function highlightIds(
  pick: MapHighlight,
  register: RegisterOrder[],
  links: LineLink[],
  bills: PurchaseBill[]
): Set<string> | null {
  if (pick === "all") return null
  if (pick === "open")
    return new Set(
      register
        .filter((g) => !ENDED.has(statusOf(g.po, links)))
        .map((g) => g.po.id)
    )
  if (pick === "billed-unpaid") {
    const unpaid = orderBills(register, links, bills).filter(
      (b) => b.paymentStatus !== "paid"
    )
    const ids = new Set<string>()
    for (const bill of unpaid) {
      ids.add(bill.id)
      ids.add(`pay:${bill.id}`)
      links
        .filter((l) => l.from.docId === bill.id)
        .forEach((l) => ids.add(l.to.docId))
    }
    // The orders behind a billed receipt note light up with it.
    links
      .filter((l) => l.from.kind === "grn" && ids.has(l.from.docId))
      .forEach((l) => ids.add(l.to.docId))
    return ids
  }
  return new Set(
    register.flatMap((group) =>
      group.lines
        .filter((line) => line.tabs.includes(pick))
        .flatMap((line) => [
          group.po.id,
          // Each gap lights the documents it's about: goods in but not
          // billed lights the receipt notes and their missing bill; billed
          // with nothing in lights the bills.
          ...(pick === "billed-not-received"
            ? []
            : line.receipts.flatMap((step) => [step.docId, `gap:grn:${step.docId}`])),
          ...(pick === "awaiting-bill" || pick === "awaiting-goods"
            ? []
            : line.bills.map((step) => step.docId)),
          ...(pick === "awaiting-goods" ? [`gap:po:${group.po.id}`] : []),
        ])
    )
  )
}

// ---------------------------------------------------------------------------
// Export: one row per PO line, the chain written out the way an accountant
// would lay it in a sheet. CSV, which Excel opens as it is.

export function exportRows(
  register: RegisterOrder[],
  links: LineLink[],
  receipts: ReceiptNote[],
  bills: PurchaseBill[]
) {
  const head = [
    "Vendor",
    "PO no.",
    "PO date",
    "Status",
    "Item",
    "Unit",
    "Rate",
    "Ordered",
    "Received",
    "Rejected",
    "Billed",
    "To receive",
    "To bill",
    "Value to receive",
    "Value to bill",
    "Receipt notes",
    "Bills",
    "Payment",
    "Oldest unbilled receipt (days)",
  ]
  const rows = register.flatMap(({ po, lines }) => {
    const poLines = orderLines(po.order)
    return lines.map((line) => {
      const rate = num(poLines.find((l) => l.lineId === line.lineId)?.rate)
      const toReceive = Math.max(0, line.ordered - line.received)
      const toBill = Math.max(0, line.received - line.billed)
      const lineBills = line.bills
        .map((s) => bills.find((b) => b.id === s.docId))
        .filter((b): b is PurchaseBill => Boolean(b))
      const unbilledAges = line.receipts
        .filter(() => toBill > 0)
        .map((s) => receipts.find((r) => r.id === s.docId))
        .filter((r): r is ReceiptNote => Boolean(r))
        .map((r) => daysSince(r.date))
      return [
        vendorName(po.vendorId),
        po.poNo,
        po.poDate ? po.poDate.toLocaleDateString("en-GB") : "",
        statusOf(po, links),
        findOption(itemMasters, line.itemId)?.label ?? "",
        unitOf(line.itemId),
        rate,
        line.ordered,
        line.received,
        line.receipts.reduce((s, r) => s + (r.rejected ?? 0), 0),
        line.billed,
        toReceive,
        toBill,
        Math.round(toReceive * rate),
        Math.round(toBill * rate),
        line.receipts.map((s) => `${s.docNo} (${n(s.qty)})`).join("; "),
        line.bills.map((s) => `${s.docNo} (${n(s.qty)})`).join("; "),
        lineBills.map((b) => `${b.voucherNo}: ${payment(b).text}`).join("; "),
        unbilledAges.length ? Math.max(...unbilledAges) : "",
      ]
    })
  })
  return [head, ...rows]
}

export function toCsv(rows: (string | number)[][]) {
  return rows
    .map((row) =>
      row
        .map((cell) => {
          const text = String(cell)
          return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
        })
        .join(",")
    )
    .join("\n")
}
