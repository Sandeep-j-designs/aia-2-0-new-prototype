// Purchase bills: the Purchases list and the review screen both read these.
// DEV: GET /purchases/bills returns this shape; `voucher` comes from
// GET /purchase-vouchers/:id when a bill is opened.

import { addDays, addMinutes } from "date-fns"
import type { DefaultValues } from "react-hook-form"

import type { DocumentPaper } from "@/lib/voucher-desk/paper"

import {
  branches,
  items as itemMasters,
  ledgers as ledgerMasters,
  rcmLedgers,
  vendors,
} from "@/lib/purchase-voucher/masters"
import { sampleVoucher } from "@/lib/purchase-voucher/sample-voucher"
import {
  emptyItemLine,
  emptyLedgerLine,
  type PurchaseVoucher,
} from "@/lib/purchase-voucher/schema"
import {
  computeTotals,
  itemAmount,
  roundOffFor,
} from "@/lib/purchase-voucher/totals"

/**
 * extracting: the file is being read. review: read, waiting for someone to
 * check and approve it. failed: couldn't be read; fill it by hand.
 * approved: posted as a purchase voucher. deleted: gone from every list.
 */
export type BillStatus =
  "extracting" | "review" | "failed" | "approved" | "deleted"
export type SyncStatus = "not-synced" | "syncing" | "synced" | "failed"
export type BillSource = "upload" | "email" | "whatsapp" | "manual"
export type PaymentStatus = "unpaid" | "partial" | "paid"
export type Editor = "Lakksith" | "Harbhajan"

export type BillFile = {
  name: string
  pages: number
  sizeKb: number
  /** The file itself, when someone uploaded a real one: it is read for real. */
  blob?: File
  /** Object URL of `blob`, for the document viewer. */
  url?: string
}

export type PurchaseBill = {
  id: string
  status: BillStatus
  source: BillSource
  voucherNo: string
  invoiceNo: string
  vendorId: string
  voucherDate?: Date
  billDate?: Date
  dueDate?: Date
  /** Grand total, payable to the vendor. */
  amount: number
  paymentStatus: PaymentStatus
  attachments: number
  lastEditedBy: Editor
  lastEditedAt: Date
  syncStatus: SyncStatus
  /** Why the last sync failed, in the accountant's words. */
  syncError?: string
  file?: BillFile
  receivedAt: Date
  /** Voucher no. of an approved bill with the same vendor and invoice no. */
  duplicateOf?: string
  voucher: DefaultValues<PurchaseVoucher>
  /** Why a real upload couldn't be read, in the accountant's words. */
  readError?: string
  /** Voucher Desk: an order document posted as a bill keeps its paper. */
  paper?: DocumentPaper
}

/** Whoever is signed in to the prototype. */
export const CURRENT_USER: Editor = "Lakksith"
export const TODAY = new Date(2026, 10, 20, 11, 30)

export const vendorName = (id: string) =>
  vendors.find((vendor) => vendor.value === id)?.label ?? ""

// ---------------------------------------------------------------------------
// Building a complete voucher from a few facts, so every seeded bill opens in
// the form with figures that reconcile.

type LineSpec =
  | {
      itemId: string
      qty: number
      rate: number
      discount?: number
      /** When the bill charges a different GST rate from the item master. */
      gstRate?: string
    }
  | { ledgerId: string; amount: number; description?: string }

type VoucherSpec = {
  vendorId: string
  branchId?: string
  voucherNo: string
  invoiceNo: string
  voucherDate: Date
  billDate: Date
  creditDays: number
  lines: LineSpec[]
  narration?: string
  /** The PO no. printed on the bill. */
  poNo?: string
}

const GST_LEDGER: Record<string, string> = {
  igst: "input-igst",
  cgst: "input-cgst",
  sgst: "input-sgst",
}

