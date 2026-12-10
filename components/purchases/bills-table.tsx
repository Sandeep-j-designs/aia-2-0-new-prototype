"use client"

import * as React from "react"
import { format } from "date-fns"

import { cn } from "@/lib/utils"
import { vendors } from "@/lib/purchase-voucher/masters"
import { vendorName, type PurchaseBill } from "@/lib/purchases/bills"
import {
  ACTIONS_WIDTH,
  reviewState,
  SELECT_WIDTH,
  type Column,
  type Filters,
  type Sort,
} from "@/lib/purchases/table"
import {
  CheckIcon,
  ChevronDownIcon,
  PaperclipIcon,
  PencilIcon,
  XIcon,
} from "@/components/icons"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { ColumnSizing } from "./use-column-layout"
import { gridCellProps, type GridKeyboard } from "./use-grid-keyboard"
import { DotLabel, PAYMENT, ReviewCell, SyncCell } from "./statuses"
import { rowsEnter } from "./list-tabs"
import {
  ActionsCell,
  Amount,
  ActionsHeader,
  cell,
  HeaderCell,
  Person,
  rowBackground,
  SelectAllCell,
  SelectCell,
  secondary,
  SkeletonRows,
  type RowAction,
} from "./table-parts"

const date = (value?: Date) => (value ? format(value, "dd-MM-yyyy") : "—")

