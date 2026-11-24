"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { formatINR } from "@/lib/format"
import {
  isActive,
  type FilterId,
  type Filters,
  type Sort,
} from "@/lib/purchases/table"
import {
  ArrowDownIcon,
  ArrowDownUpIcon,
  ArrowUpIcon,
  EllipsisVerticalIcon,
  FilterIcon,
} from "@/components/icons"
import { Checkbox } from "@/components/ui/checkbox"
import { Skeleton } from "@/components/ui/skeleton"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { FilterContent, FILTER_LABEL } from "./filters/filter-contents"

export const cell =
  "border-r border-b px-cell data-grid-range:bg-selected data-grid-cursor:shadow-[inset_0_0_0_2px_var(--aia-border-focused)]"
export const pinnedLeft = "sticky left-0 z-[1]"
export const actionsCell =
  "sticky right-0 z-[1] border-b border-l px-cell shadow-none"

/** Pinned cells paint their own background, so they follow the row's. */
export function rowBackground({
  selected,
  openable,
}: {
  selected: boolean
  openable: boolean
}) {
  return cn(
    // Selected and open rows share the record panel's Mist ground, so the
    // open row reads as part of the panel beside it.
    selected ? "bg-(--aia-elevation-surface-ground)" : "bg-background",
    // hover: tints the row itself (group-hover only reaches its children, so
    // the middle cells stayed white); group-hover: tints the pinned cells.
    openable &&
      !selected &&
      "hover:bg-(--aia-background-table-row-hovered) group-hover/row:bg-(--aia-background-table-row-hovered)"
  )
}

export function SelectAllCell({
  ids,
  selected,
  onChange,
}: {
  ids: string[]
  selected: Set<string>
  onChange: (ids: string[], on: boolean) => void
}) {
  const count = ids.filter((id) => selected.has(id)).length
  return (
    <th className={cn(cell, pinnedLeft, "bg-table-header")}>
      <span className="flex justify-center">
        <Checkbox
          aria-label="Select all bills on this page"
          disabled={ids.length === 0}
          checked={
            count > 0 && count === ids.length
              ? true
              : count > 0
                ? "indeterminate"
                : false
          }
          onCheckedChange={(on) => onChange(ids, on === true)}
        />
      </span>
    </th>
  )
}

export function SelectCell({
  label,
  checked,
  onChange,
  className,
}: {
  label: string
  checked: boolean
  onChange: (on: boolean) => void
  className?: string
}) {
  return (
    <td
      className={cn(cell, pinnedLeft, className)}
      onClick={(event) => event.stopPropagation()}
    >
      <span className="flex justify-center">
        <Checkbox
          aria-label={label}
          checked={checked}
          onCheckedChange={(on) => onChange(on === true)}
        />
      </span>
    </td>
  )
}

// Header marks are 12px icons beside 12px label text, so they take the icon
// library's 12px stroke: 1px (AIA - Icons Guidelines, Construction).
const HEADER_STROKE = 1

/**
 * Label, then the sort arrow and filter funnel the frame draws. The sorted
 * column shows one brand arrow pointing the way it's sorted; the others show
 * a grey up-down pair. The funnel opens the same control as the
 * toolbar and shows brand while it's in use.
 */