export function buildVoucher(
  spec: VoucherSpec
): DefaultValues<PurchaseVoucher> {
  const vendor = vendors.find((v) => v.value === spec.vendorId)!
  const branch = branches.find((b) => b.value === (spec.branchId ?? "ka"))!
  const registered = vendor.gstTreatment !== "unregistered"
  const itemLines = spec.lines.flatMap((line) => {
    if (!("itemId" in line)) return []
    const master = itemMasters.find((i) => i.value === line.itemId)!
    const qty = String(line.qty)
    const rate = line.rate.toFixed(2)
    const discount = line.discount ? String(line.discount) : ""
    return [
      {
        ...emptyItemLine,
        itemId: master.value,
        hsn: master.hsn,
        gstRate: registered ? (line.gstRate ?? master.gstRate) : "0",
        costCentreId: "harihar-plant",
        godownId: master.unit === "kg" ? "harihar-tank-farm" : "harihar-main",
        qty,
        rate,
        discount,
        amount: itemAmount({ qty, rate, discount }),
      },
    ]
  })
  const ledgerLines = spec.lines.flatMap((line) => {
    if (!("ledgerId" in line)) return []
    const master = ledgerMasters.find((l) => l.value === line.ledgerId)!
    return [
      {
        ...emptyLedgerLine,
        description: line.description ?? "",
        ledgerId: master.value,
        hsn: master.hsn,
        gstRate: registered ? master.gstRate : "0",
        costCentreId: "harihar-plant",
        amount: line.amount.toFixed(2),
      },
    ]
  })
  return assembleVoucher({
    vendor,
    branch,
    itemLines,
    ledgerLines,
    voucherNo: spec.voucherNo,
    invoiceNo: spec.invoiceNo,
    voucherDate: spec.voucherDate,
    billDate: spec.billDate,
    dueDate: addDays(spec.billDate, spec.creditDays),
    poNo: spec.poNo,
    narration: spec.narration,
  })
}

type ItemLineValues = typeof emptyItemLine
type LedgerLineValues = typeof emptyLedgerLine

/**
 * A voucher from lines already resolved to masters: GST breakup, TDS and
 * round off worked out so the figures reconcile. Seeds and bills read from
 * an uploaded file both end here.
 */
export function assembleVoucher({
  vendor,
  branch,
  itemLines,
  ledgerLines,
  voucherNo,
  invoiceNo,
  voucherDate,
  billDate,
  dueDate,
  poNo,
  narration,
}: {
  vendor: (typeof vendors)[number]
  branch: (typeof branches)[number]
  itemLines: ItemLineValues[]
  ledgerLines: LedgerLineValues[]
  voucherNo: string
  invoiceNo: string
  voucherDate: Date
  billDate?: Date
  dueDate?: Date
  poNo?: string
  narration?: string
}): DefaultValues<PurchaseVoucher> {
  const mode = itemLines.length ? "item" : "accounting"
  const draft = {
    mode,
    sourceState: vendor.stateCode,
    destinationState: branch.stateCode,
    gstin: vendor.gstin,
    items: itemLines,
    ledgers: ledgerLines,
    rcm: false,
    gstLines: [],
    withholdings: vendor.tdsSection
      ? [
          {
            kind: "tds" as const,
            sectionId: vendor.tdsSection,
            label: "",
            amount: "",
            edited: false,
          },
        ]
      : [],
    adjustments: [],
  } satisfies Parameters<typeof computeTotals>[0]

  const first = computeTotals(draft)
  const gstLines = first.expectedGst.map((line) => ({
    key: line.key,
    ledgerId: GST_LEDGER[line.tax],
    rate: line.rate,
    amount: line.amount,
    edited: false,
    itcEligible: true,
    itcLedgerId: "itc-to-cost",
    rcmLedgerId: rcmLedgers.find((l) => l.tax === line.tax)!.value,
  }))
  const withholdings = draft.withholdings.map((line, index) => ({
    ...line,
    amount: Math.abs(first.withholdings[index]?.calculated ?? 0).toFixed(2),
  }))
  const second = computeTotals({ ...draft, gstLines, withholdings })
  const roundOff = roundOffFor(second.beforeAdjustments)

  return {
    mode,
    branchId: branch.value,
    voucherTypeId: "purchase",
    voucherNo,
    voucherDate,
    billDate,
    dueDate,
    invoiceNo,
    poNo: poNo ?? "",
    costCentreByClass: false,
    costCentreId: "harihar-plant",
    vendorId: vendor.value,
    vendorCostCentreId: "",
    billingAddressId: vendor.addresses[0]?.id ?? "",
    gstTreatment: vendor.gstTreatment,
    gstin: vendor.gstin,
    sourceState: vendor.stateCode,
    destinationState: branch.stateCode,
    purchaseLedgerId: mode === "item" ? purchaseLedgerFor(itemLines) : "",
    items: mode === "item" ? itemLines : [emptyItemLine],
    ledgers: ledgerLines.length ? ledgerLines : [emptyLedgerLine],
    narration: narration ?? "",
    rcm: false,
    gstLines,
    withholdings,
    adjustments: roundOff
      ? [{ ledgerId: "round-off", amount: roundOff, edited: false }]
      : [],
    additional: {},
  }
}

