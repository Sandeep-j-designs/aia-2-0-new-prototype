// What the Purchases table can show, filter and sort by. The column order and
// labels follow Foundations - Screens 21:924; the extra columns are the AP
// prototype's, offered in the Columns menu.

import type { OrderStatus } from "@/lib/purchase-orders/orders"
import { endOfDay, startOfDay } from "date-fns"

import {
  ACTIONS_WIDTH,
  clampSet,
  SELECT_WIDTH,
  type ColumnSize,
  type Sizes,
} from "@/lib/table/column-sizing"

import {
  vendorName,
  type PaymentStatus,
  type PurchaseBill,
  type SyncStatus,
} from "./bills"

export type Tab = "all" | "review" | "uploads"

export type ColumnId =
  | "voucherDate"
  | "voucherNo"
  | "invoiceNo"
  | "vendor"
  | "billDate"
  | "dueDate"
  | "amount"
  | "payment"
  | "attachments"
  | "lastEditedBy"
  | "lastEditedAt"
  | "sync"
  | "status"

/** Bill uploads has its own fixed columns: the file, not the voucher. */
export type UploadColumnId = "file" | "size" | "uploadedAt" | "processing"

export type FilterId =
  | "vendor"
  | "voucherNo"
  | "invoiceNo"
  | "attachments"
  | "lastEditedAt"
  | "voucherDate"
  | "billDate"
  | "dueDate"
  | "amount"
  | "payment"
  | "editor"
  | "sync"
  | "status"
  // Bill uploads only
  | "uploadedAt"
  | "processing"
  // Purchase Orders only (lib/purchase-orders/table.ts), sharing these controls
  | "poNo"
  | "expectedDate"
  /** Purchases Map: orders carrying any of these items, raised in a period. */
  | "item"
  | "poDate"
  | "orderStatus"
  /** Purchase Orders' PRD fulfilment status (orderStatus stays Sales Orders'). */
  | "poStatus"
  | "received"
  | "billed"
  // Sales Orders only (lib/sales-orders/table.ts)
  | "customer"
  | "soNo"
  | "shipBy"
  | "dispatched"
  | "invoiced"

export type Column = {
  id: ColumnId
  label: string
  /**
   * px. `preferred` is the Figma frame's width; `min` is what the header
   * needs to show its label, sort arrow and funnel in full (a column never
   * shrinks past its header text; measured 20 Nov: 24 padding + label +
   * 16 per icon + slack). `max` caps the automatic fit and drags.
   */
  size: ColumnSize
  align?: "end"
  sortable?: boolean
  filter?: FilterId
  /** Shown until someone changes the Columns menu. */
  standard?: boolean
  /** Always shown: a padlock in the menu instead of a checkbox. */
  locked?: boolean
  /** Supporting detail, set in the subtle colour (table type hierarchy). */
  secondary?: boolean
}

export const COLUMNS: Column[] = [
  {
    id: "voucherDate",
    label: "Voucher date",
    size: { min: 138, preferred: 138, max: 220 },
    sortable: true,
    filter: "voucherDate",
    standard: true,
  },
  {
    id: "voucherNo",
    label: "Voucher no.",
    size: { min: 127, preferred: 127, max: 240 },
    filter: "voucherNo",
    sortable: true,
    standard: true,
    locked: true,
  },
  {
    id: "invoiceNo",
    label: "Supplier inv no.",
    size: { min: 148, preferred: 150, max: 280 },
    filter: "invoiceNo",
    sortable: true,
    secondary: true,
  },
  {
    id: "vendor",
    label: "Vendor",
    size: { min: 120, preferred: 175, max: 400 },
    sortable: true,
    filter: "vendor",
    standard: true,
  },
  {
    id: "billDate",
    label: "Bill date",
    size: { min: 112, preferred: 124, max: 200 },
    sortable: true,
    filter: "billDate",
    secondary: true,
  },
  {
    id: "dueDate",
    label: "Due date",
    size: { min: 114, preferred: 124, max: 200 },
    sortable: true,
    filter: "dueDate",
    secondary: true,
  },
  {
    id: "amount",
    label: "Amount",
    size: { min: 136, preferred: 140, max: 240 },
    align: "end",
    sortable: true,
    filter: "amount",
    standard: true,
  },
  {
    id: "payment",
    label: "Payment status",
    size: { min: 152, preferred: 152, max: 220 },
    sortable: true,
    filter: "payment",
  },
  {
    id: "attachments",
    label: "Attachments",
    size: { min: 132, preferred: 132, max: 180 },
    filter: "attachments",
    sortable: true,
    secondary: true,
  },
  {
    id: "lastEditedBy",
    label: "Last edited by",
    size: { min: 140, preferred: 140, max: 240 },
    sortable: true,
    filter: "editor",
    standard: true,
    secondary: true,
  },
  {
    id: "lastEditedAt",
    label: "Last edited at",
    size: { min: 136, preferred: 139, max: 220 },
    filter: "lastEditedAt",
    sortable: true,
    standard: true,
    secondary: true,
  },
  {
    id: "sync",
    label: "Sync status",
    size: { min: 132, preferred: 132, max: 200 },
    sortable: true,
    filter: "sync",
    standard: true,
  },
  // Needs review lists bills before they're posted, so it shows where each
  // one is in Sync status's slot. Not in the Columns menu.
  {
    id: "status",
    label: "Status",
    size: { min: 116, preferred: 123, max: 200 },
    sortable: true,
    filter: "status",
    standard: true,
  },
]

