// Sales orders: the list, the form and the SO page all read these. The
// purchase order's mirror (lib/purchase-orders/orders.ts): dispatched and
// invoiced take the place of received and billed.
// DEV: GET /sales-orders returns this shape; `order` comes from
// GET /sales-orders/:id when one is opened.

import { addDays } from "date-fns"
import type { DefaultValues } from "react-hook-form"

import { branches } from "@/lib/purchase-voucher/masters"
import {
  customers,
  salesItems as itemMasters,
  salesLedgers as ledgerMasters,
} from "./masters"
import {
  emptyItemLine,
  emptyLedgerLine,
  isBlankItemLine,
} from "@/lib/purchase-voucher/schema"
import { itemAmount } from "@/lib/purchase-voucher/totals"
import { TODAY, type Editor, type SyncStatus } from "@/lib/purchases/bills"
import type { SalesOrderForm } from "./schema"

/**
 * What someone has done to the order. A saved order is open; there's no
 * approval step. Closed isn't stored: it's worked out from the lines.
 */
export type OrderState = "draft" | "open" | "cancelled"
/** The one status chip: the state, with open split into open and closed. */
export type OrderStatus = "draft" | "open" | "closed" | "cancelled"
export type Progress = "none" | "partial" | "full"

/**
 * A delivery note or sales invoice recorded against the order. `qty` is per item
 * line of the order, in the same order; 0 where the line isn't on it.
 */
export type LinkedDocument = {
  kind: "note" | "invoice"
  no: string
  date: Date
  qty: number[]
}

export type OrderEvent = { at: Date; by: Editor; text: string }