function purchaseLedgerFor(lines: { itemId: string }[]) {
  const id = lines[0]?.itemId
  if (id === "hdpe-jerry-can" || id === "corrugated-box")
    return "packing-materials"
  if (id === "nitrogen-cylinder") return "consumables"
  return "raw-materials"
}

/** The grand total of a voucher, as the form shows it. */
export function voucherTotal(voucher: DefaultValues<PurchaseVoucher>) {
  return computeTotals(voucher as PurchaseVoucher).grandTotal
}

// ---------------------------------------------------------------------------
// Seed data: what each vendor typically bills, and a deterministic spread of
// bills across Aug–Nov 2026.

type Profile = {
  prefix: string
  creditDays: number
  lines: (n: () => number) => LineSpec[]
}

const between = (n: () => number, min: number, max: number, step = 1) =>
  Math.round((min + n() * (max - min)) / step) * step

const PROFILES: Record<string, Profile> = {
  "gokul-agro": {
    prefix: "GARL/26-27/",
    creditDays: 30,
    lines: (n) => [
      {
        itemId: n() > 0.5 ? "crude-sunflower" : "crude-palm",
        qty: between(n, 8000, 24000, 500),
        rate: between(n, 9400, 11500) / 100,
      },
    ],
  },
  "ashapura-perfoclay": {
    prefix: "APL/INV/",
    creditDays: 45,
    lines: (n) => [
      {
        itemId: "bleaching-earth",
        qty: between(n, 2000, 10000, 250),
        rate: between(n, 1800, 2400) / 100,
      },
    ],
  },
  "time-technoplast": {
    prefix: "TTL/",
    creditDays: 30,
    lines: (n) => [
      {
        itemId: "hdpe-jerry-can",
        qty: between(n, 2000, 8000, 100),
        rate: between(n, 4200, 4800) / 100,
      },
    ],
  },
  "tcpl-packaging": {
    prefix: "TCPL/SI/",
    creditDays: 45,
    lines: (n) => [
      {
        itemId: "corrugated-box",
        qty: between(n, 3000, 9000, 100),
        rate: between(n, 2200, 2800) / 100,
      },
    ],
  },
  "linde-india": {
    prefix: "LIN/",
    creditDays: 15,
    lines: (n) => [
      {
        itemId: "nitrogen-cylinder",
        qty: between(n, 20, 80),
        rate: between(n, 650, 900),
      },
    ],
  },
  "vrl-logistics": {
    prefix: "VRL/HBL/",
    creditDays: 15,
    lines: (n) => [
      {
        ledgerId: "freight-inward",
        amount: between(n, 15000, 60000, 50),
        description: "Gandhidham to Harihar",
      },
    ],
  },
  "blue-dart": {
    prefix: "BDE/",
    creditDays: 7,
    lines: (n) => [
      {
        ledgerId: "freight-inward",
        amount: between(n, 2000, 9000, 10),
        description: "Courier, samples to Bengaluru",
      },
    ],
  },
  kirloskar: {
    prefix: "KBL/SRV/",
    creditDays: 30,
    lines: (n) => [
      {
        ledgerId: "repairs",
        amount: between(n, 18000, 120000, 100),
        description: "Pump overhaul, refinery line 2",
      },
    ],
  },
  "ravi-transport": {
    prefix: "RT-",
    creditDays: 7,
    lines: (n) => [
      {
        ledgerId: "loading-unloading",
        amount: between(n, 3000, 12000, 50),
        description: "Unloading at Harihar",
      },
    ],
  },
}

