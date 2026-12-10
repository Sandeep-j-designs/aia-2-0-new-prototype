// Voucher Desk: every document that comes in, whatever it turns out to be.
// Purchase bills live in the bills store (lib/purchases/bills.ts) and show
// here as they are; this file holds the orders that come in as documents:
// your own purchase orders (raised at the plant, on paper or in Tally) and
// customers' purchase orders, which become sales orders.
// DEV: GET /voucher-desk/documents returns IncomingOrder[]; `po` / `so` are
// what the reader extracted, in the order forms' shapes.

import type { DefaultValues } from "react-hook-form"

import {
  buildVoucher,
  CURRENT_USER,
  TODAY,
  voucherTotal,
  type BillFile,
  type BillSource,
  type Editor,
  type PurchaseBill,
} from "@/lib/purchases/bills"
import {
  buildOrder as buildPurchaseOrder,
  orderTotals as purchaseOrderTotals,
  poNumber,
  type OrderSpec as PurchaseOrderSpec,
  type PurchaseOrder,
} from "@/lib/purchase-orders/orders"
import type { PurchaseOrderForm } from "@/lib/purchase-orders/schema"
import {
  buildOrder as buildSalesOrder,
  orderTotals as salesOrderTotals,
  type OrderSpec as SalesOrderSpec,
  type SalesOrder,
} from "@/lib/sales-orders/orders"
import type { SalesOrderForm } from "@/lib/sales-orders/schema"
import type { DocumentPaper } from "./paper"

/** What a document is posted as. Purchase = a vendor's bill. */
export type DeskKind = "purchase" | "purchase-order" | "sales-order"
export type IncomingKind = Exclude<DeskKind, "purchase">

export const KIND_LABEL: Record<DeskKind, string> = {
  purchase: "Purchase Voucher",
  "purchase-order": "Purchase Order",
  "sales-order": "Sales Order",
}

/** The Voucher type column: shorter, as the source's column reads. */
export const KIND_SHORT: Record<DeskKind, string> = {
  purchase: "Purchase",
  "purchase-order": "Purchase Order",
  "sales-order": "Sales Order",
}

/** What each kind of document is, for the Post as menu. */
export const KIND_HINT: Record<DeskKind, string> = {
  purchase: "A vendor's bill to you",
  "purchase-order": "Your order to a vendor",
  "sales-order": "A customer's order to you",
}

/** Where an approved document of each kind ends up. */
export const KIND_MODULE: Record<DeskKind, string> = {
  purchase: "Purchases",
  "purchase-order": "Purchase Orders",
  "sales-order": "Sales Orders",
}

export type IncomingStatus = "extracting" | "review" | "approved" | "deleted"

export type IncomingOrder = {
  id: string
  kind: IncomingKind
  status: IncomingStatus
  source: Exclude<BillSource, "manual">
  file: BillFile
  receivedAt: Date
  /** Who sent it in: a person, a team inbox or a WhatsApp number's owner. */
  sentBy: string
  /** Why the reader sorted it this way, in the accountant's words. */
  reason: string
  /** Set when approved: the order it became. */
  created?: { id: string; no: string }
  lastEditedBy?: Editor
  lastEditedAt?: Date
  po?: DefaultValues<PurchaseOrderForm>
  so?: DefaultValues<SalesOrderForm>
  /** As it came in, once it has been read again as something else. */
  paper?: DocumentPaper
}

/** The paper in the viewer: what came in, not what it's posted as now. */
export function paperOf(doc: IncomingOrder): DocumentPaper {
  if (doc.paper) return doc.paper
  return doc.kind === "purchase-order"
    ? { kind: doc.kind, po: doc.po }
    : { kind: doc.kind, so: doc.so }
}

export const REASON = {
  purchase: "Your company is the buyer on this vendor invoice.",
  "purchase-order":
    "Your company is the buyer, and it carries a PO no. in your series.",
  "sales-order": "A customer is ordering from your company.",
  switched: "Read again as you asked. Check the party and lines.",
} as const

const day = (d: number, h = 10, m = 0) => new Date(2026, 10, d, h, m)
const pad = (n: number) => String(n).padStart(4, "0")

function incomingPo(
  id: string,
  spec: PurchaseOrderSpec,
  rest: Omit<IncomingOrder, "id" | "kind" | "po" | "status"> & {
    status?: IncomingStatus
  }
): IncomingOrder {
  return {
    id,
    kind: "purchase-order",
    status: "review",
    ...rest,
    po: buildPurchaseOrder(spec),
  }
}