const byId = Object.fromEntries(COLUMNS.map((c) => [c.id, c])) as Record<
  ColumnId,
  Column
>
export const column = (id: ColumnId) => byId[id]

/** The column sizes for the shared sizing rules (lib/table/column-sizing). */
export const SIZES: Sizes = Object.fromEntries(
  COLUMNS.map((c) => [c.id, c.size])
)
export { ACTIONS_WIDTH, SELECT_WIDTH }

/** What the Columns menu lists, in its default order. */
export const MENU_COLUMNS = COLUMNS.filter((c) => c.id !== "status").map(
  (c) => c.id
)
export const STANDARD_COLUMNS = MENU_COLUMNS.filter((id) => byId[id].standard)

/**
 * The person's arrangement: order, which are shown, which are pinned to the
 * front, and widths they dragged. Pinning means first in the order; it
 * doesn't freeze the column (the Voucher Desk rule).
 */
export type ColumnLayout = {
  order: ColumnId[]
  visible: ColumnId[]
  pinned: ColumnId[]
  widths: Partial<Record<ColumnId, number>>
}

export const DEFAULT_LAYOUT: ColumnLayout = {
  order: MENU_COLUMNS,
  visible: STANDARD_COLUMNS,
  pinned: [],
  widths: {},
}

/** Pinned first, in the order they were pinned; then the rest. */
export function normaliseOrder(order: ColumnId[], pinned: ColumnId[]) {
  const known = order.filter(
    (id, i) => MENU_COLUMNS.includes(id) && order.indexOf(id) === i
  )
  const full = [...known, ...MENU_COLUMNS.filter((id) => !known.includes(id))]
  return [
    ...pinned.filter((id) => full.includes(id)),
    ...full.filter((id) => !pinned.includes(id)),
  ]
}

/** Reads a saved layout, keeping only what still makes sense. */
export function readLayout(value: unknown): ColumnLayout {
  if (!value || typeof value !== "object") return DEFAULT_LAYOUT
  const raw = value as Partial<ColumnLayout>
  const ids = (list: unknown) =>
    Array.isArray(list)
      ? (list.filter((id) => MENU_COLUMNS.includes(id)) as ColumnId[])
      : []
  const pinned = ids(raw.pinned)
  const visible = ids(raw.visible)
  const widths = Object.fromEntries(
    Object.entries(raw.widths ?? {})
      .filter(
        ([id, w]) => id in byId && typeof w === "number" && Number.isFinite(w)
      )
      .map(([id, w]) => [id, clampSet(byId[id as ColumnId].size, w as number)])
  )
  return {
    order: normaliseOrder(ids(raw.order), pinned),
    visible: visible.length
      ? [
          ...new Set([
            ...visible,
            ...MENU_COLUMNS.filter((id) => byId[id].locked),
          ]),
        ]
      : STANDARD_COLUMNS,
    pinned,
    widths,
  }
}

/** The columns a tab renders, in the person's order. */
export function columnsFor(tab: Tab, layout: ColumnLayout) {
  return layout.order.flatMap((id): Column[] => {
    if (id === "sync")
      return tab === "review"
        ? [byId.status]
        : tab === "all" && layout.visible.includes("sync")
          ? [byId.sync]
          : []
    return layout.visible.includes(id) ? [byId[id]] : []
  })
}

// ---------------------------------------------------------------------------
// Filters

export type DateRange = { from: Date; to: Date }
export type ReviewState = "reading" | "ready" | "duplicate" | "failed"

export type AttachmentFilter = "with" | "without"
/** What became of an uploaded file. */
export type ProcessingStatus = "processing" | "completed"