const VENDOR_CYCLE = [
  "gokul-agro",
  "vrl-logistics",
  "ashapura-perfoclay",
  "time-technoplast",
  "tcpl-packaging",
  "linde-india",
  "gokul-agro",
  "blue-dart",
  "kirloskar",
  "ravi-transport",
  "ashapura-perfoclay",
  "tcpl-packaging",
]

/**
 * Bills waiting for review that were ordered, one per matching case (P2P
 * PRD): an exact PO no. with the rate a little over (amber) and a caps
 * line that's on another of the vendor's orders (0045), a different
 * GST rate (red), more billed than ordered with no receipt note (red), and
 * two with no PO no. that get suggestions. The rest are unordered.
 * Figures follow the seeded orders in lib/purchase-orders/orders.ts.
 */
const ORDER_BILLS: Record<string, { lines?: LineSpec[]; poNo?: string }> = {
  "time-technoplast": {
    poNo: "PO/26-27/0043",
    lines: [
      { itemId: "hdpe-jerry-can", qty: 6000, rate: 45.9 },
      { itemId: "hdpe-cap", qty: 6000, rate: 1.85 },
    ],
  },
  "ashapura-perfoclay": {
    poNo: "po/26-27/0044",
    lines: [{ itemId: "bleaching-earth", qty: 22000, rate: 21.5 }],
  },
  "gokul-agro": {
    lines: [{ itemId: "crude-palm", qty: 15000, rate: 97.2 }],
  },
  "linde-india": {
    lines: [{ itemId: "nitrogen-cylinder", qty: 15, rate: 760 }],
  },
}

/**
 * Approved bills against one delivery that covered two orders (receipt
 * note GRN/26-27/0214): two bills split it, and a third bills caps that
 * haven't arrived. orderLineId is the PO line each bill line fulfils.
 */
const CROSS_ORDER_BILLS: {
  no: number
  invoiceNo: string
  poNo: string
  lines: { itemId: string; qty: number; rate: number; orderLineId: string }[]
}[] = [
  {
    no: 430,
    invoiceNo: "TTL/8812",
    poNo: "PO/26-27/0043, 0045",
    lines: [
      { itemId: "hdpe-jerry-can", qty: 4000, rate: 45.2, orderLineId: "po-26-27-0043-l1" },
      { itemId: "hdpe-jerry-can", qty: 2000, rate: 45.2, orderLineId: "po-26-27-0045-l2" },
    ],
  },
  {
    no: 431,
    invoiceNo: "TTL/8819",
    poNo: "PO/26-27/0045",
    lines: [
      { itemId: "hdpe-jerry-can", qty: 500, rate: 45.2, orderLineId: "po-26-27-0045-l2" },
    ],
  },
  {
    no: 432,
    invoiceNo: "TTL/8820",
    poNo: "PO/26-27/0045",
    lines: [
      { itemId: "hdpe-cap", qty: 4000, rate: 1.85, orderLineId: "po-26-27-0045-l1" },
    ],
  },
]

// A small fixed PRNG, so the list is the same on every load.
function random(seed: number) {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296
    return state / 4294967296
  }
}

const pad = (value: number, width = 4) => String(value).padStart(width, "0")

