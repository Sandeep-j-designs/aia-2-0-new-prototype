"use client"

import { format } from "date-fns"

import { cn } from "@/lib/utils"
import type { PurchaseBill } from "@/lib/purchases/bills"
import {
  processingStatus,
  type FilterId,
  type Filters,
  type Sort,
  type UploadColumnId,
} from "@/lib/purchases/table"
import {
  ACTIONS_WIDTH,
  SELECT_WIDTH,
  type Sizes,
} from "@/lib/table/column-sizing"
import { FileTextIcon } from "@/components/icons"
import type { ColumnWidths } from "@/components/table/use-column-widths"
import { ProcessingCell } from "./statuses"
import {
  ActionsCell,
  ActionsHeader,
  cell,
  HeaderCell,
  rowBackground,
  secondary,
  SelectAllCell,
  SelectCell,
  SkeletonRows,
  type RowAction,
} from "./table-parts"
import { rowsEnter } from "./list-tabs"
import { gridCellProps, type GridKeyboard } from "./use-grid-keyboard"

/** The production Bill uploads columns: File, Size, Uploaded at, Processing status. */
const COLUMNS: {
  id: UploadColumnId
  label: string
  filter?: FilterId
  /** Min fits the full header (label, sort arrow, funnel). */
  size: { min: number; preferred: number; max: number }
}[] = [
  { id: "file", label: "File", size: { min: 160, preferred: 420, max: 720 } },
  { id: "size", label: "Size", size: { min: 96, preferred: 120, max: 200 } },
  {
    id: "uploadedAt",
    label: "Uploaded at",
    filter: "uploadedAt",
    size: { min: 160, preferred: 160, max: 260 },
  },
  {
    id: "processing",
    label: "Processing status",
    filter: "processing",
    size: { min: 184, preferred: 184, max: 300 },
  },
]

/** Bill uploads' columns, left to right, and their sizes for the shared rules. */
export const UPLOAD_COLUMN_IDS = COLUMNS.map((c) => c.id)
export const UPLOAD_SIZES: Sizes = Object.fromEntries(
  COLUMNS.map((c) => [c.id, c.size])
)

/** 131.5 KB, 1.9 MB. */
function fileSize(kb: number) {
  const one = (n: number) =>
    n.toLocaleString("en-IN", { maximumFractionDigits: 1 })
  return kb >= 1024 ? `${one(kb / 1024)} MB` : `${one(kb)} KB`
}

/**
 * Bill uploads: the files themselves, and what became of each one. A file
 * is only ever downloaded from here; the voucher read from it lives in the
 * bills tabs.
 */
export function UploadsTable({
  loading,
  rows,
  sort,
  onSort,
  filters,
  onFiltersChange,
  selected,
  onSelect,
  grid,
  sizing,
  actionsFor,
  onDownload,
  empty,
}: {
  /** Skeleton rows just after a tab switch. */
  loading?: boolean
  rows: PurchaseBill[]
  sort: Sort
  onSort: (id: UploadColumnId) => void
  filters: Filters
  onFiltersChange: (filters: Filters) => void
  selected: Set<string>
  onSelect: (ids: string[], on: boolean) => void
  grid?: GridKeyboard
  sizing: ColumnWidths
  actionsFor: (bill: PurchaseBill) => RowAction[]
  onDownload: (bill: PurchaseBill) => void
  empty: React.ReactNode
}) {
  const { widths } = sizing
  // Exactly the columns' widths: the last column takes any slack, a wider
  // layout scrolls (the table standard).
  const width =
    SELECT_WIDTH +
    ACTIONS_WIDTH +
    COLUMNS.reduce((sum, column) => sum + widths[column.id], 0)
  return (
    <table
      className="table-fixed border-separate border-spacing-0 bg-background"
      style={{ width }}
    >
      <colgroup>
        <col style={{ width: SELECT_WIDTH }} />
        {COLUMNS.map((column) => (
          <col key={column.id} style={{ width: widths[column.id] }} />
        ))}
        <col style={{ width: ACTIONS_WIDTH }} />
      </colgroup>
      <thead className="sticky top-0 z-(--aia-layer-sticky)">
        <tr className="h-row-header bg-table-header">
          <SelectAllCell
            ids={rows.map((bill) => bill.id)}
            selected={selected}
            onChange={onSelect}
          />
          {COLUMNS.map((column, index) => (
            <HeaderCell
              key={column.id}
              label={column.label}
              resize={sizing.handle(column.id, index)}
              sortId={column.id}
              sort={sort}
              onSort={() => onSort(column.id)}
              filter={column.filter}
              filters={filters}
              onFiltersChange={onFiltersChange}
            />
          ))}
          <ActionsHeader />
        </tr>
      </thead>
      {loading ? (
        <tbody>
          <SkeletonRows columns={COLUMNS.length} />
        </tbody>
      ) : (
        <tbody className={rowsEnter}>
          {rows.map((bill, row) => {
            const at = (col: number) => gridCellProps(grid, row, col)
            const isSelected = selected.has(bill.id)
            const background = rowBackground({
              selected: isSelected,
              openable: false,
            })
            return (
              <tr
                key={bill.id}
                className={cn("group/row h-row text-body-medium", background)}
              >
                <SelectCell
                  label={`Select ${bill.file?.name}`}
                  checked={isSelected}
                  onChange={(on) => onSelect([bill.id], on)}
                  className={background}
                />
                <td {...at(0)} className={cell}>
                  {bill.file && (
                    <button
                      type="button"
                      onClick={() => onDownload(bill)}
                      title={`Download ${bill.file.name}`}
                      className="flex max-w-full min-w-0 items-center gap-2 rounded-sm text-(--aia-link) outline-none hover:underline focus-visible:shadow-focus-ring"
                    >
                      <FileTextIcon className="size-4 shrink-0 text-(--aia-icon-brand)" />
                      <span className="truncate">{bill.file.name}</span>
                    </button>
                  )}
                </td>
                <td {...at(1)} className={cn(cell, secondary, "tabular-nums")}>
                  {bill.file && fileSize(bill.file.sizeKb)}
                </td>
                <td {...at(2)} className={cn(cell, secondary)}>
                  {format(bill.receivedAt, "d MMM yyyy")}
                </td>
                <td {...at(3)} className={cell}>
                  <ProcessingCell status={processingStatus(bill)} />
                </td>
                <ActionsCell
                  label={`Actions for ${bill.file?.name}`}
                  actions={actionsFor(bill)}
                  className={background}
                />
              </tr>
            )
          })}
          {rows.length === 0 && (
            <tr>
              <td colSpan={COLUMNS.length + 2} className="h-80">
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      )}
    </table>
  )
}