function incomingSo(
  id: string,
  spec: Omit<SalesOrderSpec, "soNo">,
  rest: Omit<IncomingOrder, "id" | "kind" | "so" | "status"> & {
    status?: IncomingStatus
  }
): IncomingOrder {
  // The SO no. is ours: given when the screen opens, not read off the paper.
  return {
    id,
    kind: "sales-order",
    status: "review",
    ...rest,
    so: { ...buildSalesOrder({ ...spec, soNo: "" }), soNo: "" },
  }
}

/** Mirrors PO/26-27/0043 as seeded (lib/purchase-orders/orders.ts). */
const PO_0043: PurchaseOrderSpec = {
  poNo: poNumber(43),
  vendorId: "time-technoplast",
  poDate: day(14, 10, 30),
  leadDays: 11,
  terms: "net-30",
  lines: [{ itemId: "hdpe-jerry-can", qty: 15000, rate: 45.2 }],
  charges: [
    {
      ledgerId: "freight-inward",
      amount: 18500,
      description: "Tarapur to Harihar",
    },
  ],
}

function seed(): IncomingOrder[] {
  return [
    // Raised at the plant and emailed in: becomes a new open order.
    incomingPo(
      "doc-po-0048",
      {
        poNo: poNumber(48),
        vendorId: "gokul-agro",
        poDate: day(19, 10, 30),
        leadDays: 10,
        terms: "net-30",
        quoteRef: "GARL/Q/26-27/301",
        lines: [{ itemId: "crude-sunflower", qty: 20000, rate: 113 }],
        charges: [
          {
            ledgerId: "freight-inward",
            amount: 19000,
            description: "Gandhidham to Harihar, 1 tanker",
          },
        ],
      },
      {
        source: "email",
        file: { name: "PO-26-27-0048_Gokul.pdf", pages: 1, sizeKb: 184 },
        receivedAt: day(20, 9, 42),
        sentBy: "Harbhajan",
        reason: REASON["purchase-order"],
      }
    ),
    // A signed paper PO, photographed at the stores.
    incomingPo(
      "doc-po-0049",
      {
        poNo: poNumber(49),
        vendorId: "tcpl-packaging",
        poDate: day(20, 9, 0),
        leadDays: 8,
        terms: "net-45",
        lines: [{ itemId: "corrugated-box", qty: 8000, rate: 24.6 }],
      },
      {
        source: "whatsapp",
        file: { name: "IMG_20261120_091204.jpg", pages: 1, sizeKb: 1840 },
        receivedAt: day(20, 9, 13),
        sentBy: "Harihar stores",
        reason: REASON["purchase-order"],
      }
    ),
    // The vendor's countersigned copy of an order already in Purchase Orders.
    incomingPo("doc-po-0043-ack", PO_0043, {
      source: "email",
      file: { name: "TTL_PO0043_acknowledged.pdf", pages: 2, sizeKb: 356 },
      receivedAt: day(19, 16, 5),
      sentBy: "Time Technoplast sales",
      reason: REASON["purchase-order"],
    }),
    // A customer's order: becomes a sales order.
    incomingSo(
      "doc-so-britannia",
      {
        customerId: "britannia",
        soDate: day(20, 8, 30),
        leadDays: 6,
        terms: "net-45",
        customerPoRef: "BIL/BDI/PO/26-27/55120",
        lines: [
          { itemId: "sunflower-15l", qty: 1200, rate: 1950 },
          { itemId: "palmolein-15kg", qty: 300, rate: 1630 },
        ],
      },
      {
        source: "email",
        file: { name: "Britannia_PO_55120.pdf", pages: 1, sizeKb: 228 },
        receivedAt: day(20, 8, 51),
        sentBy: "Britannia purchase desk",
        reason: REASON["sales-order"],
      }
    ),
    // Sent twice: SO/26-27/0127 already carries this customer PO.
    incomingSo(
      "doc-so-reliance",
      {
        customerId: "reliance-retail",
        soDate: day(19, 11, 0),
        leadDays: 5,
        terms: "net-45",
        customerPoRef: "RRL/BLR/PO/884213",
        lines: [
          { itemId: "sunflower-1l", qty: 24000, rate: 138 },
          { itemId: "palmolein-15kg", qty: 400, rate: 1640 },
        ],
      },
      {
        source: "email",
        file: { name: "RRL_PO_884213.pdf", pages: 1, sizeKb: 204 },
        receivedAt: day(19, 14, 20),
        sentBy: "Reliance Retail buying",
        reason: REASON["sales-order"],
      }
    ),
    // Came in earlier and is now PO/26-27/0045.
    incomingPo(
      "doc-po-0045",
      {
        poNo: poNumber(45),
        vendorId: "time-technoplast",
        poDate: day(16, 10, 30),
        leadDays: 10,
        terms: "net-30",
        lines: [
          { itemId: "hdpe-cap", qty: 15000, rate: 1.85 },
          { itemId: "hdpe-jerry-can", qty: 5000, rate: 45.2 },
        ],
      },
      {
        status: "approved",
        source: "email",
        file: { name: "PO-26-27-0045.pdf", pages: 1, sizeKb: 172 },
        receivedAt: day(16, 9, 55),
        sentBy: "Harbhajan",
        reason: REASON["purchase-order"],
        created: { id: "po-26-27-0045", no: poNumber(45) },
        lastEditedBy: "Lakksith",
        lastEditedAt: day(16, 11, 10),
      }
    ),
  ]
}

