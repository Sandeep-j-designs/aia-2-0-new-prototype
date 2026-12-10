// What the Purchase Orders table shows, filters and sorts by. Same parts as
// Purchases (lib/purchases/table.ts): the toolbar's Vendor and Total amount
// filters are the very same controls.

import {
  NO_FILTERS,
  type DateRange,
  type FilterId,
  type Filters,
} from "@/lib/purchases/table"
import type { SyncStatus } from "@/lib/purchases/bills"
import { endOfDay, startOfDay } from "date-fns"
import type { ColumnSize, Sizes } from "@/lib/table/column-sizing"
import type { LineLink } from "./links"
import {
  isTracked,
  orderLines,
  progressOf,
  statusOf,
  vendorName,
  type OrderStatus,
  type PurchaseOrder,
} from "./orders"

export type OrderTab =
  | "all"
  | "draft"
  | "awaiting-goods"
  | "awaiting-bill"
  | "done"
  | "closed"

/**
 * Tabs by what the order is waiting on. Awaiting goods holds anything still
 * to arrive (billed or not, and on-hold orders); Awaiting bill holds goods
 * in, bill due. Closed holds the ones ended early: short-closed and
 * cancelled.
 */
export const ORDER_TABS: { value: OrderTab; label: string }[] = [
  { value: "all", label: "All orders" },
  { value: "draft", label: "Drafts" },
  { value: "awaiting-goods", label: "Awaiting goods" },
  { value: "awaiting-bill", label: "Awaiting bill" },
  { value: "done", label: "Done" },
  { value: "closed", label: "Closed" },
]

const TAB_STATUSES: Record<Exclude<OrderTab, "all">, OrderStatus[]> = {
  draft: ["draft"],
  // On hold is still waiting on goods, paused: it stays in this tab.
  "awaiting-goods": ["awaiting-goods", "on-hold"],
  "awaiting-bill": ["awaiting-bill"],
  done: ["done"],
  closed: ["short-closed", "cancelled"],
}

export const inTab =
  (tab: OrderTab, links: LineLink[]) => (po: PurchaseOrder) =>
    tab === "all" || TAB_STATUSES[tab].includes(statusOf(po, links))

export type OrderColumnId =
  | "poNo"
  | "vendor"
  | "expectedDate"
  | "amount"
  | "status"
  | "received"
  | "billed"
  | "sync"

/**
 * Sizes for the shared sizing rules (lib/table/column-sizing): every min
 * holds the full header text with its sort arrow and funnel (inbox column
 * rule), and the mins fit 1280 with a classic scrollbar: 50 + 928 + 68 of
 * the 1049 there, with nothing to spare. PO no. keeps a full number. Vendor has
 * the most room to grow, since its names are the ones cut short.
 */
export const ORDER_COLUMNS: {
  id: OrderColumnId
  label: string
  size: ColumnSize
  align?: "end"
  sortable?: boolean
  filter?: FilterId
}[] = [
  {
    id: "poNo",
    label: "PO no.",
    size: { min: 124, preferred: 128, max: 200 },
    sortable: true,
    filter: "poNo",
  },
  {
    id: "vendor",
    label: "Vendor",
    size: { min: 120, preferred: 200, max: 400 },
    sortable: true,
    filter: "vendor",
  },
  {
    id: "expectedDate",
    label: "Delivery by",
    size: { min: 120, preferred: 124, max: 180 },
    sortable: true,
    filter: "expectedDate",
  },
  {
    id: "amount",
    label: "Amount",
    size: { min: 120, preferred: 136, max: 220 },
    align: "end",
    sortable: true,
    filter: "amount",
  },
  {
    id: "status",
    label: "Status",
    size: { min: 100, preferred: 152, max: 200 },
    sortable: true,
    filter: "poStatus",
  },
  {
    id: "received",
    label: "Received",
    size: { min: 116, preferred: 132, max: 200 },
    sortable: true,
    filter: "received",
  },
  {
    id: "billed",
    label: "Billed",
    size: { min: 100, preferred: 120, max: 200 },
    sortable: true,
    filter: "billed",
  },
  {
    id: "sync",
    label: "Sync status",
    size: { min: 128, preferred: 132, max: 200 },
    sortable: true,
    filter: "sync",
  },
]

export const ORDER_SIZES: Sizes = Object.fromEntries(
  ORDER_COLUMNS.map((c) => [c.id, c.size])
)