export type SalesOrder = {
  id: string
  state: OrderState
  soNo: string
  customerId: string
  soDate?: Date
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
  documents: LinkedDocument[]
  history: OrderEvent[]
  order: DefaultValues<SalesOrderForm>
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

export function orderTotals(order: DefaultValues<SalesOrderForm>): OrderTotals {
  const sum = (lines: { amount?: string }[] | undefined) =>
    paise((lines ?? []).reduce((total, line) => total + num(line?.amount), 0))
  const items = sum(order.items as { amount?: string }[])
  const charges = sum(order.ledgers as { amount?: string }[])
  return { items, charges, total: paise(items + charges) }
}

/** The order's item lines that hold something, as entered. */
export function orderLines(order: DefaultValues<SalesOrderForm>) {
  return ((order.items ?? []) as SalesOrderForm["items"]).filter(
    (line) => !isBlankItemLine(line)
  )
}

export type LineQuantities = {
  ordered: number
  dispatched: number
  invoiced: number
  /** Still to come: ordered less what's arrived or been invoiced. */
  pending: number
}

/** Per item line: what's been dispatched and invoiced against it. */
export function lineQuantities(so: SalesOrder): LineQuantities[] {
  return orderLines(so.order).map((line, index) => {
    const sum = (kind: LinkedDocument["kind"]) =>
      so.documents
        .filter((doc) => doc.kind === kind)
        .reduce((total, doc) => total + (doc.qty[index] ?? 0), 0)
    const ordered = num(line.qty)
    const dispatched = sum("note")
    const invoiced = sum("invoice")
    return {
      ordered,
      dispatched,
      invoiced,
      pending: Math.max(0, ordered - Math.max(dispatched, invoiced)),
    }
  })
}

/**
 * How far dispatch or invoicing has got, by value: a line counts for its
 * share of the order, so one big tanker outweighs a box of samples.
 */
export function progressOf(
  so: SalesOrder,
  kind: "dispatched" | "invoiced"
): { progress: Progress; percent: number } {
  const lines = orderLines(so.order)
  const quantities = lineQuantities(so)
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

export function statusOf(so: SalesOrder): OrderStatus {
  if (so.state !== "open") return so.state
  const done =
    progressOf(so, "dispatched").progress === "full" &&
    progressOf(so, "invoiced").progress === "full"
  return done ? "closed" : "open"
}

/** Open, not all dispatched, and past the date we promised the customer. */
export function isLate(so: SalesOrder) {
  return (
    statusOf(so) === "open" &&
    so.expectedDate !== undefined &&
    so.expectedDate < TODAY &&
    progressOf(so, "dispatched").progress !== "full"
  )
}

/** Nothing has been dispatched or invoiced, so the order can still be called off. */
export function canCancel(so: SalesOrder) {
  return so.state === "open" && so.documents.length === 0
}

export const customerName = (id: string) =>
  customers.find((customer) => customer.value === id)?.label ?? ""

const pad = (value: number, width = 4) => String(value).padStart(width, "0")
export const soNumber = (n: number) => `SO/26-27/${pad(n)}`
export const soId = (soNo: string) => soNo.toLowerCase().replace(/\//g, "-")

// ---------------------------------------------------------------------------
// Building a complete order from a few facts, so every seeded SO opens in
// the form with figures that reconcile.

type LineSpec = { itemId: string; qty: number; rate: number; discount?: number }

export type OrderSpec = {
  customerId: string
  branchId?: string
  soNo: string
  soDate: Date
  leadDays: number
  terms: string
  customerPoRef?: string
  lines: LineSpec[]
  charges?: { ledgerId: string; amount: number; description?: string }[]
  notes?: string
}

export function buildOrder(spec: OrderSpec): DefaultValues<SalesOrderForm> {
  const customer = customers.find((c) => c.value === spec.customerId)!
  const branch = branches.find((b) => b.value === (spec.branchId ?? "ka"))!
  const items = spec.lines.map((line) => {
    const master = itemMasters.find((i) => i.value === line.itemId)!
    const qty = String(line.qty)
    const rate = line.rate.toFixed(2)
    const discount = line.discount ? String(line.discount) : ""
    return {
      ...emptyItemLine,
      itemId: master.value,
      hsn: master.hsn,
      gstRate: master.gstRate,
      costCentreId: "bengaluru-sales",
      godownId: dispatchFrom(master.unit, branch.value),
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
    soNo: spec.soNo,
    soDate: spec.soDate,
    expectedDate: addDays(spec.soDate, spec.leadDays),
    paymentTermsId: spec.terms,
    customerPoRef: spec.customerPoRef ?? "",
    dispatchFromId: items[0]?.godownId ?? "",
    customerId: customer.value,
    billingAddressId: customer.addresses[0]?.id ?? "",
    gstTreatment: customer.gstTreatment,
    gstin: customer.gstin,
    // Sales run the other way: from our branch to the customer's state.
    sourceState: branch.stateCode,
    destinationState: customer.stateCode,
    items: items.length ? items : [emptyItemLine],
    ledgers: ledgers.length ? ledgers : [emptyLedgerLine],
    notes: spec.notes ?? "",
    terms: STANDARD_TERMS,
  }
}

function dispatchFrom(unit: string, branchId: string) {
  if (branchId === "mh") return "bengaluru-depot"
  return unit === "kg" ? "harihar-tank-farm" : "harihar-main"
}

export const STANDARD_TERMS =
  "Prices are ex-works Harihar unless freight is shown. Goods travel at the buyer's risk once loaded. Quote your PO number on every payment. Shortages must be noted on the delivery note at unloading."

// ---------------------------------------------------------------------------
// Seed data: a month of orders around today (20 Nov 2026), across every
// status. Jubilant FoodWorks always fails to sync (demo).

const day = (d: number, m = 10) => new Date(2026, m, d, 11, 0)

type Seed = OrderSpec & {
  state?: OrderState
  raisedBy?: Editor
  syncStatus?: SyncStatus
  cancelReason?: string
  documents?: LinkedDocument[]
}

const note = (n: number, d: Date, qty: number[]): LinkedDocument => ({
  kind: "note",
  no: `DN/26-27/${pad(n)}`,
  date: d,
  qty,
})
const invoice = (n: number, d: Date, qty: number[]): LinkedDocument => ({
  kind: "invoice",
  no: `INV/26-27/${pad(n)}`,
  date: d,
  qty,
})

export const SYNC_ERROR =
  "Tally says the ledger “Jubilant FoodWorks Ltd” isn't under Sundry Debtors."

const SEEDS: Seed[] = [
  {
    soNo: soNumber(128),
    state: "draft",
    customerId: "mtr-foods",
    soDate: day(19),
    leadDays: 7,
    terms: "net-30",
    lines: [{ itemId: "sunflower-15l", qty: 600, rate: 1965 }],
  },
  {
    soNo: soNumber(127),
    state: "draft",
    raisedBy: "Harbhajan",
    customerId: "reliance-retail",
    soDate: day(19),
    leadDays: 5,
    terms: "net-45",
    customerPoRef: "RRL/BLR/PO/884213",
    lines: [
      { itemId: "sunflower-1l", qty: 24000, rate: 138 },
      { itemId: "palmolein-15kg", qty: 400, rate: 1640 },
    ],
  },
  {
    soNo: soNumber(126),
    state: "draft",
    customerId: "jubilant",
    soDate: day(18),
    leadDays: 9,
    terms: "net-30",
    lines: [{ itemId: "palmolein-15kg", qty: 900, rate: 1625 }],
  },
  {
    soNo: soNumber(125),
    customerId: "britannia",
    soDate: day(18),
    leadDays: 6,
    terms: "net-30",
    customerPoRef: "BIL/BDD/4500913372",
    syncStatus: "synced",
    lines: [{ itemId: "palmolein-bulk", qty: 32000, rate: 104.5 }],
    charges: [
      {
        ledgerId: "freight-outward",
        amount: 28000,
        description: "Harihar to Bidadi, 2 tankers",
      },
    ],
  },
  {
    soNo: soNumber(124),
    customerId: "itc-foods",
    soDate: day(17),
    leadDays: 8,
    terms: "net-45",
    customerPoRef: "ITC/FD/MLR/77120",
    syncStatus: "synced",
    lines: [{ itemId: "sunflower-bulk", qty: 24000, rate: 127.8 }],
    documents: [note(318, day(19), [12000]), invoice(611, day(19), [12000])],
  },
  {
    soNo: soNumber(123),
    raisedBy: "Harbhajan",
    customerId: "dmart",
    branchId: "mh",
    soDate: day(14),
    leadDays: 5,
    terms: "net-30",
    customerPoRef: "ASL/BHW/PO/2611872",
    syncStatus: "synced",
    lines: [
      { itemId: "sunflower-1l", qty: 36000, rate: 136, discount: 1 },
      { itemId: "sunflower-15l", qty: 500, rate: 1950 },
    ],
    charges: [
      {
        ledgerId: "freight-outward",
        amount: 42000,
        description: "Bengaluru depot to Bhiwandi",
      },
    ],
    documents: [note(311, day(17), [18000, 500])],
  },
  {
    soNo: soNumber(122),
    customerId: "haldiram",
    soDate: day(10),
    leadDays: 6,
    terms: "advance",
    customerPoRef: "HFI/NGP/PUR/5531",
    syncStatus: "synced",
    lines: [{ itemId: "palmolein-15kg", qty: 1200, rate: 1610 }],
    charges: [
      {
        ledgerId: "freight-outward",
        amount: 36000,
        description: "Harihar to Nagpur",
      },
      { ledgerId: "transit-insurance", amount: 4800 },
    ],
    notes: "Advance received. Load only after the accounts team confirms.",
  },
  {
    soNo: soNumber(121),
    customerId: "britannia",
    soDate: day(6),
    leadDays: 5,
    terms: "net-30",
    customerPoRef: "BIL/BDD/4500911905",
    syncStatus: "synced",
    lines: [{ itemId: "palmolein-bulk", qty: 48000, rate: 103.9 }],
    charges: [
      {
        ledgerId: "freight-outward",
        amount: 42000,
        description: "Harihar to Bidadi, 3 tankers",
      },
    ],
    documents: [
      note(296, day(9), [16000]),
      note(301, day(11), [16000]),
      invoice(588, day(9), [16000]),
      invoice(594, day(11), [16000]),
    ],
  },
  {
    soNo: soNumber(120),
    raisedBy: "Harbhajan",
    customerId: "jubilant",
    soDate: day(4),
    leadDays: 8,
    terms: "net-30",
    syncStatus: "failed",
    lines: [{ itemId: "palmolein-15kg", qty: 700, rate: 1630 }],
    documents: [note(292, day(10), [700]), invoice(585, day(10), [700])],
  },
  {
    soNo: soNumber(119),
    customerId: "parle",
    branchId: "mh",
    soDate: day(3),
    leadDays: 7,
    terms: "net-45",
    customerPoRef: "PPPL/VP/PO/31187",
    syncStatus: "not-synced",
    lines: [{ itemId: "palmolein-bulk", qty: 40000, rate: 104.2 }],
  },
  {
    soNo: soNumber(118),
    customerId: "itc-foods",
    soDate: day(30, 9),
    leadDays: 6,
    terms: "net-45",
    customerPoRef: "ITC/FD/MLR/76844",
    syncStatus: "synced",
    lines: [
      { itemId: "sunflower-bulk", qty: 20000, rate: 126.5 },
      { itemId: "pfad", qty: 8000, rate: 71 },
    ],
    documents: [
      note(281, day(5), [20000, 8000]),
      invoice(571, day(5), [20000, 8000]),
    ],
  },
  {
    soNo: soNumber(117),
    customerId: "mtr-foods",
    soDate: day(27, 9),
    leadDays: 5,
    terms: "net-30",
    syncStatus: "synced",
    lines: [{ itemId: "sunflower-15l", qty: 800, rate: 1940 }],
    documents: [note(274, day(31, 9), [800]), invoice(563, day(31, 9), [800])],
  },
  {
    soNo: soNumber(116),
    raisedBy: "Harbhajan",
    customerId: "reliance-retail",
    soDate: day(24, 9),
    leadDays: 4,
    terms: "net-45",
    customerPoRef: "RRL/BLR/PO/879930",
    syncStatus: "synced",
    lines: [{ itemId: "sunflower-1l", qty: 30000, rate: 137 }],
    documents: [
      note(266, day(27, 9), [18000]),
      note(270, day(29, 9), [12000]),
      invoice(556, day(29, 9), [30000]),
    ],
  },
  {
    soNo: soNumber(115),
    customerId: "britannia",
    soDate: day(20, 9),
    leadDays: 5,
    terms: "net-30",
    customerPoRef: "BIL/BDD/4500908817",
    syncStatus: "synced",
    lines: [{ itemId: "palmolein-bulk", qty: 32000, rate: 102.8 }],
    documents: [
      note(258, day(24, 9), [32000]),
      invoice(549, day(24, 9), [32000]),
    ],
  },
  {
    soNo: soNumber(114),
    customerId: "haldiram",
    soDate: day(16, 9),
    leadDays: 6,
    terms: "advance",
    syncStatus: "synced",
    lines: [{ itemId: "palmolein-15kg", qty: 1000, rate: 1595 }],
    documents: [
      note(249, day(21, 9), [1000]),
      invoice(541, day(21, 9), [1000]),
    ],
  },
  {
    soNo: soNumber(113),
    state: "cancelled",
    customerId: "dmart",
    branchId: "mh",
    soDate: day(13, 9),
    leadDays: 5,
    terms: "net-30",
    customerPoRef: "ASL/BHW/PO/2598114",
    syncStatus: "synced",
    cancelReason:
      "DMart moved the Diwali order to its Gujarat DC; they'll raise a fresh PO there.",
    lines: [{ itemId: "sunflower-1l", qty: 20000, rate: 139 }],
  },
  {
    soNo: soNumber(112),
    customerId: "parle",
    branchId: "mh",
    soDate: day(9, 9),
    leadDays: 7,
    terms: "net-45",
    customerPoRef: "PPPL/VP/PO/30642",
    syncStatus: "synced",
    lines: [{ itemId: "palmolein-bulk", qty: 32000, rate: 101.6 }],
    documents: [
      note(238, day(15, 9), [32000]),
      invoice(529, day(16, 9), [32000]),
    ],
  },
]

export function seedSalesOrders(): SalesOrder[] {
  return SEEDS.map((seed) => {
    const order = buildOrder(seed)
    const state = seed.state ?? "open"
    const raisedBy = seed.raisedBy ?? "Lakksith"
    const documents = seed.documents ?? []
    const history: OrderEvent[] = [
      {
        at: seed.soDate,
        by: raisedBy,
        text:
          state === "draft"
            ? "Saved as a draft"
            : "Confirmed and sent to the customer",
      },
      ...documents.map((doc) => ({
        at: doc.date,
        by: "Harbhajan" as Editor,
        text:
          doc.kind === "note"
            ? `Dispatched on ${doc.no}`
            : `Invoiced on ${doc.no}`,
      })),
      ...(state === "cancelled"
        ? [
            {
              at: addDays(seed.soDate, 3),
              by: raisedBy,
              text: `Cancelled: ${seed.cancelReason}`,
            },
          ]
        : []),
    ]
    const lastEditedAt = history.at(-1)!.at
    return {
      id: soId(seed.soNo),
      state,
      soNo: seed.soNo,
      customerId: seed.customerId,
      soDate: seed.soDate,
      expectedDate: order.expectedDate as Date,
      amount: orderTotals(order).total,
      raisedBy,
      lastEditedBy: history.at(-1)!.by,
      lastEditedAt,
      syncStatus:
        state === "draft" ? "not-synced" : (seed.syncStatus ?? "not-synced"),
      syncError: seed.syncStatus === "failed" ? SYNC_ERROR : undefined,
      cancelReason: seed.cancelReason,
      documents,
      history: history.reverse(),
      order,
    }
  })
}

/** The next free SO number after every one in the list. */
export function nextSoNumber(orders: SalesOrder[]) {
  const highest = orders.reduce((max, so) => {
    const n = Number(so.soNo.split("/").at(-1))
    return Number.isFinite(n) ? Math.max(max, n) : max
  }, 0)
  return soNumber(highest + 1)
}
