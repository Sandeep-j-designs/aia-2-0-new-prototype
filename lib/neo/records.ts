import { addDays, differenceInCalendarDays, format } from "date-fns"

import { formatINR } from "@/lib/format"
import {
  items as purchaseItems,
  vendors,
  type Item,
  type Vendor,
} from "@/lib/purchase-voucher/masters"
import { customers, salesItems } from "@/lib/sales-orders/masters"
import { TODAY, type PurchaseBill } from "@/lib/purchases/bills"
import { orderLines, type PurchaseOrder } from "@/lib/purchase-orders/orders"
import type { ReceiptNote } from "@/lib/purchase-orders/receipt-notes"
import {
  orderLines as soLines,
  type SalesOrder,
} from "@/lib/sales-orders/orders"

/**
 * How Neo reads a request: which vendor, item, quantity, rate, date and
 * document it names. A keyword reader, because the prototype is scripted;
 * a model would do this part. Everything it can't read becomes a question.
 */

export const has = (text: string, re: RegExp) => re.test(text)

const num = (value: unknown) => Number(value) || 0

export const money = (value: number) => formatINR(value)

export const qty = (value: number, unit?: string) =>
  `${value.toLocaleString("en-IN")}${unit ? ` ${unit}` : ""}`

/** "5 Dec": dates in a sentence. Tables use the list's dd-MM-yyyy. */
export const day = (date?: Date) => (date ? format(date, "d MMM") : "—")
export const dayFull = (date?: Date) =>
  date ? format(date, "d MMM yyyy") : "—"

