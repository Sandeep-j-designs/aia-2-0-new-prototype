// Purchase orders: the list, the form and the PO page all read these.
// DEV: GET /purchase-orders returns this shape; `order` comes from
// GET /purchase-orders/:id when one is opened.

import { addDays } from "date-fns"
import type { DefaultValues } from "react-hook-form"

import {
  branches,
  items as itemMasters,
  ledgers as ledgerMasters,
  vendors,
} from "@/lib/purchase-voucher/masters"
import {
  emptyItemLine,
  emptyLedgerLine,
  isBlankItemLine,
} from "@/lib/purchase-voucher/schema"
import { itemAmount } from "@/lib/purchase-voucher/totals"
import { TODAY, type Editor, type SyncStatus } from "@/lib/purchases/bills"
import { linkedInto, type LineLink } from "./links"
import { grnId, type ReceiptNote } from "./receipt-notes"
import type { PurchaseOrderForm } from "./schema"

/**
 * What someone has done to the order. A saved order is open; there's no
 * approval step (P2P PRD: single review is enough). Where an open order
 * stands is worked out from its lines, not stored.
 */
export type OrderState =
  "draft" | "open" | "on-hold" | "short-closed" | "cancelled"
/**
 * The one chip on an order, named for what it's waiting on: Draft →
 * Awaiting goods → Awaiting bill → Done, or On hold. Short-closed and
 * cancelled orders both read as Closed in the list; the order itself says
 * which.
 */
export type OrderStatus =
  | "draft"
  | "awaiting-goods"
  | "awaiting-bill"
  | "done"
  | "on-hold"
  | "short-closed"
  | "cancelled"
export type Progress = "none" | "partial" | "full"

export type OrderEvent = { at: Date; by: Editor; text: string }

export type PurchaseOrder = {
  id: string
  state: OrderState
  poNo: string
  vendorId: string
  poDate?: Date
  expectedDate?: Date
  /** The order value, before GST. */
  amount: number
  raisedBy: Editor
  lastEditedBy: Editor
  lastEditedAt: Date
  syncStatus: SyncStatus
  syncError?: string
  /** Why it was cancelled, in the person's words. */
  cancelReason?: string
  /** Why it was closed short (Tally: the pre-close reason). */
  closeReason?: string
  /** Why it's on hold, if anyone said. */
  holdReason?: string
  /** Revision no., from day one (PRD data model); goes up on each edit. */
  rev: number
  history: OrderEvent[]
  order: DefaultValues<PurchaseOrderForm>
}

// ---------------------------------------------------------------------------
// Figures

const num = (value: unknown) => Number(value) || 0

export type OrderTotals = {
  items: number
  charges: number
  /** The order's value. No GST: an order is a commitment, not a supply, so
   * the tax is worked out on the bill (product rule, 17 Nov). */
  total: number
}

const paise = (value: number) => Math.round(value * 100) / 100

export function orderTotals(
  order: DefaultValues<PurchaseOrderForm>
): OrderTotals {
  const sum = (lines: { amount?: string }[] | undefined) =>
    paise((lines ?? []).reduce((total, line) => total + num(line?.amount), 0))
  const items = sum(order.items as { amount?: string }[])
  const charges = sum(order.ledgers as { amount?: string }[])
  return { items, charges, total: paise(items + charges) }
}

/** The order's item lines that hold something, as entered. */
export function orderLines(order: DefaultValues<PurchaseOrderForm>) {
  return ((order.items ?? []) as PurchaseOrderForm["items"]).filter(
    (line) => !isBlankItemLine(line)
  )
}

export type LineQuantities = {
  lineId: string
  ordered: number
  received: number
  billed: number
  /** Still to come: ordered less what's arrived or been billed. */
  pending: number
}

/** Per item line: what receipt notes and bills have linked to it. */
export function lineQuantities(
  po: PurchaseOrder,
  links: LineLink[]
): LineQuantities[] {
  return orderLines(po.order).map((line) => {
    const lineId = line.lineId ?? ""
    const ordered = num(line.qty)
    const received = linkedInto(links, { docId: po.id, lineId }, "grn")
    const billed = linkedInto(links, { docId: po.id, lineId }, "bill")
    return {
      lineId,
      ordered,
      received,
      billed,
      pending: Math.max(0, ordered - Math.max(received, billed)),
    }
  })
}

/**
 * How far receiving or billing has got, by value: a line counts for its
 * share of the order, so one big tanker outweighs a box of samples.
 */