export const seedIncomingOrders = seed()

// ---------------------------------------------------------------------------
// Sorting an upload. The real reader looks at the page; the prototype goes by
// the file name, so a demo can be steered: "PO" in the name reads as an
// order, and a customer's name with it reads as a customer's order.

const CUSTOMER_WORDS: [RegExp, string][] = [
  [/britannia/i, "britannia"],
  [/reliance|rrl/i, "reliance-retail"],
  [/dmart|avenue/i, "dmart"],
  [/haldiram/i, "haldiram"],
  [/parle/i, "parle"],
  [/\bitc\b/i, "itc-foods"],
  [/mtr/i, "mtr-foods"],
  [/jubilant|domino/i, "jubilant"],
]

export function classifyUpload(name: string): DeskKind {
  const order = /(^|[^a-z])(p\.?o|purchase[\s_-]?order|order)([^a-z]|$)/i.test(
    name
  )
  if (!order) return "purchase"
  return CUSTOMER_WORDS.some(([word]) => word.test(name))
    ? "sales-order"
    : "purchase-order"
}

const UPLOAD_PO_VENDORS = [
  {
    vendorId: "ashapura-perfoclay",
    lines: [{ itemId: "bleaching-earth", qty: 12000, rate: 21.5 }],
  },
  {
    vendorId: "linde-india",
    lines: [{ itemId: "nitrogen-cylinder", qty: 40, rate: 1450 }],
  },
  {
    vendorId: "time-technoplast",
    lines: [{ itemId: "hdpe-jerry-can", qty: 6000, rate: 45.2 }],
  },
]

const UPLOAD_SO_LINES = [
  [{ itemId: "sunflower-15l", qty: 800, rate: 1960 }],
  [{ itemId: "palmolein-15kg", qty: 500, rate: 1635 }],
  [{ itemId: "sunflower-1l", qty: 12000, rate: 139 }],
]

/**
 * A file someone uploaded, as it reads once extraction finishes. The
 * prototype makes up a plausible order; the real one comes from the reader.
 */
export function readUploadedOrder(
  file: BillFile,
  kind: IncomingKind,
  serial: number,
  nextPo: number
): IncomingOrder {
  const base = {
    source: "upload" as const,
    file,
    receivedAt: new Date(),
    sentBy: "Lakksith",
    reason: REASON[kind],
  }
  const id = `doc-upload-${Date.now()}-${serial}`
  if (kind === "purchase-order") {
    const pick = UPLOAD_PO_VENDORS[serial % UPLOAD_PO_VENDORS.length]
    return incomingPo(
      id,
      {
        ...pick,
        poNo: poNumber(nextPo),
        poDate: TODAY,
        leadDays: 10,
        terms: "net-30",
      },
      base
    )
  }
  const customerId =
    CUSTOMER_WORDS.find(([word]) => word.test(file.name))?.[1] ?? "dmart"
  return incomingSo(
    id,
    {
      customerId,
      soDate: TODAY,
      leadDays: 7,
      terms: "net-30",
      customerPoRef: `PO/${pad(40000 + serial * 37)}`,
      lines: UPLOAD_SO_LINES[serial % UPLOAD_SO_LINES.length],
    },
    base
  )
}

// ---------------------------------------------------------------------------

export function incomingAmount(doc: IncomingOrder) {
  if (doc.po) return purchaseOrderTotals(doc.po).total
  if (doc.so) return salesOrderTotals(doc.so).total
  return 0
}