function seedBill(
  index: number,
  status: BillStatus,
  voucherNumber: number,
  billDate: Date,
  extra: Partial<PurchaseBill> = {},
  /** What's on the bill, when the vendor's usual lines won't do. */
  bill: { lines?: LineSpec[]; poNo?: string } = {}
): PurchaseBill {
  const n = random(index * 7919 + 17)
  const vendorId = extra.vendorId ?? VENDOR_CYCLE[index % VENDOR_CYCLE.length]
  const profile = PROFILES[vendorId]
  const voucherNo = `PUR/26-27/${pad(voucherNumber)}`
  const invoiceNo =
    extra.invoiceNo ?? `${profile.prefix}${between(n, 1000, 9999)}`
  const voucherDate = addDays(billDate, between(n, 0, 3))
  const voucher = buildVoucher({
    vendorId,
    voucherNo,
    invoiceNo,
    voucherDate,
    billDate,
    creditDays: profile.creditDays,
    lines: bill.lines ?? profile.lines(n),
    poNo: bill.poNo,
  })
  const editedAt = addDays(voucherDate, between(n, 0, 2))
  const source: BillSource =
    extra.source ?? (["email", "upload", "whatsapp"] as const)[index % 3]
  const fileName = `${invoiceNo.replace(/[^A-Za-z0-9]+/g, "_")}.pdf`
  return {
    id: voucherNo.toLowerCase().replace(/\//g, "-"),
    status,
    source,
    voucherNo,
    invoiceNo,
    vendorId,
    voucherDate,
    billDate,
    dueDate: addDays(billDate, profile.creditDays),
    amount: voucherTotal(voucher),
    paymentStatus: "unpaid",
    attachments: 1,
    lastEditedBy: index % 3 === 1 ? "Harbhajan" : "Lakksith",
    lastEditedAt: editedAt > TODAY ? TODAY : editedAt,
    syncStatus: "not-synced",
    file: { name: fileName, pages: 1, sizeKb: between(n, 90, 640) },
    // Bills arrive in office hours.
    receivedAt: addMinutes(billDate, between(n, 9 * 60, 18 * 60, 5)),
    voucher,
    ...extra,
  }
}

function seedBills(): PurchaseBill[] {
  const bills: PurchaseBill[] = []

  // The bill in the voucher form, first on the list.
  bills.push({
    id: "pur-26-27-0418",
    status: "approved",
    source: "email",
    voucherNo: "PUR/26-27/0418",
    invoiceNo: "GARL/26-27/07215",
    vendorId: "gokul-agro",
    voucherDate: new Date(2026, 10, 20),
    billDate: new Date(2026, 10, 17),
    dueDate: new Date(2026, 11, 17),
    amount: voucherTotal(sampleVoucher),
    paymentStatus: "unpaid",
    attachments: 1,
    lastEditedBy: "Lakksith",
    lastEditedAt: new Date(2026, 10, 20, 10, 12),
    syncStatus: "not-synced",
    file: { name: "GARL_26-27_07215.pdf", pages: 2, sizeKb: 412 },
    receivedAt: new Date(2026, 10, 18, 9, 40),
    voucher: sampleVoucher,
  })

  // 44 approved bills, newest first, 0417 down to 0374.
  for (let i = 0; i < 44; i++) {
    const billDate = addDays(new Date(2026, 10, 17), -Math.round(i * 2.1) - 1)
    const age = i
    const syncStatus: SyncStatus =
      age < 4
        ? "not-synced"
        : age === 6 || age === 19
          ? "failed"
          : age === 5
            ? "not-synced"
            : "synced"
    const paymentStatus: PaymentStatus =
      age < 10 ? "unpaid" : age % 5 === 0 ? "partial" : "paid"
    bills.push(
      seedBill(i, "approved", 417 - i, billDate, {
        syncStatus,
        paymentStatus,
        syncError:
          syncStatus === "failed"
            ? "The vendor's ledger isn't in Tally yet. Create it there, then sync again."
            : undefined,
        attachments: age % 7 === 3 ? 2 : 1,
      })
    )
  }

  // Waiting for review: read from email, WhatsApp and uploads this week.
  const review: [number, Partial<PurchaseBill>][] = [
    [100, { source: "email", vendorId: "gokul-agro" }],
    [101, { source: "whatsapp", vendorId: "vrl-logistics" }],
    [102, { source: "upload", vendorId: "time-technoplast" }],
    [103, { source: "email", vendorId: "linde-india" }],
    [104, { source: "upload", vendorId: "tcpl-packaging" }],
    [105, { source: "email", vendorId: "kirloskar" }],
    [106, { source: "whatsapp", vendorId: "ravi-transport" }],
    [107, { source: "upload", vendorId: "ashapura-perfoclay" }],
    [108, { source: "email", vendorId: "blue-dart" }],
  ]
  review.forEach(([seed, extra], i) => {
    bills.push(
      seedBill(
        seed,
        "review",
        419 + i,
        addDays(TODAY, -1 - (i % 4)),
        {
          ...extra,
          lastEditedAt: addDays(TODAY, -(i % 3)),
          receivedAt: addMinutes(addDays(TODAY, -(i % 3)), -i * 47),
        },
        ORDER_BILLS[extra.vendorId!]
      )
    )
  })

  // Approved this morning against Time Technoplast's split delivery
  // (lib/purchase-orders/orders.ts, seedCrossOrder, holds their links).
  CROSS_ORDER_BILLS.forEach((spec, i) => {
    const bill = seedBill(
      120 + i,
      "approved",
      spec.no,
      new Date(2026, 10, 20),
      {
        source: "email",
        vendorId: "time-technoplast",
        invoiceNo: spec.invoiceNo,
        lastEditedBy: "Harbhajan",
        lastEditedAt: new Date(2026, 10, 20, 11, 0),
        receivedAt: new Date(2026, 10, 20, 10, 15 + i * 5),
      },
      {
        lines: spec.lines.map(({ itemId, qty, rate }) => ({ itemId, qty, rate })),
        poNo: spec.poNo,
      }
    )
    const orderIds = [
      ...new Set(spec.lines.map((line) => line.orderLineId.replace(/-l\d+$/, ""))),
    ]
    // Posted the day the bills came in, like the review queue's.
    bill.voucherDate = new Date(2026, 10, 20)
    bill.voucher = {
      ...bill.voucher,
      voucherDate: bill.voucherDate,
      orderIds,
      orderId: orderIds[0],
      items: (bill.voucher.items ?? []).map((line, index) => ({
        ...line,
        orderId: spec.lines[index].orderLineId.replace(/-l\d+$/, ""),
        orderLineId: spec.lines[index].orderLineId,
      })),
    }
    bills.push(bill)
  })

  bills.push(newSupplierBill())

  // The same TCPL invoice sent twice: the second copy is held back.
  const original = bills.find(
    (bill) => bill.status === "approved" && bill.vendorId === "tcpl-packaging"
  )!
  bills.push(
    seedBill(110, "review", 428, original.billDate!, {
      source: "email",
      vendorId: "tcpl-packaging",
      invoiceNo: original.invoiceNo,
      duplicateOf: original.voucherNo,
      receivedAt: addDays(TODAY, -1),
      lastEditedAt: addDays(TODAY, -1),
      // The same invoice, so the same lines and total.
      amount: original.amount,
      voucher: { ...original.voucher, voucherNo: "PUR/26-27/0428" },
      file: original.file,
    })
  )

  // A phone photo too blurred to read.
  bills.push({
    ...seedBill(111, "failed", 429, addDays(TODAY, -2), {
      source: "upload",
      vendorId: "vrl-logistics",
    }),
    voucherNo: "",
    invoiceNo: "",
    vendorId: "",
    amount: 0,
    billDate: undefined,
    dueDate: undefined,
    voucherDate: undefined,
    file: { name: "IMG_20261118_174233.jpg", pages: 1, sizeKb: 2310 },
    voucher: {},
  })

  return bills
}

/**
 * A first bill from a supplier nobody has bought from: the vendor, the bag
 * and the pallet hire aren't in the masters, so the reader keeps what it
 * read (newVendor, newItem, newLedger) and leaves those ids empty. Freight
 * matched an existing ledger. Hubballi to Harihar is inside Karnataka, so
 * CGST + SGST.
 *
 *   PP woven bag 50 kg   2,000 × ₹14.50  =  29,000.00   HSN 63053300 · 5%
 *   Pallet hire                          =   1,800.00   SAC 997319  · 18%
 *   Freight inward                       =   2,400.00   SAC 996511  · 5%
 */
function newSupplierBill(): PurchaseBill {
  const read = {
    name: "Shree Balaji Polysacks",
    gstin: "29AAKFS4410M1Z2",
    address: "Plot 18, Gokul Road Industrial Area, Hubballi",
    pincode: "580030",
  }
  const billDate = addDays(TODAY, -1)
  const voucher = assembleVoucher({
    // Not a master: what the bill says, so tax and totals work it out.
    vendor: {
      value: "",
      label: read.name,
      gstin: read.gstin,
      gstTreatment: "regular",
      stateCode: "29",
      addresses: [],
    },
    branch: branches.find((b) => b.value === "ka")!,
    itemLines: [
      {
        ...emptyItemLine,
        description: "White, laminated, 50 kg",
        hsn: "63053300",
        gstRate: "5",
        costCentreId: "harihar-plant",
        godownId: "harihar-main",
        qty: "2000",
        rate: "14.50",
        amount: "29000.00",
      },
    ],
    ledgerLines: [
      {
        ...emptyLedgerLine,
        description: "Wooden pallets, 12 for 30 days",
        hsn: "997319",
        gstRate: "18",
        costCentreId: "harihar-plant",
        amount: "1800.00",
      },
      {
        ...emptyLedgerLine,
        description: "Hubballi to Harihar",
        ledgerId: "freight-inward",
        hsn: "996511",
        gstRate: "5",
        costCentreId: "harihar-plant",
        amount: "2400.00",
      },
    ],
    voucherNo: "PUR/26-27/0433",
    invoiceNo: "SBP/26-27/0112",
    voucherDate: TODAY,
    billDate,
    dueDate: addDays(billDate, 30),
  })
  voucher.newVendor = {
    name: read.name,
    address: read.address,
    pincode: read.pincode,
  }
  voucher.purchaseLedgerId = "packing-materials"
  voucher.items = voucher.items!.map((line) => ({
    ...line,
    newItem: { name: "PP woven bag 50 kg", unit: "nos" },
  }))
  voucher.ledgers = voucher.ledgers!.map((line) =>
    line?.ledgerId ? line : { ...line, newLedger: { name: "Pallet hire" } }
  )
  return {
    id: "pur-26-27-0433",
    status: "review",
    source: "email",
    voucherNo: "PUR/26-27/0433",
    invoiceNo: "SBP/26-27/0112",
    vendorId: "",
    voucherDate: TODAY,
    billDate,
    dueDate: addDays(billDate, 30),
    amount: voucherTotal(voucher),
    paymentStatus: "unpaid",
    attachments: 1,
    lastEditedBy: CURRENT_USER,
    lastEditedAt: TODAY,
    syncStatus: "not-synced",
    file: { name: "SBP_26-27_0112.pdf", pages: 1, sizeKb: 184 },
    receivedAt: addMinutes(TODAY, -25),
    voucher,
  }
}

export const seedPurchaseBills = seedBills()

/** The next free voucher no. in the PUR/26-27/ series. */
export function nextVoucherNumber(bills: PurchaseBill[]) {
  const numbers = bills.map((bill) => Number(bill.voucherNo.split("/")[2]) || 0)
  return Math.max(0, ...numbers) + 1
}

const UPLOAD_VENDORS = [
  "ashapura-perfoclay",
  "linde-india",
  "gokul-agro",
  "kirloskar",
  "time-technoplast",
]

/**
 * A file someone uploaded, as it reads once extraction finishes. The
 * prototype makes up a plausible bill; the real one comes from the reader.
 */
export function readUploadedBill(
  file: BillFile,
  voucherNumber: number,
  serial: number
): PurchaseBill {
  return seedBill(
    500 + voucherNumber,
    "review",
    voucherNumber,
    addDays(TODAY, -1),
    {
      source: "upload",
      vendorId: UPLOAD_VENDORS[serial % UPLOAD_VENDORS.length],
      file,
      receivedAt: new Date(),
      lastEditedAt: new Date(),
      lastEditedBy: CURRENT_USER,
    }
  )
}

/** Which tab a bill is listed under. */
export function inAllBills(bill: PurchaseBill) {
  return bill.status === "approved"
}
export function inNeedsReview(bill: PurchaseBill) {
  return bill.status !== "approved" && bill.status !== "deleted"
}
export function inUploads(bill: PurchaseBill) {
  return bill.source === "upload" && bill.status !== "deleted"
}