export type Filters = {
  vendor: string[]
  /** Text the number contains. */
  voucherNo: string
  invoiceNo: string
  attachments: AttachmentFilter[]
  lastEditedAt?: DateRange
  voucherDate?: DateRange
  billDate?: DateRange
  dueDate?: DateRange
  amount: { min?: number; max?: number }
  payment: PaymentStatus[]
  editor: string[]
  sync: SyncStatus[]
  status: ReviewState[]
  // Bill uploads only
  uploadedAt?: DateRange
  processing: ProcessingStatus[]
  // Purchase Orders only
  poNo: string
  expectedDate?: DateRange
  item: string[]
  poDate?: DateRange
  orderStatus: ("draft" | "open" | "closed" | "cancelled")[]
  poStatus: OrderStatus[]
  received: ProgressFilter[]
  billed: ProgressFilter[]
  // Sales Orders only
  customer: string[]
  soNo: string
  shipBy?: DateRange
  dispatched: ProgressFilter[]
  invoiced: ProgressFilter[]
}

/** How far an order's receiving or billing has got. */
export type ProgressFilter = "none" | "partial" | "full"

export const NO_FILTERS: Filters = {
  vendor: [],
  voucherNo: "",
  invoiceNo: "",
  attachments: [],
  amount: {},
  payment: [],
  editor: [],
  sync: [],
  status: [],
  processing: [],
  poNo: "",
  item: [],
  orderStatus: [],
  poStatus: [],
  received: [],
  billed: [],
  customer: [],
  soNo: "",
  dispatched: [],
  invoiced: [],
}

export function reviewState(bill: PurchaseBill): ReviewState {
  if (bill.status === "extracting") return "reading"
  if (bill.status === "failed") return "failed"
  return bill.duplicateOf ? "duplicate" : "ready"
}

export function processingStatus(bill: PurchaseBill): ProcessingStatus {
  // Production has no failed state: a file that couldn't be read has still
  // finished processing, and Needs review says what went wrong.
  return bill.status === "extracting" ? "processing" : "completed"
}

export function isActive(filters: Filters, id: FilterId) {
  switch (id) {
    case "voucherDate":
    case "billDate":
    case "dueDate":
    case "lastEditedAt":
    case "expectedDate":
    case "poDate":
    case "uploadedAt":
    case "shipBy":
      return Boolean(filters[id])
    case "voucherNo":
    case "invoiceNo":
    case "poNo":
    case "soNo":
      return filters[id].trim() !== ""
    case "amount":
      return (
        filters.amount.min !== undefined || filters.amount.max !== undefined
      )
    default:
      return filters[id].length > 0
  }
}

export function clearFilter(filters: Filters, id: FilterId): Filters {
  return { ...filters, [id]: NO_FILTERS[id] }
}

const inRange = (date: Date | undefined, range?: DateRange) =>
  !range ||
  (date !== undefined &&
    date >= startOfDay(range.from) &&
    date <= endOfDay(range.to))

export function matches(bill: PurchaseBill, filters: Filters, query: string) {
  const q = query.trim().toLowerCase()
  if (
    q &&
    ![
      bill.voucherNo,
      bill.invoiceNo,
      vendorName(bill.vendorId),
      bill.file?.name,
    ]
      .filter(Boolean)
      .some((text) => text!.toLowerCase().includes(q))
  )
    return false
  if (filters.vendor.length && !filters.vendor.includes(bill.vendorId))
    return false
  if (!inRange(bill.voucherDate, filters.voucherDate)) return false
  if (!inRange(bill.billDate, filters.billDate)) return false
  if (!inRange(bill.dueDate, filters.dueDate)) return false
  if (!inRange(bill.lastEditedAt, filters.lastEditedAt)) return false
  if (!inRange(bill.receivedAt, filters.uploadedAt)) return false
  const has = (text: string, part: string) =>
    !part.trim() || text.toLowerCase().includes(part.trim().toLowerCase())
  if (!has(bill.voucherNo, filters.voucherNo)) return false
  if (!has(bill.invoiceNo ?? "", filters.invoiceNo)) return false
  if (
    filters.attachments.length &&
    !filters.attachments.includes(bill.attachments > 0 ? "with" : "without")
  )
    return false
  const { min, max } = filters.amount
  if (min !== undefined && bill.amount < min) return false
  if (max !== undefined && bill.amount > max) return false
  if (filters.payment.length && !filters.payment.includes(bill.paymentStatus))
    return false
  if (filters.editor.length && !filters.editor.includes(bill.lastEditedBy))
    return false
  if (filters.sync.length && !filters.sync.includes(bill.syncStatus))
    return false
  if (filters.status.length && !filters.status.includes(reviewState(bill)))
    return false
  if (
    filters.processing.length &&
    !filters.processing.includes(processingStatus(bill))
  )
    return false
  return true
}