export function HeaderCell({
  label,
  align,
  sortId,
  sort,
  onSort,
  filter,
  filters,
  onFiltersChange,
  resize,
}: {
  label: string
  align?: "end"
  sortId?: string
  /** Any table's sort: only the id and direction are read. */
  sort?: (Pick<NonNullable<Sort>, "direction"> & { id: string }) | null
  onSort?: () => void
  filter?: FilterId
  filters?: Filters
  onFiltersChange?: (filters: Filters) => void
  resize?: ResizeHandleProps
}) {
  const [open, setOpen] = React.useState(false)
  const sorted = sortId !== undefined && sort?.id === sortId ? sort : null
  const filtered = filter && filters ? isActive(filters, filter) : false
  return (
    <th
      className={cn(cell, "relative font-normal")}
      aria-sort={
        sorted
          ? sorted.direction === "asc"
            ? "ascending"
            : "descending"
          : undefined
      }
    >
      <span
        className={cn(
          "flex items-center gap-0.5 text-body-small text-muted-foreground",
          align === "end" && "justify-end"
        )}
      >
        {onSort ? (
          <button
            type="button"
            onClick={onSort}
            className={cn(
              "flex min-w-0 items-center gap-1 rounded-sm outline-none hover:text-foreground focus-visible:shadow-focus-ring",
              align !== "end" && "flex-1",
              sorted && "text-foreground"
            )}
          >
            <span className="truncate text-left">{label}</span>
            {sorted?.direction === "asc" ? (
              <ArrowUpIcon
                aria-hidden
                strokeWidth={HEADER_STROKE}
                className="size-3 shrink-0 text-(--aia-icon-brand)"
              />
            ) : sorted ? (
              <ArrowDownIcon
                aria-hidden
                strokeWidth={HEADER_STROKE}
                className="size-3 shrink-0 text-(--aia-icon-brand)"
              />
            ) : (
              <ArrowDownUpIcon
                aria-hidden
                strokeWidth={HEADER_STROKE}
                className="size-3 shrink-0 text-icon"
              />
            )}
          </button>
        ) : (
          <span
            className={cn("truncate text-left", align !== "end" && "flex-1")}
          >
            {label}
          </span>
        )}
        {filter && filters && onFiltersChange && (
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label={`Filter by ${FILTER_LABEL[filter].toLowerCase()}`}
                className={cn(
                  "-mr-0.5 flex size-4 shrink-0 items-center justify-center rounded-xs outline-none hover:bg-hover focus-visible:shadow-focus-ring",
                  filtered && "bg-selected"
                )}
              >
                <FilterIcon
                  strokeWidth={HEADER_STROKE}
                  className={cn(
                    "size-3",
                    filtered
                      ? "fill-(--aia-icon-brand) text-(--aia-icon-brand)"
                      : "text-icon"
                  )}
                />
              </button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-auto">
              <FilterContent
                id={filter}
                filters={filters}
                onChange={onFiltersChange}
                onDone={() => setOpen(false)}
              />
            </PopoverContent>
          </Popover>
        )}
      </span>
      {resize && <ResizeHandle {...resize} />}
    </th>
  )
}

type ResizeHandleProps = {
  id: string
  width: number
  size: { min: number; preferred: number; max: number }
  /** The last column's handle sits inside its edge, not past it. */
  last: boolean
  active: boolean
  onStart: (event: React.PointerEvent) => void
  onSet: (width: number) => void
  onReset: () => void
}

/**
 * Over the column's right border: drag, or focus it and use the arrow keys
 * (10px, Shift 40px, Home/End for the limits). Double-click or Enter puts the
 * column back to its standard width. A 2px brand line shows while it's
 * hovered, focused or dragged.
 */
function ResizeHandle({
  id,
  width,
  size,
  last,
  active,
  onStart,
  onSet,
  onReset,
}: ResizeHandleProps) {
  return (
    <span
      role="separator"
      aria-orientation="vertical"
      aria-label={`Resize ${id}`}
      tabIndex={0}
      aria-valuemin={size.min}
      aria-valuemax={size.max}
      aria-valuenow={width}
      aria-valuetext={`${width} pixels`}
      title={`${width} px · Drag or use arrow keys to resize. Double-click or Enter to reset.`}
      onPointerDown={onStart}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={onReset}
      onKeyDown={(event) => {
        const step = event.shiftKey ? 40 : 10
        const next =
          event.key === "ArrowRight"
            ? width + step
            : event.key === "ArrowLeft"
              ? width - step
              : event.key === "Home"
                ? size.min
                : event.key === "End"
                  ? size.max
                  : null
        if (event.key === "Enter") {
          event.preventDefault()
          onReset()
        } else if (next !== null) {
          event.preventDefault()
          onSet(next)
        }
      }}
      className={cn(
        "group/resize absolute top-0 z-[2] flex h-full w-2.5 cursor-col-resize touch-none justify-center outline-none",
        last ? "right-0" : "-right-[5px]"
      )}
    >
      <span
        className={cn(
          "w-0.5 transition-colors duration-(--aia-motion-duration-short) group-hover/resize:bg-(--aia-border-brand-bold) group-focus-visible/resize:bg-(--aia-border-brand-bold)",
          active ? "bg-(--aia-border-brand-bold)" : "bg-transparent"
        )}
      />
    </span>
  )
}

export type RowAction = {
  label: string
  onSelect: () => void
  destructive?: boolean
}