export type OrderSort = { id: OrderColumnId; direction: "desc" | "asc" } | null

// PO no. starts oldest first, since latest first is already the unsorted
// order; vendor starts A–Z, and the status columns start at the earliest
// stage. Dates, amounts and progress start newest, largest or furthest along.
const TEXT_SORT: OrderColumnId[] = ["poNo", "vendor", "status", "sync"]

/** Sort, reverse, then back to the latest order first. */
export function nextOrderSort(
  current: OrderSort,
  id: OrderColumnId
): OrderSort {
  const first = TEXT_SORT.includes(id) ? "asc" : "desc"
  if (current?.id !== id) return { id, direction: first }
  if (current.direction === first)
    return { id, direction: first === "asc" ? "desc" : "asc" }
  return null
}

export { NO_FILTERS, type Filters }

export function matchesOrder(
  po: PurchaseOrder,
  links: LineLink[],
  filters: Filters,
  query: string
) {
  const q = query.trim().toLowerCase()
  if (
    q &&
    ![po.poNo, vendorName(po.vendorId), po.order.quoteRef ?? ""].some((text) =>
      text.toLowerCase().includes(q)
    )
  )
    return false
  if (filters.vendor.length && !filters.vendor.includes(po.vendorId))
    return false
  const { min, max } = filters.amount
  if (min !== undefined && po.amount < min) return false
  if (max !== undefined && po.amount > max) return false
  const part = filters.poNo.trim().toLowerCase()
  if (part && !po.poNo.toLowerCase().includes(part)) return false
  if (!inRange(po.expectedDate, filters.expectedDate)) return false
  if (!inRange(po.poDate, filters.poDate)) return false
  if (
    filters.item.length &&
    !orderLines(po.order).some((line) => filters.item.includes(line.itemId))
  )
    return false
  const status = statusOf(po, links)
  // Cancelled reads as Closed, so the one Closed option takes it too.
  const listed = status === "cancelled" ? "short-closed" : status
  if (filters.poStatus.length && !filters.poStatus.includes(listed))
    return false
  // Drafts and cancelled orders show a dash for receiving, billing and sync,
  // so a filter on any of those leaves them out.
  const tracked = isTracked(status)
  for (const kind of ["received", "billed"] as const)
    if (
      filters[kind].length &&
      (!tracked ||
        !filters[kind].includes(progressOf(po, links, kind).progress))
    )
      return false
  if (
    filters.sync.length &&
    (po.state === "draft" || !filters.sync.includes(po.syncStatus))
  )
    return false
  return true
}

const inRange = (date: Date | undefined, range?: DateRange) =>
  !range ||
  (date !== undefined &&
    date >= startOfDay(range.from) &&
    date <= endOfDay(range.to))

const STATUS_RANK: Record<OrderStatus, number> = {
  draft: 0,
  "awaiting-goods": 1,
  "awaiting-bill": 2,
  done: 3,
  "on-hold": 5,
  "short-closed": 6,
  cancelled: 7,
}
const SYNC_RANK: Record<SyncStatus, number> = {
  failed: 0,
  "not-synced": 1,
  syncing: 2,
  synced: 3,
}

export function sortOrders(
  orders: PurchaseOrder[],
  links: LineLink[],
  sort: OrderSort
) {
  const list = [...orders]
  // Unsorted: the latest order first, by its number.
  if (!sort)
    return list.sort((a, b) =>
      b.poNo.localeCompare(a.poNo, "en-IN", { numeric: true })
    )
  const sign = sort.direction === "desc" ? -1 : 1
  const value = (po: PurchaseOrder): number | string => {
    const status = statusOf(po, links)
    const tracked = isTracked(status)
    switch (sort.id) {
      case "amount":
        return po.amount
      case "expectedDate":
        return po.expectedDate?.getTime() ?? 0
      case "vendor":
        return vendorName(po.vendorId)
      case "status":
        return STATUS_RANK[status]
      // Untracked orders (a dash) sort below nothing-yet.
      case "received":
      case "billed":
        return tracked ? progressOf(po, links, sort.id).percent : -1
      case "sync":
        return po.state === "draft" ? 9 : SYNC_RANK[po.syncStatus]
      default:
        return po.poNo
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
      b.poNo.localeCompare(a.poNo, "en-IN", { numeric: true })
    )
  })
}