export function progressOf(
  po: PurchaseOrder,
  links: LineLink[],
  kind: "received" | "billed"
): { progress: Progress; percent: number } {
  const lines = orderLines(po.order)
  const quantities = lineQuantities(po, links)
  let ordered = 0
  let done = 0
  lines.forEach((line, index) => {
    const rate = num(line.rate) || 1
    const q = quantities[index]
    ordered += q.ordered * rate
    done += Math.min(q[kind], q.ordered) * rate
  })
  const percent = ordered ? Math.round((done / ordered) * 100) : 0
  const full =
    quantities.length > 0 && quantities.every((q) => q[kind] >= q.ordered)
  return {
    progress: full ? "full" : done > 0 ? "partial" : "none",
    // A part-done order never reads 100%, nor a started one 0%.
    percent: full ? 100 : done > 0 ? Math.min(99, Math.max(1, percent)) : 0,
  }
}

export function statusOf(po: PurchaseOrder, links: LineLink[]): OrderStatus {
  if (po.state !== "open") return po.state
  const received = progressOf(po, links, "received").progress === "full"
  const billed = progressOf(po, links, "billed").progress === "full"
  // Goods first: anything still to arrive keeps it awaiting goods, billed
  // or not. Only once everything's in does the bill become the wait.
  if (!received) return "awaiting-goods"
  return billed ? "done" : "awaiting-bill"
}

/** Still waiting on goods or a bill: the order is live. */
export const isOpen = (status: OrderStatus) =>
  status === "awaiting-goods" || status === "awaiting-bill"

/** Has receiving and billing to show: open, done, or closed short. */
export const isTracked = (status: OrderStatus) =>
  isOpen(status) ||
  status === "done" ||
  status === "on-hold" ||
  status === "short-closed"

/** Open, not all here, and past the date the vendor promised. */
export function isLate(po: PurchaseOrder, links: LineLink[]) {
  return (
    isOpen(statusOf(po, links)) &&
    po.expectedDate !== undefined &&
    po.expectedDate < TODAY &&
    progressOf(po, links, "received").progress !== "full"
  )
}

/** Nothing has been received or billed, so the order can still be called off. */
export function canCancel(po: PurchaseOrder, links: LineLink[]) {
  return po.state === "open" && !links.some((link) => link.to.docId === po.id)
}

/**
 * Part received or billed and the rest isn't coming: close it short. With
 * nothing against it yet, the order is cancelled instead.
 */
export function canShortClose(po: PurchaseOrder, links: LineLink[]) {
  const status = statusOf(po, links)
  return (
    (po.state === "open" || po.state === "on-hold") &&
    status !== "done" &&
    links.some((link) => link.to.docId === po.id)
  )
}

/** What a short-close leaves unreceived per line: Tally's pre-close qty. */
export function preClosed(po: PurchaseOrder, links: LineLink[]) {
  return lineQuantities(po, links).map((q) =>
    Math.max(0, q.ordered - Math.max(q.received, q.billed))
  )
}

export type LineIssue = {
  index?: number
  field?: "itemId" | "qty"
  message: string
}

/**
 * PRD: an order can only be edited in what hasn't been received or billed.
 * A line with receipt notes or bills keeps its item, can't drop below what
 * came in or was billed, and can't be removed.
 */
export function editIssues(
  po: PurchaseOrder,
  links: LineLink[],
  next: PurchaseOrderForm
): LineIssue[] {
  const issues: LineIssue[] = []
  const before = orderLines(po.order)
  const quantities = lineQuantities(po, links)
  before.forEach((line, i) => {
    const q = quantities[i]
    const done = Math.max(q.received, q.billed)
    if (done === 0) return
    const master = itemMasters.find((m) => m.value === line.itemId)
    const index = next.items.findIndex((l) => l.lineId === line.lineId)
    if (index < 0) {
      issues.push({
        message: `${master?.label ?? "A line"} has receipt notes or bills against it, so it can't be removed.`,
      })
      return
    }
    if (next.items[index].itemId !== line.itemId)
      issues.push({
        index,
        field: "itemId",
        message: `Keep ${master?.label ?? "the item"}: goods have come in against this line`,
      })
    if (num(next.items[index].qty) < done)
      issues.push({
        index,
        field: "qty",
        message:
          `At least ${done.toLocaleString("en-IN")} ${master?.unit ?? ""}: that much was received or billed`.trim(),
      })
  })
  return issues
}

