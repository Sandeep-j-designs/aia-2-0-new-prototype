// What the Voucher Desk table shows, filters and sorts by. Columns follow
// the source Voucher Desk (AIA - Prototype, components/inbox/v2/
// table-sizing.ts), less two so the table fits 1280 without scrolling
// sideways: Received is the default order rather than a column, and GST
// Registration waits until there is more than one registration to tell apart.

import type { ColumnSize, Sizes } from "@/lib/table/column-sizing"
import { KIND_SHORT, type DeskKind } from "./documents"
import type { DeskRow, DeskSource } from "./rows"

export type DeskColumnId =
  "file" | "party" | "kind" | "amount" | "status" | "source" | "user"

/** Mins hold the full header text with its sort arrow. */
export const DESK_COLUMNS: {
  id: DeskColumnId
  label: string
  size: ColumnSize
  align?: "end"
  sortable?: boolean
}[] = [
  {
    id: "file",
    label: "File",
    size: { min: 150, preferred: 200, max: 320 },
    sortable: true,
  },
  {
    id: "party",
    label: "Party",
    size: { min: 110, preferred: 200, max: 320 },
    sortable: true,
  },
  {
    id: "kind",
    label: "Voucher type",
    size: { min: 152, preferred: 156, max: 200 },
    sortable: true,
  },
  {
    id: "amount",
    label: "Amount",
    size: { min: 128, preferred: 132, max: 180 },
    align: "end",
    sortable: true,
  },
  {
    id: "status",
    label: "Status",
    size: { min: 112, preferred: 120, max: 160 },
    sortable: true,
  },
  {
    id: "source",
    label: "Source",
    size: { min: 92, preferred: 100, max: 140 },
    sortable: true,
  },
  {
    id: "user",
    label: "User",
    size: { min: 110, preferred: 150, max: 220 },
  },
]

export const DESK_SIZES: Sizes = Object.fromEntries(
  DESK_COLUMNS.map((c) => [c.id, c.size])
)

export type DeskSort = { id: DeskColumnId; direction: "asc" | "desc" } | null

export function nextDeskSort(current: DeskSort, id: DeskColumnId): DeskSort {
  const first = id === "amount" ? "desc" : "asc"
  if (current?.id !== id) return { id, direction: first }
  if (current.direction === first)
    return { id, direction: first === "asc" ? "desc" : "asc" }
  return null
}

const STATE_ORDER = ["reading", "failed", "duplicate", "ready", "approved"]

function sortValue(row: DeskRow, id: DeskColumnId): string | number {
  switch (id) {
    case "file":
      return row.fileName.toLowerCase()
    case "party":
      return row.party.toLowerCase()
    case "kind":
      return KIND_SHORT[row.kind]
    case "amount":
      return row.amount ?? -1
    case "status":
      return STATE_ORDER.indexOf(row.state)
    case "source":
      return SOURCE_LABEL[row.source]
    case "user":
      return row.sentBy.toLowerCase()
  }
}

/** Newest first unless a column says otherwise. */
export function sortDesk(rows: DeskRow[], sort: DeskSort) {
  if (!sort) return rows
  const sign = sort.direction === "asc" ? 1 : -1
  return [...rows].sort((a, b) => {
    const x = sortValue(a, sort.id)
    const y = sortValue(b, sort.id)
    return (x < y ? -1 : x > y ? 1 : 0) * sign
  })
}

export const SOURCE_LABEL: Record<DeskSource, string> = {
  upload: "Upload",
  email: "Email",
  whatsapp: "WhatsApp",
}

export type DeskFilters = { sources: DeskSource[]; kinds: DeskKind[] }
export const NO_DESK_FILTERS: DeskFilters = { sources: [], kinds: [] }

export function matchesDesk(row: DeskRow, filters: DeskFilters, query: string) {
  if (filters.sources.length && !filters.sources.includes(row.source))
    return false
  if (filters.kinds.length && !filters.kinds.includes(row.kind)) return false
  const q = query.trim().toLowerCase()
  if (!q) return true
  return [row.fileName, row.party, row.sentBy, row.record?.no ?? ""].some(
    (text) => text.toLowerCase().includes(q)
  )
}