export function BillsTable({
  loading,
  enterKey,
  rows,
  sizing,
  sort,
  onSort,
  filters,
  onFiltersChange,
  selected,
  onSelect,
  grid,
  actionsFor,
  onOpen,
  onEdit,
  activeId,
  empty,
}: {
  /** Skeleton rows in place of the real ones, just after a tab switch. */
  loading?: boolean
  /** Changes with the tab, so the real rows settle in once per switch. */
  enterKey?: string
  rows: PurchaseBill[]
  sizing: ColumnSizing
  sort: Sort
  onSort: (id: Column["id"]) => void
  filters: Filters
  onFiltersChange: (filters: Filters) => void
  selected: Set<string>
  onSelect: (ids: string[], on: boolean) => void
  /** Cell cursor and range from the keyboard. */
  grid?: GridKeyboard
  actionsFor: (bill: PurchaseBill) => RowAction[]
  onOpen: (bill: PurchaseBill) => void
  onEdit: (bill: PurchaseBill, patch: Partial<PurchaseBill>) => void
  /** The bill open in the record panel: its row stays lit. */
  activeId?: string
  empty: React.ReactNode
}) {
  const { columns, widths } = sizing
  // Exactly the columns' widths. They always meet the scroller's edge (an
  // elastic column takes any slack); a wider layout scrolls.
  const width =
    SELECT_WIDTH +
    ACTIONS_WIDTH +
    columns.reduce((sum, column) => sum + widths[column.id], 0)
  return (
    <table
      className="table-fixed border-separate border-spacing-0 bg-background"
      style={{ width }}
    >
      <colgroup>
        <col style={{ width: SELECT_WIDTH }} />
        {columns.map((column) => (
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
          {columns.map((column, index) => (
            <HeaderCell
              key={column.id}
              label={column.label}
              resize={sizing.handle(column.id, index)}
              align={column.align}
              sortId={column.id}
              sort={sort}
              onSort={column.sortable ? () => onSort(column.id) : undefined}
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
          <SkeletonRows
            columns={columns.length}
            align={columns.map((column) => column.align)}
          />
        </tbody>
      ) : (
        <tbody key={enterKey} className={rowsEnter}>
          {rows.map((bill, rowIndex) => (
            <BillRow
              key={bill.id}
              bill={bill}
              columns={columns}
              selected={selected.has(bill.id)}
              active={bill.id === activeId}
              gridRow={(col) => gridCellProps(grid, rowIndex, col)}
              onEditDone={grid?.refocus}
              onSelect={(on) => onSelect([bill.id], on)}
              actions={actionsFor(bill)}
              onOpen={() => onOpen(bill)}
              onEdit={(patch) => onEdit(bill, patch)}
            />
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={columns.length + 2} className="h-80">
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      )}
    </table>
  )
}

function BillRow({
  bill,
  columns,
  selected,
  active,
  gridRow,
  onEditDone,
  onSelect,
  actions,
  onOpen,
  onEdit,
}: {
  bill: PurchaseBill
  columns: Column[]
  selected: boolean
  active: boolean
  gridRow: (col: number) => React.ComponentProps<"td">
  /** An inline edit finished: hand the keyboard back to the grid. */
  onEditDone?: () => void
  onSelect: (on: boolean) => void
  actions: RowAction[]
  onOpen: () => void
  onEdit: (patch: Partial<PurchaseBill>) => void
}) {
  const openable = bill.status !== "extracting"
  const editable = bill.status === "approved" || bill.status === "review"
  const background = rowBackground({ selected: selected || active, openable })
  function render(column: Column) {
    switch (column.id) {
      case "voucherDate":
        return bill.voucherDate ? (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation()
              onOpen()
            }}
            className="rounded-sm text-(--aia-link) outline-none hover:underline focus-visible:shadow-focus-ring"
          >
            {date(bill.voucherDate)}
          </button>
        ) : (
          <Muted />
        )
      case "voucherNo":
        return (
          <InlineText
            value={bill.voucherNo}
            label="voucher no."
            editable={editable}
            onDone={onEditDone}
            onSave={(voucherNo) => onEdit({ voucherNo })}
          />
        )
      case "invoiceNo":
        return (
          <InlineText
            value={bill.invoiceNo}
            label="supplier invoice no."
            editable={editable}
            onDone={onEditDone}
            onSave={(invoiceNo) => onEdit({ invoiceNo })}
          />
        )
      case "vendor":
        return (
          <VendorPicker
            vendorId={bill.vendorId}
            editable={editable}
            onChange={(vendorId) => onEdit({ vendorId })}
            onDone={onEditDone}
            fallback={
              bill.status === "extracting"
                ? bill.file?.name
                : bill.voucher.newVendor?.name
            }
          />
        )
      case "billDate":
        return date(bill.billDate)
      case "dueDate":
        return date(bill.dueDate)
      case "amount":
        return bill.amount ? <Amount value={bill.amount} /> : <Muted />
      case "payment":
        return (
          <DotLabel tone={PAYMENT[bill.paymentStatus].tone}>
            {PAYMENT[bill.paymentStatus].label}
          </DotLabel>
        )
      case "attachments":
        return bill.attachments ? (
          <span className="flex items-center gap-1 text-label">
            <PaperclipIcon className="size-3.5 text-icon" />
            {bill.attachments}
          </span>
        ) : (
          <Muted />
        )
      case "lastEditedBy":
        return <Person name={bill.lastEditedBy} />
      case "lastEditedAt":
        return <span className="text-label">{date(bill.lastEditedAt)}</span>
      case "sync":
        return <SyncCell status={bill.syncStatus} reason={bill.syncError} />
      case "status":
        return <ReviewCell state={reviewState(bill)} />
    }
  }

  return (
    <tr
      aria-current={active || undefined}
      className={cn(
        "group/row h-row text-body-medium",
        background,
        openable && "cursor-pointer"
      )}
      onClick={openable ? onOpen : undefined}
    >
      <SelectCell
        label={`Select ${bill.voucherNo || bill.file?.name}`}
        checked={selected}
        onChange={onSelect}
        // The open row's brand edge, as AIA 2.0 marks it.
        className={cn(
          background,
          active && "shadow-[inset_3px_0_0_var(--color-primary)]"
        )}
      />
      {columns.map((column, col) => (
        <td
          key={column.id}
          {...gridRow(col)}
          className={cn(
            cell,
            "truncate",
            column.align === "end" && "text-right tabular-nums",
            column.secondary && secondary
          )}
          onPointerEnter={showFullText}
        >
          {render(column)}
        </td>
      ))}
      <ActionsCell
        label={`Actions for ${bill.voucherNo || bill.file?.name}`}
        actions={actions}
        className={background}
      />
    </tr>
  )
}

/**
 * A cut-off cell shows its whole text on hover. Checked when the pointer
 * arrives, so it follows column resizes without measuring every cell.
 */
function showFullText(event: React.PointerEvent<HTMLTableCellElement>) {
  const td = event.currentTarget
  const clipped = [td, ...td.querySelectorAll<HTMLElement>(".truncate")].find(
    (element) => element.scrollWidth > element.clientWidth
  )
  if (clipped) td.title = clipped.textContent?.trim() ?? ""
  else td.removeAttribute("title")
}

function Muted() {
  return <span className="text-muted-foreground">—</span>
}

/** The frame's pencil: click to edit the value in its cell. */
function InlineText({
  value,
  label,
  editable,
  onSave,
  onDone,
}: {
  value: string
  label: string
  editable: boolean
  onSave: (value: string) => void
  onDone?: () => void
}) {
  const [editing, setEditingState] = React.useState(false)
  const [draft, setDraft] = React.useState(value)
  // Leaving the edit hands the keyboard back; the input it had is gone.
  const setEditing = (on: boolean) => {
    setEditingState(on)
    if (!on) requestAnimationFrame(() => onDone?.())
  }

  if (editing)
    return (
      <span
        className="-mx-1 flex items-center gap-1"
        onClick={(event) => event.stopPropagation()}
      >
        <input
          autoFocus
          aria-label={`Edit ${label}`}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onFocus={(event) => event.target.select()}
          onBlur={(event) => {
            // Clicking away saves, as a spreadsheet does; Save/Cancel are inside.
            if (
              event.currentTarget.parentElement?.contains(event.relatedTarget)
            )
              return
            if (draft.trim() && draft.trim() !== value) onSave(draft.trim())
            setEditingState(false)
          }}
          onKeyDown={(event) => {
            event.stopPropagation()
            if (event.key === "Enter" && draft.trim()) {
              onSave(draft.trim())
              setEditing(false)
            }
            if (event.key === "Escape") setEditing(false)
          }}
          className="h-7 min-w-0 flex-1 rounded-sm border border-ring bg-background px-1 shadow-focus-field outline-none"
        />
        <button
          type="button"
          aria-label="Save"
          disabled={!draft.trim()}
          onClick={() => {
            onSave(draft.trim())
            setEditing(false)
          }}
          className="flex size-6 items-center justify-center rounded-sm hover:bg-hover disabled:opacity-(--aia-opacity-disabled)"
        >
          <CheckIcon className="size-3.5" />
        </button>
        <button
          type="button"
          aria-label="Cancel"
          onClick={() => setEditing(false)}
          className="flex size-6 items-center justify-center rounded-sm hover:bg-hover"
        >
          <XIcon className="size-3.5" />
        </button>
      </span>
    )

  return (
    <span className="flex items-center gap-1">
      <span className="min-w-0 flex-1 truncate" title={value}>
        {value || <Muted />}
      </span>
      {editable && (
        <button
          type="button"
          aria-label={`Edit ${label}`}
          onClick={(event) => {
            event.stopPropagation()
            setDraft(value)
            setEditing(true)
          }}
          className="flex size-4 shrink-0 items-center justify-center rounded-xs outline-none hover:bg-hover focus-visible:shadow-focus-ring"
        >
          <PencilIcon className="size-3 text-(--aia-icon-subtlest)" />
        </button>
      )}
    </span>
  )
}

/** The frame's chevron: change the vendor without opening the bill. */
function VendorPicker({
  vendorId,
  editable,
  onChange,
  fallback,
  onDone,
}: {
  vendorId: string
  editable: boolean
  onChange: (vendorId: string) => void
  fallback?: string
  onDone?: () => void
}) {
  const name = vendorName(vendorId)
  if (!editable)
    return (
      <span className={cn("truncate", !name && "text-muted-foreground")}>
        {name || fallback || "—"}
      </span>
    )
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          onClick={(event) => event.stopPropagation()}
          className="-mx-1 flex w-[calc(100%+0.5rem)] items-center gap-1 rounded-sm px-1 py-0.5 text-left outline-none hover:bg-hover focus-visible:shadow-focus-ring aria-expanded:bg-hover"
        >
          <span className="min-w-0 flex-1 truncate">{name}</span>
          <ChevronDownIcon className="size-4 shrink-0 text-icon" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="max-h-72 w-(--radix-dropdown-menu-trigger-width) min-w-56"
        onClick={(event) => event.stopPropagation()}
        // Closing hands the keyboard back to the grid, not the trigger.
        onCloseAutoFocus={(event) => {
          if (!onDone) return
          event.preventDefault()
          onDone()
        }}
      >
        <DropdownMenuRadioGroup value={vendorId} onValueChange={onChange}>
          {vendors.map((vendor) => (
            <DropdownMenuRadioItem key={vendor.value} value={vendor.value}>
              {vendor.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