export const plural = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`

// ---------------------------------------------------------------------------
// Parties and items

/** What people call each party: "Gokul", "TCPL", "DMart". */
const ALIASES: Record<string, string[]> = {
  "gokul-agro": ["gokul"],
  "ashapura-perfoclay": ["ashapura", "perfoclay"],
  "time-technoplast": ["time technoplast", "technoplast"],
  "tcpl-packaging": ["tcpl"],
  "linde-india": ["linde"],
  "vrl-logistics": ["vrl"],
  "blue-dart": ["blue dart", "bluedart"],
  kirloskar: ["kirloskar"],
  "ravi-transport": ["ravi"],
  britannia: ["britannia"],
  "itc-foods": ["itc"],
  "mtr-foods": ["mtr"],
  "reliance-retail": ["reliance"],
  haldiram: ["haldiram"],
  dmart: ["dmart", "d-mart", "avenue supermarts"],
  parle: ["parle"],
  jubilant: ["jubilant", "domino"],
}

const words = (text: string) =>
  ` ${text.toLowerCase().replace(/[^a-z0-9-]+/g, " ")} `

function findParty<T extends Vendor>(text: string, list: T[]) {
  const t = words(text)
  return list.find((party) =>
    (ALIASES[party.value] ?? [party.label.split(" ")[0]]).some((alias) =>
      t.includes(` ${alias.toLowerCase()} `)
    )
  )
}

export const findVendor = (text: string) => findParty(text, vendors)
export const findCustomer = (text: string) => findParty(text, customers)

/** What people call each item: "palm oil", "jerry cans", "15 L tins". */
const ITEM_ALIASES: Record<string, RegExp> = {
  "crude-sunflower": /\b(crude )?sunflower( oil)?\b/,
  "crude-palm": /\b(crude )?palm( oil)?\b/,
  "bleaching-earth": /\bbleaching( earth)?\b/,
  "hdpe-jerry-can": /\b(jerry ?cans?|hdpe( cans?)?)\b/,
  "corrugated-box": /\b(corrugated )?(boxes|box|cartons?)\b/,
  "nitrogen-cylinder": /\b(nitrogen|cylinders?)\b/,
  "sunflower-15l": /\b(15 ?l(itre|iter)?s?|sunflower tins?)\b/,
  "sunflower-1l": /\b(1 ?l(itre|iter)? ?(pouch(es)?)?|pouch(es)?)\b/,
  "sunflower-bulk": /\bbulk sunflower|sunflower( oil)?,? bulk\b/,
  "palmolein-15kg": /\b(15 ?kg tins?|palmolein tins?)\b/,
  "palmolein-bulk": /\bbulk palmolein|palmolein( oil)?,? bulk\b/,
  pfad: /\b(pfad|fatty acid( distillate)?)\b/,
}

export type ParsedLine = {
  item: Item
  qty?: number
  rate?: number
  /** A unit Neo read but couldn't convert: "KL". */
  unitNote?: string
}

const UNIT =
  /(kgs?|kilos?|tonnes?|tons?|mt|t|nos|pcs|units?|cans?|boxes|box|cartons?|tins?|cylinders?|pouch(?:es)?|kl|litres?|liters?|l)\b/

/**
 * Item lines from a request: "40,000 kg crude palm at 112 and 500 jerry
 * cans". The quantity is the number just before the item; the rate the
 * number after "at", "@" or "rate".
 */
export function parseLines(text: string, sales = false): ParsedLine[] {
  const list = sales ? salesItems : purchaseItems
  const lower = text.toLowerCase()
  const found: { item: Item; at: number; end: number }[] = []
  // Most specific first: "bulk sunflower" before "sunflower".
  const order = Object.keys(ITEM_ALIASES).sort(
    (a, b) => ITEM_ALIASES[b].source.length - ITEM_ALIASES[a].source.length
  )
  for (const id of order) {
    const item = list.find((i) => i.value === id)
    if (!item) continue
    const m = ITEM_ALIASES[id].exec(lower)
    if (!m) continue
    if (found.some((f) => m.index < f.end && m.index + m[0].length > f.at))
      continue
    found.push({ item, at: m.index, end: m.index + m[0].length })
  }
  found.sort((a, b) => a.at - b.at)
  return found.map(({ item, at, end }, index) => {
    const before = lower.slice(index ? found[index - 1].end : 0, at)
    const next = index < found.length - 1 ? found[index + 1].at : lower.length
    const after = lower.slice(end, next)
    const q = new RegExp(
      `([\\d][\\d,]*(?:\\.\\d+)?)\\s*(lakh|k)?\\s*(?:${UNIT.source})?(?:\\s*of)?\\s*$`
    ).exec(before.trimEnd() + " ")
    let quantity: number | undefined
    let unitNote: string | undefined
    if (q) {
      quantity = num(q[1].replace(/,/g, ""))
      if (q[2] === "lakh") quantity *= 100000
      if (q[2] === "k") quantity *= 1000
      const unit = q[3]
      if (unit && /^(tonnes?|tons?|mt|t)$/.test(unit) && item.unit === "kg")
        quantity *= 1000
      if (unit && /^(kl|litres?|liters?|l)$/.test(unit) && item.unit === "kg")
        unitNote = unit.toUpperCase()
    }
    const r =
      /(?:\bat\b|@|\brate\b(?: of)?)\s*(?:rs\.?|₹|inr)?\s*([\d][\d,]*(?:\.\d+)?)/.exec(
        after
      )
    return {
      item,
      qty: quantity && !unitNote ? quantity : undefined,
      rate: r ? num(r[1].replace(/,/g, "")) : undefined,
      unitNote,
    }
  })
}

// ---------------------------------------------------------------------------
// Dates

const MONTHS = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
]

/**
 * A date in a request, counted from the prototype's today (20 Nov 2026):
 * "by 5 Dec", "5th December", "05/12", "in 10 days", "next week",
 * "tomorrow". A day without a month that has passed is next month's.
 */
export function parseDate(text: string): Date | undefined {
  const t = text.toLowerCase()
  const at = (d: number, m: number, y = TODAY.getFullYear()) => {
    let date = new Date(y, m, d, 10, 30)
    if (date < addDays(TODAY, -1) && !/\b20\d\d\b/.test(t))
      date = new Date(y + 1, m, d, 10, 30)
    return date
  }
  let m =
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?(?:\s+(20\d\d))?/.exec(
      t
    )
  if (m)
    return at(num(m[1]), MONTHS.indexOf(m[2]), m[3] ? num(m[3]) : undefined)
  m =
    /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b/.exec(
      t
    )
  if (m) return at(num(m[2]), MONTHS.indexOf(m[1]))
  m = /\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/.exec(t)
  if (m && num(m[2]) >= 1 && num(m[2]) <= 12) {
    const y = m[3]
      ? m[3].length === 2
        ? 2000 + num(m[3])
        : num(m[3])
      : undefined
    return at(num(m[1]), num(m[2]) - 1, y)
  }
  m = /\bin\s+(\d{1,3})\s+days?\b/.exec(t)
  if (m) return addDays(TODAY, num(m[1]))
  m = /\bin\s+(\d{1,2})\s+weeks?\b/.exec(t)
  if (m) return addDays(TODAY, num(m[1]) * 7)
  if (/\bnext week\b/.test(t)) return addDays(TODAY, 7)
  if (/\btomorrow\b/.test(t)) return addDays(TODAY, 1)
  if (/\btoday\b/.test(t)) return TODAY
  return undefined
}

/** A date the request gives for one thing: "delivery by 5 Dec", "ship by". */
export function dateAfter(text: string, words: RegExp) {
  const m = words.exec(text.toLowerCase())
  return m ? parseDate(text.slice(m.index)) : undefined
}

export const daysFromToday = (date: Date) =>
  differenceInCalendarDays(date, TODAY)

// ---------------------------------------------------------------------------
// Documents named in a request

const pad = (n: string) => n.replace(/^0+/, "").padStart(4, "0")

/** "PO/26-27/0041", "PO 41", "PO-0041", or "0041" when "order" is said. */
export function poNoIn(text: string) {
  const m =
    /\bpo\s*[/#-]?\s*(?:26-27\s*\/\s*)?0*(\d{1,4})\b/i.exec(text) ||
    /\b(?:order|purchase order)\s*(?:no\.?|number|#)\s*0*(\d{1,4})\b/i.exec(
      text
    )
  return m ? `PO/26-27/${pad(m[1])}` : undefined
}

export function soNoIn(text: string) {
  const m =
    /\bso\s*[/#-]?\s*(?:26-27\s*\/\s*)?0*(\d{1,4})\b/i.exec(text) ||
    /\bsales order\s*(?:no\.?|number|#)?\s*0*(\d{1,4})\b/i.exec(text)
  return m ? `SO/26-27/${pad(m[1])}` : undefined
}

export function grnNoIn(text: string) {
  const m =
    /\b(?:grn|receipt note)\s*[/#-]?\s*(?:no\.?\s*)?(?:26-27\s*\/\s*)?0*(\d{1,4})\b/i.exec(
      text
    )
  return m ? `GRN/26-27/${pad(m[1])}` : undefined
}

export function billNoIn(text: string) {
  const m =
    /\bpur\s*[/#-]?\s*(?:26-27\s*\/\s*)?0*(\d{1,4})\b/i.exec(text) ||
    /\b(?:bill|voucher)\s*(?:no\.?|#)?\s*(0\d{3}|\d{4})\b/i.exec(text)
  return m ? `PUR/26-27/${pad(m[1])}` : undefined
}

export const findPo = (orders: PurchaseOrder[], poNo?: string) =>
  poNo ? orders.find((po) => po.poNo === poNo) : undefined
export const findSo = (orders: SalesOrder[], soNo?: string) =>
  soNo ? orders.find((so) => so.soNo === soNo) : undefined
export const findGrn = (receipts: ReceiptNote[], grnNo?: string) =>
  grnNo ? receipts.find((grn) => grn.grnNo === grnNo) : undefined
export const findBill = (bills: PurchaseBill[], voucherNo?: string) =>
  voucherNo
    ? bills.find((b) => b.voucherNo === voucherNo && b.status !== "deleted")
    : undefined

// ---------------------------------------------------------------------------
// What the books already say

/**
 * The vendor's last order that carried this item: its rate, payment terms
 * and how many days they took to deliver. Neo fills these in rather than
 * asking.
 */
export function lastOrderFor(
  orders: PurchaseOrder[],
  vendorId: string,
  itemId?: string
) {
  const past = orders
    .filter(
      (po) =>
        po.vendorId === vendorId &&
        po.state !== "draft" &&
        (!itemId || orderLines(po.order).some((l) => l.itemId === itemId))
    )
    .sort((a, b) => (b.poDate?.getTime() ?? 0) - (a.poDate?.getTime() ?? 0))
  const po = past[0]
  if (!po) return undefined
  const line = itemId
    ? orderLines(po.order).find((l) => l.itemId === itemId)
    : undefined
  const lead =
    po.poDate && po.expectedDate
      ? differenceInCalendarDays(po.expectedDate, po.poDate)
      : undefined
  return {
    po,
    rate: line ? num(line.rate) : undefined,
    qty: line ? num(line.qty) : undefined,
    terms: po.order.paymentTermsId,
    lead,
  }
}

/** The same for a customer's last sales order. */
export function lastSalesOrderFor(
  orders: SalesOrder[],
  customerId: string,
  itemId?: string
) {
  const past = orders
    .filter(
      (so) =>
        so.customerId === customerId &&
        so.state !== "draft" &&
        (!itemId || soLines(so.order).some((l) => l.itemId === itemId))
    )
    .sort((a, b) => (b.soDate?.getTime() ?? 0) - (a.soDate?.getTime() ?? 0))
  const so = past[0]
  if (!so) return undefined
  const line = itemId
    ? soLines(so.order).find((l) => l.itemId === itemId)
    : undefined
  const lead =
    so.soDate && so.expectedDate
      ? differenceInCalendarDays(so.expectedDate, so.soDate)
      : undefined
  return {
    so,
    rate: line ? num(line.rate) : undefined,
    qty: line ? num(line.qty) : undefined,
    terms: so.order.paymentTermsId,
    lead,
  }
}

/** Where a record opens. */
export const hrefOf = {
  po: (id: string) => `/purchase-orders?id=${id}`,
  so: (id: string) => `/sales-orders?id=${id}`,
  grn: (id: string) => `/receipt-notes?id=${id}`,
  bill: (bill: PurchaseBill) =>
    bill.status === "approved"
      ? `/purchases?id=${bill.id}`
      : `/purchase-vouchers/${bill.id}?from=review`,
}