export function ActionsCell({
  label,
  actions,
  className,
}: {
  label: string
  actions: RowAction[]
  className?: string
}) {
  const safe = actions.filter((a) => !a.destructive)
  const risky = actions.filter((a) => a.destructive)
  return (
    <td
      className={cn(actionsCell, className)}
      onClick={(event) => event.stopPropagation()}
    >
      <span className="flex justify-center">
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={label}
              className="flex size-7 items-center justify-center rounded-md outline-none hover:bg-hover focus-visible:shadow-focus-ring aria-expanded:bg-hover"
            >
              <EllipsisVerticalIcon className="size-4 text-icon" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-44">
            {safe.length > 0 && (
              <DropdownMenuGroup>
                {safe.map((action) => (
                  <DropdownMenuItem
                    key={action.label}
                    onSelect={action.onSelect}
                  >
                    {action.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
            )}
            {safe.length > 0 && risky.length > 0 && <DropdownMenuSeparator />}
            {risky.length > 0 && (
              <DropdownMenuGroup>
                {risky.map((action) => (
                  <DropdownMenuItem
                    key={action.label}
                    variant="destructive"
                    onSelect={action.onSelect}
                  >
                    {action.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </span>
    </td>
  )
}

export function ActionsHeader() {
  return (
    <th className={cn(actionsCell, "bg-table-header text-left font-normal")}>
      <span className="text-body-small text-muted-foreground">Actions</span>
    </th>
  )
}

const AVATAR: Record<string, string> = {
  Lakksith:
    "bg-(--aia-background-accent-blue-subtler) text-(--aia-text-accent-blue-bolder)",
  Harbhajan:
    "bg-(--aia-background-accent-orange-subtler) text-(--aia-text-accent-orange-bolder)",
}

export function Person({ name }: { name: string }) {
  return (
    <span className="flex items-center gap-2 text-label">
      <span
        className={cn(
          "flex size-5 shrink-0 items-center justify-center rounded-full text-label-small",
          AVATAR[name]
        )}
      >
        {name[0]}
      </span>
      <span className="truncate">{name}</span>
    </span>
  )
}

// ---------------------------------------------------------------------------
// Type hierarchy in module tables (after Mercury's tables, on Foundations
// tokens only):
//   header     body-small, subtlest       quiet labels, never bold
//   lead       body-medium, foreground    who, which document, how much
//   secondary  body-medium, subtle        dates, people, reference nos.
//   status     body-small + dot or icon   colour sits in the mark
// Paise are the amount's quietest part: same size (no figure a user must
// verify goes under 13px), subtlest colour.

/** Secondary cells: the subtle text colour on a lead-coloured row. */
export const secondary = "text-label"

/** ₹ and rupees in the row's colour, paise in subtlest. */
export function Amount({ value }: { value: number }) {
  const text = formatINR(value)
  const dot = text.lastIndexOf(".")
  return (
    <span className="tabular-nums">
      {text.slice(0, dot)}
      <span className="text-muted-foreground">{text.slice(dot)}</span>
    </span>
  )
}

/** Varied but stable bar widths, so the placeholder doesn't read as a grid. */
const barWidth = (row: number, col: number) =>
  `${48 + ((row * 7 + col * 13) % 40)}%`

/**
 * What a tab shows for a moment while it loads (Mercury's pattern): ten
 * rows of bars in the table's own columns, under the real header.
 */
export function SkeletonRows({
  columns,
  rows = 10,
  align,
}: {
  /** Data columns between the checkbox and the actions column. */
  columns: number
  rows?: number
  /** Columns whose bar sits on the right, as their figures do. */
  align?: ("end" | undefined)[]
}) {
  return Array.from({ length: rows }, (_, row) => (
    <tr key={row} aria-hidden className="h-row bg-background">
      <td className={cn(cell, pinnedLeft, "bg-background")}>
        <span className="flex justify-center">
          <Skeleton className="size-4" />
        </span>
      </td>
      {Array.from({ length: columns }, (_, col) => (
        <td key={col} className={cell}>
          <span className={cn("flex", align?.[col] === "end" && "justify-end")}>
            <Skeleton className="h-3.5" style={{ width: barWidth(row, col) }} />
          </span>
        </td>
      ))}
      <td className={cn(actionsCell, "bg-background")} />
    </tr>
  ))
}