export function incomingParty(doc: IncomingOrder) {
  return (doc.po?.vendorId ?? doc.so?.customerId ?? "") as string
}

export function incomingReference(doc: IncomingOrder) {
  return (doc.po?.poNo ?? doc.so?.customerPoRef ?? "") as string
}

/**
 * The order this document repeats, if one is already in. A PO by its no.;
 * a customer's order by the customer's PO no. it quotes.
 */
export function incomingDuplicate(
  doc: IncomingOrder,
  orders: PurchaseOrder[],
  salesOrders: SalesOrder[]
): { id: string; no: string; module: string } | undefined {
  if (doc.status === "approved" || doc.status === "deleted") return undefined
  if (doc.kind === "purchase-order" && doc.po?.poNo) {
    const po = orders.find(
      (o) => o.poNo === doc.po!.poNo && o.state !== "cancelled"
    )
    return po && { id: po.id, no: po.poNo, module: "Purchase Orders" }
  }
  const ref = doc.so?.customerPoRef?.trim()
  if (doc.kind === "sales-order" && ref) {
    const so = salesOrders.find(
      (o) =>
        o.state !== "cancelled" &&
        o.order.customerPoRef === ref &&
        o.customerId === doc.so!.customerId
    )
    return so && { id: so.id, no: so.soNo, module: "Sales Orders" }
  }
  return undefined
}

/** A document read again as another kind: what carries over. */
export function rereadAs(
  doc: IncomingOrder,
  kind: IncomingKind,
  from?: {
    partyId?: string
    reference?: string
    date?: Date
    lines?: { itemId: string; qty: number; rate: number }[]
  }
): IncomingOrder {
  const date = from?.date ?? TODAY
  if (kind === "purchase-order") {
    const po = buildPurchaseOrder({
      vendorId: from?.partyId || "gokul-agro",
      poNo: from?.reference || "",
      poDate: date,
      leadDays: 10,
      terms: "net-30",
      lines: from?.lines ?? [],
    })
    return {
      ...doc,
      kind,
      reason: REASON.switched,
      paper: doc.paper ?? paperOf(doc),
      so: undefined,
      // A party carried from a bill is a vendor; with none, it's left to pick.
      po: from?.partyId
        ? po
        : { ...po, vendorId: "", gstin: "", billingAddressId: "" },
    }
  }
  const so = buildSalesOrder({
    customerId: "britannia",
    soNo: "",
    soDate: date,
    leadDays: 7,
    terms: "net-30",
    customerPoRef: from?.reference ?? "",
    lines: [],
  })
  // A vendor isn't a customer: the customer is left for the reviewer.
  return {
    ...doc,
    kind,
    reason: REASON.switched,
    paper: doc.paper ?? paperOf(doc),
    po: undefined,
    so: { ...so, customerId: "", gstin: "", billingAddressId: "" },
  }
}

/**
 * An order document read again as a vendor's bill. A PO's vendor and lines
 * carry over; a customer's order carries nothing a bill can use.
 */
export function billFromIncoming(
  doc: IncomingOrder,
  voucherNumber: number
): PurchaseBill {
  const voucherNo = `PUR/26-27/${pad(voucherNumber)}`
  const vendorId = (doc.po?.vendorId as string) || ""
  const lines = (doc.po?.items ?? []).flatMap((line) =>
    line?.itemId && line.qty && line.rate
      ? [
          {
            itemId: line.itemId,
            qty: Number(line.qty),
            rate: Number(line.rate),
          },
        ]
      : []
  )
  const built = buildVoucher({
    vendorId: vendorId || "gokul-agro",
    voucherNo,
    invoiceNo: "",
    voucherDate: TODAY,
    billDate: TODAY,
    creditDays: 30,
    lines: vendorId ? lines : [],
  })
  const voucher = vendorId
    ? built
    : { ...built, vendorId: "", gstin: "", billingAddressId: "" }
  return {
    id: `desk-${doc.id}`,
    status: "review",
    source: doc.source,
    voucherNo,
    invoiceNo: "",
    vendorId,
    voucherDate: TODAY,
    billDate: TODAY,
    amount: voucherTotal(voucher),
    paymentStatus: "unpaid",
    attachments: 1,
    lastEditedBy: CURRENT_USER,
    lastEditedAt: new Date(),
    syncStatus: "not-synced",
    file: doc.file,
    receivedAt: doc.receivedAt,
    voucher,
    paper: paperOf(doc),
  }
}