/** Whether anything has come in or been billed against the order. */
export const hasActivity = (po: PurchaseOrder, links: LineLink[]) =>
  links.some((link) => link.to.docId === po.id)

export const vendorName = (id: string) =>
  vendors.find((vendor) => vendor.value === id)?.label ?? ""

const pad = (value: number, width = 4) => String(value).padStart(width, "0")
export const poNumber = (n: number) => `PO/26-27/${pad(n)}`
export const poId = (poNo: string) => poNo.toLowerCase().replace(/\//g, "-")

// ---------------------------------------------------------------------------
// Building a complete order from a few facts, so every seeded PO opens in
// the form with figures that reconcile.

type LineSpec = { itemId: string; qty: number; rate: number; discount?: number }

export type OrderSpec = {
  vendorId: string
  branchId?: string
  poNo: string
  poDate: Date
  leadDays: number
  terms: string
  quoteRef?: string
  lines: LineSpec[]
  charges?: { ledgerId: string; amount: number; description?: string }[]
  notes?: string
}

export function buildOrder(spec: OrderSpec): DefaultValues<PurchaseOrderForm> {
  const vendor = vendors.find((v) => v.value === spec.vendorId)!
  const branch = branches.find((b) => b.value === (spec.branchId ?? "ka"))!
  const items = spec.lines.map((line, index) => {
    const master = itemMasters.find((i) => i.value === line.itemId)!
    const qty = String(line.qty)
    const rate = line.rate.toFixed(2)
    const discount = line.discount ? String(line.discount) : ""
    return {
      ...emptyItemLine,
      lineId: `${poId(spec.poNo)}-l${index + 1}`,
      itemId: master.value,
      hsn: master.hsn,
      gstRate: master.gstRate,
      costCentreId: branch.value === "ka" ? "harihar-plant" : "",
      godownId: deliverTo(master.unit, branch.value),
      qty,
      rate,
      discount,
      amount: itemAmount({ qty, rate, discount }),
    }
  })
  const ledgers = (spec.charges ?? []).map((charge) => {
    const master = ledgerMasters.find((l) => l.value === charge.ledgerId)!
    return {
      ...emptyLedgerLine,
      description: charge.description ?? "",
      ledgerId: master.value,
      hsn: master.hsn,
      gstRate: master.gstRate,
      amount: charge.amount.toFixed(2),
    }
  })
  return {
    mode: "item",
    branchId: branch.value,
    poNo: spec.poNo,
    poDate: spec.poDate,
    expectedDate: addDays(spec.poDate, spec.leadDays),
    paymentTermsId: spec.terms,
    quoteRef: spec.quoteRef ?? "",
    deliverToId: items[0]?.godownId ?? "",
    vendorId: vendor.value,
    billingAddressId: vendor.addresses[0]?.id ?? "",
    gstTreatment: vendor.gstTreatment,
    gstin: vendor.gstin,
    sourceState: vendor.stateCode,
    destinationState: branch.stateCode,
    items: items.length ? items : [emptyItemLine],
    ledgers: ledgers.length ? ledgers : [emptyLedgerLine],
    notes: spec.notes ?? "",
    terms: STANDARD_TERMS,
  }
}

function deliverTo(unit: string, branchId: string) {
  if (branchId === "mh") return "bengaluru-depot"
  return unit === "kg" ? "harihar-tank-farm" : "harihar-main"
}

export const STANDARD_TERMS =
  "Quote this PO number on every invoice and delivery challan. Goods are accepted after inspection at our godown; short or damaged goods will be returned at your cost."

// ---------------------------------------------------------------------------
// Seed data: four orders around today (20 Nov 2026), one per stage — draft,
// open, partly received, completed — kept small so the module is easy to
// walk through. PO/26-27/0041 is the order behind the sample bill
// PUR/26-27/0418.

const day = (d: number, m = 10) => new Date(2026, m, d, 10, 30)

/**
 * A receipt note or bill in the seed, written the short way: its quantity
 * per line of the order, in order. The seed turns these into receipt notes
 * and line links.
 */
type SeedDocument = {
  kind: "receipt" | "bill"
  no: string
  date: Date
  qty: number[]
}

type Seed = OrderSpec & {
  state?: OrderState
  raisedBy?: Editor
  syncStatus?: SyncStatus
  cancelReason?: string
  documents?: SeedDocument[]
}

const grn = (n: number, d: Date, qty: number[]): SeedDocument => ({
  kind: "receipt",
  no: `GRN/26-27/${pad(n)}`,
  date: d,
  qty,
})
const bill = (n: number, d: Date, qty: number[]): SeedDocument => ({
  kind: "bill",
  no: `PUR/26-27/${pad(n)}`,
  date: d,
  qty,
})

const SEEDS: Seed[] = [
  // A draft, waiting to be raised.
  {
    poNo: poNumber(46),
    state: "draft",
    vendorId: "tcpl-packaging",
    poDate: day(18),
    leadDays: 12,
    terms: "net-45",
    lines: [{ itemId: "corrugated-box", qty: 12000, rate: 24.6 }],
  },
  // Raised and synced; nothing has arrived yet. A bill waiting for review
  // already quotes it (lib/purchases/bills.ts, ORDER_BILLS).
  {
    poNo: poNumber(44),
    vendorId: "ashapura-perfoclay",
    poDate: day(17),
    leadDays: 11,
    terms: "net-45",
    quoteRef: "APL/QTN/1187",
    syncStatus: "synced",
    lines: [{ itemId: "bleaching-earth", qty: 20000, rate: 21.5 }],
  },
  // A second open order from the same vendor: caps, and more cans. The
  // review bill PUR/26-27/0421 quotes 0043 only but carries caps, so its
  // caps line needs this order (one bill, two orders).
  {
    poNo: poNumber(45),
    vendorId: "time-technoplast",
    poDate: day(16),
    leadDays: 10,
    terms: "net-30",
    syncStatus: "synced",
    lines: [
      { itemId: "hdpe-cap", qty: 15000, rate: 1.85 },
      { itemId: "hdpe-jerry-can", qty: 5000, rate: 45.2 },
    ],
  },
  // Partly received: one receipt note, not billed yet.
  {
    poNo: poNumber(43),
    raisedBy: "Harbhajan",
    vendorId: "time-technoplast",
    poDate: day(14),
    leadDays: 11,
    terms: "net-30",
    syncStatus: "synced",
    lines: [{ itemId: "hdpe-jerry-can", qty: 15000, rate: 45.2 }],
    charges: [
      {
        ledgerId: "freight-inward",
        amount: 18500,
        description: "Tarapur to Harihar",
      },
    ],
    documents: [grn(212, day(19), [6000])],
  },
  // Completed: received in full and billed on the sample bill PUR/26-27/0418.
  {
    poNo: poNumber(41),
    vendorId: "gokul-agro",
    poDate: day(6),
    leadDays: 9,
    terms: "net-30",
    quoteRef: "GARL/Q/26-27/284",
    syncStatus: "synced",
    lines: [
      { itemId: "crude-sunflower", qty: 24000, rate: 112.5 },
      { itemId: "crude-palm", qty: 18000, rate: 96.4, discount: 0.5 },
    ],
    charges: [
      {
        ledgerId: "freight-inward",
        amount: 38500,
        description: "Gandhidham to Harihar, 2 tankers",
      },
    ],
    documents: [
      grn(207, day(16), [24000, 18000]),
      bill(418, day(17), [24000, 18000]),
    ],
  },
]

export type ProcurementSeed = {
  orders: PurchaseOrder[]
  receipts: ReceiptNote[]
  links: LineLink[]
}

/**
 * The seeded orders, their receipt notes and the links between them. Bills
 * link to PO lines, and to receipt note lines first come first billed, as
 * Tally's tracking numbers would pair them.
 */
export function seedProcurement(): ProcurementSeed {
  const receipts: ReceiptNote[] = []
  const links: LineLink[] = []
  let n = 0
  const id = () => `seed-link-${n++}`

  const orders = SEEDS.map((seed): PurchaseOrder => {
    const order = buildOrder(seed)
    const state = seed.state ?? "open"
    const raisedBy = seed.raisedBy ?? "Lakksith"
    const documents = seed.documents ?? []
    const poRef = (lineId: string) => ({
      kind: "po" as const,
      docId: poId(seed.poNo),
      docNo: seed.poNo,
      lineId,
    })
    const lines = (order.items ?? []) as PurchaseOrderForm["items"]
    const synced = state !== "draft" && seed.syncStatus === "synced"
    // What each receipt line still has to be billed, for the pairing.
    const unbilled: {
      grn: ReceiptNote
      lineId: string
      poLine: string
      left: number
    }[] = []

    for (const doc of [...documents].sort(
      (a, b) => a.date.getTime() - b.date.getTime()
    )) {
      if (doc.kind === "receipt") {
        const grn: ReceiptNote = {
          id: grnId(doc.no),
          grnNo: doc.no,
          date: doc.date,
          vendorId: seed.vendorId,
          godownId: (order.deliverToId as string) ?? "",
          lines: [],
          recordedBy: "Harbhajan",
          syncStatus: synced ? "synced" : "not-synced",
          rev: 1,
          history: [
            {
              at: doc.date,
              by: "Harbhajan",
              text: `Received against ${seed.poNo}`,
            },
          ],
        }
        doc.qty.forEach((qty, index) => {
          const line = lines[index]
          if (!qty || !line?.lineId) return
          const lineId = `${grn.id}-l${grn.lines.length + 1}`
          grn.lines.push({
            lineId,
            itemId: line.itemId,
            received: qty,
            accepted: qty,
            rejected: 0,
          })
          links.push({
            id: id(),
            from: { kind: "grn", docId: grn.id, docNo: grn.grnNo, lineId },
            to: poRef(line.lineId),
            qty,
            date: doc.date,
          })
          unbilled.push({ grn, lineId, poLine: line.lineId, left: qty })
        })
        receipts.push(grn)
      } else {
        const billId = doc.no.toLowerCase().replace(/\//g, "-")
        doc.qty.forEach((qty, index) => {
          const line = lines[index]
          if (!qty || !line?.lineId) return
          const billLine = `${billId}-l${index + 1}`
          const from = {
            kind: "bill" as const,
            docId: billId,
            docNo: doc.no,
            lineId: billLine,
          }
          links.push({
            id: id(),
            from,
            to: poRef(line.lineId),
            qty,
            date: doc.date,
          })
          let rest = qty
          for (const open of unbilled) {
            if (rest <= 0) break
            if (open.poLine !== line.lineId || open.left <= 0) continue
            const take = Math.min(rest, open.left)
            open.left -= take
            rest -= take
            links.push({
              id: id(),
              from,
              to: {
                kind: "grn",
                docId: open.grn.id,
                docNo: open.grn.grnNo,
                lineId: open.lineId,
              },
              qty: take,
              date: doc.date,
            })
          }
        })
      }
    }

    const history: OrderEvent[] = [
      {
        at: seed.poDate,
        by: raisedBy,
        text: state === "draft" ? "Saved as a draft" : "Raised",
      },
      ...documents.map((doc) => ({
        at: doc.date,
        by: "Harbhajan" as Editor,
        text:
          doc.kind === "receipt"
            ? `Goods received on ${doc.no}`
            : `Billed on ${doc.no}`,
      })),
      ...(state === "cancelled"
        ? [
            {
              at: addDays(seed.poDate, 3),
              by: raisedBy,
              text: `Cancelled: ${seed.cancelReason}`,
            },
          ]
        : []),
    ].sort((a, b) => a.at.getTime() - b.at.getTime())
    return {
      id: poId(seed.poNo),
      state,
      poNo: seed.poNo,
      vendorId: seed.vendorId,
      poDate: seed.poDate,
      expectedDate: order.expectedDate as Date,
      amount: orderTotals(order).total,
      raisedBy,
      lastEditedBy: history.at(-1)!.by,
      lastEditedAt: history.at(-1)!.at,
      syncStatus:
        state === "draft" ? "not-synced" : (seed.syncStatus ?? "not-synced"),
      syncError:
        seed.syncStatus === "failed"
          ? "Tally says the stock item “Nitrogen gas cylinder” has no unit set."
          : undefined,
      cancelReason: seed.cancelReason,
      rev: 1,
      history: history.reverse(),
      order,
    }
  })

  seedCrossOrder(orders, receipts, links, id)
  return { orders, receipts, links }
}

/**
 * One delivery that spans two orders, so the chain has to fork: Time
 * Technoplast's truck on 20 Nov carried cans for both 0043 and 0045 on
 * GRN/26-27/0214 (200 cans turned back). Two approved bills split it,
 * PUR/26-27/0430 and 0431, leaving 500 cans unbilled, and PUR/26-27/0432
 * bills 0045's caps with nothing received (a 2-way match). The bills
 * themselves are in lib/purchases/bills.ts, CROSS_ORDER_BILLS.
 * The review bill PUR/26-27/0421 still fits: 6,000 cans left to bill on
 * 0043, and 11,000 caps on 0045.
 */
function seedCrossOrder(
  orders: PurchaseOrder[],
  receipts: ReceiptNote[],
  links: LineLink[],
  id: () => string
) {
  const at = (h: number, m: number) => new Date(2026, 10, 20, h, m)
  const o43 = orders.find((po) => po.poNo === poNumber(43))!
  const o45 = orders.find((po) => po.poNo === poNumber(45))!
  const poRef = (po: PurchaseOrder, line: number) => ({
    kind: "po" as const,
    docId: po.id,
    docNo: po.poNo,
    lineId: `${po.id}-l${line}`,
  })

  const grn: ReceiptNote = {
    id: grnId("GRN/26-27/0214"),
    grnNo: "GRN/26-27/0214",
    date: at(9, 40),
    vendorId: "time-technoplast",
    godownId: (o43.order.deliverToId as string) ?? "",
    challanNo: "TTL/DC/5521",
    challanDate: at(9, 40),
    vehicleNo: "MH 48 AY 3317",
    lines: [
      { lineId: "grn-26-27-0214-l1", itemId: "hdpe-jerry-can", received: 4000, accepted: 4000, rejected: 0 },
      { lineId: "grn-26-27-0214-l2", itemId: "hdpe-jerry-can", received: 3200, accepted: 3000, rejected: 200, reason: "Cracked necks" },
    ],
    recordedBy: "Harbhajan",
    syncStatus: "synced",
    rev: 1,
    history: [
      { at: at(9, 40), by: "Harbhajan", text: `Received against ${o43.poNo}, ${o45.poNo}` },
    ],
  }
  receipts.push(grn)
  const grnRef = (line: 1 | 2) => ({
    kind: "grn" as const,
    docId: grn.id,
    docNo: grn.grnNo,
    lineId: `${grn.id}-l${line}`,
  })
  links.push(
    { id: id(), from: grnRef(1), to: poRef(o43, 1), qty: 4000, date: grn.date },
    { id: id(), from: grnRef(2), to: poRef(o45, 2), qty: 3000, date: grn.date }
  )

  const bill = (no: number, line: number) => ({
    kind: "bill" as const,
    docId: `pur-26-27-${pad(no)}`,
    docNo: `PUR/26-27/${pad(no)}`,
    lineId: `pur-26-27-${pad(no)}-l${line}`,
  })
  const billed = at(11, 0)
  links.push(
    // 0430: 0043's 4,000 cans and 2,000 of 0045's, both off the receipt.
    { id: id(), from: bill(430, 1), to: poRef(o43, 1), qty: 4000, date: billed },
    { id: id(), from: bill(430, 1), to: grnRef(1), qty: 4000, date: billed },
    { id: id(), from: bill(430, 2), to: poRef(o45, 2), qty: 2000, date: billed },
    { id: id(), from: bill(430, 2), to: grnRef(2), qty: 2000, date: billed },
    // 0431: 500 more of 0045's cans.
    { id: id(), from: bill(431, 1), to: poRef(o45, 2), qty: 500, date: billed },
    { id: id(), from: bill(431, 1), to: grnRef(2), qty: 500, date: billed },
    // 0432: 0045's caps, billed before anything arrived.
    { id: id(), from: bill(432, 1), to: poRef(o45, 1), qty: 4000, date: billed }
  )

  const events = (po: PurchaseOrder, texts: [Date, string][]) => {
    po.history = [
      ...texts.map(([when, text]) => ({ at: when, by: "Harbhajan" as Editor, text })).reverse(),
      ...po.history,
    ]
    po.lastEditedBy = "Harbhajan"
    po.lastEditedAt = texts.at(-1)![0]
  }
  events(o43, [
    [grn.date, `Goods received on ${grn.grnNo}`],
    [billed, "Billed on PUR/26-27/0430"],
  ])
  events(o45, [
    [grn.date, `Goods received on ${grn.grnNo}, 200 pcs rejected`],
    [billed, "Billed on PUR/26-27/0430, PUR/26-27/0431, PUR/26-27/0432"],
  ])
  grn.history = [
    { at: billed, by: "Harbhajan", text: "Billed on PUR/26-27/0430, PUR/26-27/0431" },
    ...grn.history,
  ]
}

export function nextPoNumber(orders: PurchaseOrder[]) {
  const highest = orders.reduce((max, po) => {
    const n = Number(po.poNo.split("/").at(-1))
    return Number.isFinite(n) ? Math.max(max, n) : max
  }, 0)
  return poNumber(highest + 1)
}