// ---------------------------------------------------------------------------
// Sorting: a header click sorts that column, a second click reverses it, and
// a third goes back to the tab's own order (unsorted, every header showing
// the grey up-down pair). Text starts A–Z; dates and amounts start newest or
// largest first, except where that is already the tab's own order.

export type SortId = ColumnId | UploadColumnId
export type Sort = { id: SortId; direction: "desc" | "asc" } | null

const TEXT_SORT: SortId[] = [
  "voucherNo",
  "invoiceNo",
  "vendor",
  "lastEditedBy",
  "payment",
  "sync",
  "status",
  "file",
  "processing",
]

function firstDirection(id: SortId, tab: Tab): "desc" | "asc" {
  // All bills already lists the latest voucher first, so a click on Voucher
  // date has to show the other way round to look like it did anything; the
  // same goes for Uploaded at on Bill uploads.
  if (tab === "all" && id === "voucherDate") return "asc"
  if (tab === "uploads" && id === "uploadedAt") return "asc"
  return TEXT_SORT.includes(id) ? "asc" : "desc"
}

export function nextSort(current: Sort, id: SortId, tab: Tab): Sort {
  const first = firstDirection(id, tab)
  if (current?.id !== id) return { id, direction: first }
  if (current.direction === first)
    return { id, direction: first === "asc" ? "desc" : "asc" }
  return null
}

// Status columns sort by how far along a bill is, not by label.
const PAYMENT_RANK: Record<PaymentStatus, number> = {
  unpaid: 0,
  partial: 1,
  paid: 2,
}
const SYNC_RANK: Record<SyncStatus, number> = {
  failed: 0,
  "not-synced": 1,
  syncing: 2,
  synced: 3,
}
const REVIEW_RANK: Record<ReviewState, number> = {
  failed: 0,
  duplicate: 1,
  ready: 2,
  reading: 3,
}
const PROCESSING_RANK: Record<ProcessingStatus, number> = {
  processing: 0,
  completed: 1,
}

function sortValue(bill: PurchaseBill, id: SortId): number | string {
  switch (id) {
    case "voucherDate":
      return bill.voucherDate?.getTime() ?? 0
    case "billDate":
      return bill.billDate?.getTime() ?? 0
    case "dueDate":
      return bill.dueDate?.getTime() ?? 0
    case "lastEditedAt":
      return bill.lastEditedAt.getTime()
    case "amount":
      return bill.amount
    case "attachments":
      return bill.attachments
    case "voucherNo":
      return bill.voucherNo
    case "invoiceNo":
      return bill.invoiceNo
    case "lastEditedBy":
      return bill.lastEditedBy
    case "payment":
      return PAYMENT_RANK[bill.paymentStatus]
    case "sync":
      return SYNC_RANK[bill.syncStatus]
    case "status":
      return REVIEW_RANK[reviewState(bill)]
    case "file":
      return bill.file?.name ?? ""
    case "size":
      return bill.file?.sizeKb ?? 0
    case "uploadedAt":
      return bill.receivedAt.getTime()
    case "processing":
      return PROCESSING_RANK[processingStatus(bill)]
    default:
      return vendorName(bill.vendorId)
  }
}

export function sortBills(bills: PurchaseBill[], sort: Sort, tab: Tab) {
  const list = [...bills]
  if (!sort) {
    // All bills: latest voucher first. The others: latest to arrive first.
    return list.sort((a, b) =>
      tab === "all"
        ? (b.voucherDate?.getTime() ?? 0) - (a.voucherDate?.getTime() ?? 0) ||
          b.voucherNo.localeCompare(a.voucherNo)
        : b.receivedAt.getTime() - a.receivedAt.getTime()
    )
  }
  const sign = sort.direction === "desc" ? -1 : 1
  return list.sort((a, b) => {
    const x = sortValue(a, sort.id)
    const y = sortValue(b, sort.id)
    const order =
      typeof x === "number" && typeof y === "number"
        ? x - y
        : String(x).localeCompare(String(y), "en-IN", { numeric: true })
    return (
      sign * order ||
      (b.voucherDate?.getTime() ?? 0) - (a.voucherDate?.getTime() ?? 0)
    )
  })
}
