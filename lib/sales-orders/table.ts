// What the Sales Orders table shows, filters and sorts by. Same parts as
// Purchases (lib/purchases/table.ts): the toolbar's Customer and Total amount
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
import {
  progressOf,
  statusOf,
  customerName,
  type OrderStatus,
  type SalesOrder,
} from "./orders"

export type OrderTab = "all" | OrderStatus

export const ORDER_TABS: { value: OrderTab; label: string }[] = [
  { value: "all", label: "All orders" },
  { value: "draft", label: "Drafts" },
  { value: "open", label: "Open" },
  { value: "closed", label: "Closed" },
  { value: "cancelled", label: "Cancelled" },
]

export const inTab = (tab: OrderTab) => (so: SalesOrder) =>
  tab === "all" || statusOf(so) === tab

export type OrderColumnId =
  | "soNo"
  | "customer"
  | "expectedDate"
  | "amount"
  | "status"
  | "dispatched"
  | "invoiced"
  | "sync"

/**
 * Sizes for the shared sizing rules (lib/table/column-sizing): every min
 * holds the full header text with its sort arrow and funnel (inbox column
 * rule), and the mins fit 1280 with a classic scrollbar: 50 + 928 + 68 of
 * the 1049 there, with nothing to spare. SO no. keeps a full number. Customer has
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
    id: "soNo",
    label: "SO no.",
    size: { min: 124, preferred: 128, max: 200 },
    sortable: true,
    filter: "soNo",
  },
  {
    id: "customer",
    label: "Customer",
    size: { min: 120, preferred: 200, max: 400 },
    sortable: true,
    filter: "customer",
  },
  {
    id: "expectedDate",
    label: "Ship by",
    size: { min: 104, preferred: 112, max: 180 },
    sortable: true,
    filter: "shipBy",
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
    size: { min: 100, preferred: 108, max: 160 },
    sortable: true,
    filter: "orderStatus",
  },
  {
    id: "dispatched",
    label: "Dispatched",
    size: { min: 124, preferred: 132, max: 200 },
    sortable: true,
    filter: "dispatched",
  },
  {
    id: "invoiced",
    label: "Invoiced",
    size: { min: 108, preferred: 120, max: 200 },
    sortable: true,
    filter: "invoiced",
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

// SO no. starts oldest first, since latest first is already the unsorted
// order; customer starts A–Z, and the status columns start at the earliest
// stage. Dates, amounts and progress start newest, largest or furthest along.
const TEXT_SORT: OrderColumnId[] = ["soNo", "customer", "status", "sync"]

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
  so: SalesOrder,
  filters: Filters,
  query: string
) {
  const q = query.trim().toLowerCase()
  if (
    q &&
    ![so.soNo, customerName(so.customerId), so.order.customerPoRef ?? ""].some((text) =>
      text.toLowerCase().includes(q)
    )
  )
    return false
  if (filters.customer.length && !filters.customer.includes(so.customerId))
    return false
  const { min, max } = filters.amount
  if (min !== undefined && so.amount < min) return false
  if (max !== undefined && so.amount > max) return false
  const part = filters.soNo.trim().toLowerCase()
  if (part && !so.soNo.toLowerCase().includes(part)) return false
  if (!inRange(so.expectedDate, filters.shipBy)) return false
  const status = statusOf(so)
  if (filters.orderStatus.length && !filters.orderStatus.includes(status))
    return false
  // Drafts and cancelled orders show a dash for dispatch, invoicing and sync,
  // so a filter on any of those leaves them out.
  const tracked = status === "open" || status === "closed"
  for (const kind of ["dispatched", "invoiced"] as const)
    if (
      filters[kind].length &&
      (!tracked || !filters[kind].includes(progressOf(so, kind).progress))
    )
      return false
  if (
    filters.sync.length &&
    (so.state === "draft" || !filters.sync.includes(so.syncStatus))
  )
    return false
  return true
}

const inRange = (date: Date | undefined, range?: DateRange) =>
  !range ||
  (date !== undefined &&
    date >= startOfDay(range.from) &&
    date <= endOfDay(range.to))

const STATUS_RANK = { draft: 0, open: 1, closed: 2, cancelled: 3 }
const SYNC_RANK: Record<SyncStatus, number> = {
  failed: 0,
  "not-synced": 1,
  syncing: 2,
  synced: 3,
}

export function sortOrders(orders: SalesOrder[], sort: OrderSort) {
  const list = [...orders]
  // Unsorted: the latest order first, by its number.
  if (!sort)
    return list.sort((a, b) =>
      b.soNo.localeCompare(a.soNo, "en-IN", { numeric: true })
    )
  const sign = sort.direction === "desc" ? -1 : 1
  const value = (so: SalesOrder): number | string => {
    const status = statusOf(so)
    const tracked = status === "open" || status === "closed"
    switch (sort.id) {
      case "amount":
        return so.amount
      case "expectedDate":
        return so.expectedDate?.getTime() ?? 0
      case "customer":
        return customerName(so.customerId)
      case "status":
        return STATUS_RANK[status]
      // Untracked orders (a dash) sort below nothing-yet.
      case "dispatched":
      case "invoiced":
        return tracked ? progressOf(so, sort.id).percent : -1
      case "sync":
        return so.state === "draft" ? 9 : SYNC_RANK[so.syncStatus]
      default:
        return so.soNo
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
      b.soNo.localeCompare(a.soNo, "en-IN", { numeric: true })
    )
  })
}
