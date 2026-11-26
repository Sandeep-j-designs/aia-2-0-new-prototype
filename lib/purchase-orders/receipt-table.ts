// What the Receipt Notes table shows, filters and sorts by. Same parts as
// Purchase Orders (lib/purchase-orders/table.ts).

import { NO_FILTERS, type FilterId, type Filters } from "@/lib/purchases/table"
import type { SyncStatus } from "@/lib/purchases/bills"
import type { ColumnSize, Sizes } from "@/lib/table/column-sizing"
import { godowns } from "@/lib/purchase-voucher/masters"
import { findOption } from "@/lib/options"
import type { LineLink } from "./links"
import { vendorName } from "./orders"
import {
  receiptOrders,
  receiptStatus,
  type ReceiptNote,
  type ReceiptStatus,
} from "./receipt-notes"

/** Partly billed still awaits a bill; returned notes are only under All. */
export type ReceiptTab = "all" | "awaiting-bill" | "billed"

export const RECEIPT_TABS: { value: ReceiptTab; label: string }[] = [
  { value: "all", label: "All receipt notes" },
  { value: "awaiting-bill", label: "Awaiting bill" },
  { value: "billed", label: "Billed" },
]

export const inReceiptTab =
  (tab: ReceiptTab, links: LineLink[]) => (grn: ReceiptNote) =>
    tab === "all" ||
    (tab === "awaiting-bill"
      ? ["awaiting-bill", "partly-billed"].includes(receiptStatus(grn, links))
      : receiptStatus(grn, links) === tab)

export type ReceiptColumnId =
  | "grnNo"
  | "vendor"
  | "date"
  | "orders"
  | "godown"
  | "status"
  | "sync"

/** Mins hold the full header text with its sort arrow and funnel. */
export const RECEIPT_COLUMNS: {
  id: ReceiptColumnId
  label: string
  size: ColumnSize
  align?: "end"
  sortable?: boolean
  filter?: FilterId
}[] = [
  {
    id: "grnNo",
    label: "Receipt no.",
    size: { min: 132, preferred: 140, max: 200 },
    sortable: true,
  },
  {
    id: "vendor",
    label: "Vendor",
    size: { min: 120, preferred: 220, max: 400 },
    sortable: true,
    filter: "vendor",
  },
  {
    id: "date",
    label: "Date",
    size: { min: 96, preferred: 112, max: 160 },
    sortable: true,
  },
  {
    id: "orders",
    label: "PO no.",
    size: { min: 100, preferred: 140, max: 260 },
    sortable: true,
  },
  {
    id: "godown",
    label: "Received at",
    size: { min: 120, preferred: 168, max: 240 },
    sortable: true,
  },
  {
    id: "status",
    label: "Status",
    size: { min: 100, preferred: 128, max: 180 },
    sortable: true,
  },
  {
    id: "sync",
    label: "Sync status",
    size: { min: 128, preferred: 132, max: 200 },
    sortable: true,
    filter: "sync",
  },
]

export const RECEIPT_SIZES: Sizes = Object.fromEntries(
  RECEIPT_COLUMNS.map((c) => [c.id, c.size])
)

export type ReceiptSort = {
  id: ReceiptColumnId
  direction: "desc" | "asc"
} | null

const TEXT_SORT: ReceiptColumnId[] = [
  "grnNo",
  "vendor",
  "orders",
  "godown",
  "status",
  "sync",
]

export function nextReceiptSort(
  current: ReceiptSort,
  id: ReceiptColumnId
): ReceiptSort {
  const first = TEXT_SORT.includes(id) ? "asc" : "desc"
  if (current?.id !== id) return { id, direction: first }
  if (current.direction === first)
    return { id, direction: first === "asc" ? "desc" : "asc" }
  return null
}

export { NO_FILTERS, type Filters }

export const godownName = (id: string) => findOption(godowns, id)?.label ?? ""

export function matchesReceipt(
  grn: ReceiptNote,
  links: LineLink[],
  filters: Filters,
  query: string
) {
  const q = query.trim().toLowerCase()
  const orders = receiptOrders(grn, links).map((o) => o.no)
  if (
    q &&
    ![grn.grnNo, vendorName(grn.vendorId), grn.challanNo ?? "", ...orders].some(
      (text) => text.toLowerCase().includes(q)
    )
  )
    return false
  if (filters.vendor.length && !filters.vendor.includes(grn.vendorId))
    return false
  if (filters.sync.length && !filters.sync.includes(grn.syncStatus))
    return false
  return true
}

const STATUS_RANK: Record<ReceiptStatus, number> = {
  "awaiting-bill": 0,
  "partly-billed": 1,
  billed: 2,
  returned: 3,
}
const SYNC_RANK: Record<SyncStatus, number> = {
  failed: 0,
  "not-synced": 1,
  syncing: 2,
  synced: 3,
}

export function sortReceipts(
  receipts: ReceiptNote[],
  links: LineLink[],
  sort: ReceiptSort
) {
  const list = [...receipts]
  const byNo = (a: ReceiptNote, b: ReceiptNote) =>
    b.grnNo.localeCompare(a.grnNo, "en-IN", { numeric: true })
  // Unsorted: the latest receipt note first, by its number.
  if (!sort) return list.sort(byNo)
  const sign = sort.direction === "desc" ? -1 : 1
  const value = (grn: ReceiptNote): number | string => {
    switch (sort.id) {
      case "vendor":
        return vendorName(grn.vendorId)
      case "date":
        return grn.date.getTime()
      case "orders":
        return receiptOrders(grn, links)
          .map((o) => o.no)
          .join(", ")
      case "godown":
        return godownName(grn.godownId)
      case "status":
        return STATUS_RANK[receiptStatus(grn, links)]
      case "sync":
        return SYNC_RANK[grn.syncStatus]
      default:
        return grn.grnNo
    }
  }
  return list.sort((a, b) => {
    const x = value(a)
    const y = value(b)
    return (
      sign *
        (typeof x === "number" && typeof y === "number"
          ? x - y
          : String(x).localeCompare(String(y), "en-IN", { numeric: true })) ||
      byNo(a, b)
    )
  })
}
