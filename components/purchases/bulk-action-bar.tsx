"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { findOption, type Option } from "@/lib/options"
import {
  CheckCheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  Trash2Icon,
  XIcon,
} from "@/components/icons"
import { Button } from "@/components/ui/button"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from "@/components/ui/combobox"
import { selectTriggerClassName } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { PickerSearch } from "@/components/form/combobox-field"

/**
 * The bar over the table while rows are selected, after the Voucher Desk bar
 * in AIA - Prototype (components/common/bulk-action-bar, itself the Bloocks
 * BulkActionBar), rebuilt on Foundations tokens and shadcn parts.
 *
 * Count · Select all · fields that set a value on every selected row · the
 * tab's actions · Delete · ×. Fields past `maxVisibleFields` scroll sideways,
 * one field per chevron press. Every control is the 28px small size, so the
 * bar stays one short line over the rows it acts on.
 *
 * Centred 16px off the table's bottom edge (Inbox bar decision, 24 Sep); the
 * bottom-right toasts overlap its right end rather than lift above it.
 */
export type BulkEditField = {
  key: string
  /** The field's placeholder and accessible name, e.g. "Vendor". */
  label: string
  /** The search box's noun when the label is shortened, e.g. "GST registration". */
  searchLabel?: string
  options: Option[]
  /** The value staged for every selected row. Empty until picked. */
  value?: string
  disabled?: boolean
}

export type BulkAction = {
  label: React.ReactNode
  onClick: () => void
  /** "primary" for the main action; defaults to "secondary". */
  variant?: "primary" | "secondary"
  disabled?: boolean
}

const FIELD_WIDTH = 130
const FIELD_GAP = 8

/** Whether the field strip overflows, and whether it sits at either end. */
function useScrollEdges() {
  const ref = React.useRef<HTMLDivElement>(null)
  const [edges, setEdges] = React.useState({
    overflows: false,
    atStart: true,
    atEnd: true,
  })
  const update = React.useCallback(() => {
    const node = ref.current
    if (!node) return
    const next = {
      overflows: node.scrollWidth > node.clientWidth + 1,
      atStart: node.scrollLeft <= 1,
      atEnd: node.scrollLeft + node.clientWidth >= node.scrollWidth - 1,
    }
    setEdges((prev) =>
      prev.overflows === next.overflows &&
      prev.atStart === next.atStart &&
      prev.atEnd === next.atEnd
        ? prev
        : next
    )
  }, [])
  React.useEffect(() => {
    const node = ref.current
    if (!node) return
    update()
    const observer = new ResizeObserver(update)
    observer.observe(node)
    if (node.firstElementChild) observer.observe(node.firstElementChild)
    return () => observer.disconnect()
  }, [update])
  return { ref, edges, update }
}

function Divider() {
  return <Separator orientation="vertical" className="h-5 self-center" />
}

/** A compact combobox: the field's label until a value is staged. */
function FieldPicker({
  field,
  onChange,
}: {
  field: BulkEditField
  onChange: (value: string) => void
}) {
  const selected = findOption(field.options, field.value ?? "") ?? null
  const noun = (field.searchLabel ?? field.label).toLowerCase()
  return (
    <Combobox
      items={field.options}
      value={selected}
      onValueChange={(option: Option | null) => {
        if (option) onChange(option.value)
      }}
      autoHighlight
      disabled={field.disabled}
    >
      <ComboboxTrigger
        aria-label={field.label}
        title={selected ? `${field.label}: ${selected.label}` : undefined}
        data-filled={!!selected}
        style={{ width: FIELD_WIDTH }}
        className={cn(
          selectTriggerClassName,
          "h-control-small shrink-0 px-2 data-popup-open:border-ring data-[filled=false]:text-muted-foreground"
        )}
      >
        <span className="min-w-0 flex-1 truncate text-left">
          {selected?.label ?? field.label}
        </span>
      </ComboboxTrigger>
      <ComboboxContent side="top" align="start" className="w-64 min-w-64">
        <PickerSearch placeholder={`Search ${noun}`} />
        <ComboboxEmpty>No {noun} matches.</ComboboxEmpty>
        <ComboboxList>
          {(option: Option) => (
            <ComboboxItem key={option.value} value={option}>
              <span className="min-w-0 truncate">{option.label}</span>
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}

export function BulkActionBar({
  selectedCount,
  totalCount,
  onSelectAll,
  fields = [],
  onFieldChange,
  maxVisibleFields = 3,
  actions = [],
  onDelete,
  deleteLabel = "Delete selected",
  onClearSelection,
  label = "Bulk actions",
}: {
  selectedCount: number
  /** Rows that could be selected. With onSelectAll, offers "Select all N". */
  totalCount?: number
  onSelectAll?: () => void
  fields?: BulkEditField[]
  onFieldChange?: (key: string, value: string) => void
  /** Fields visible before the strip scrolls. */
  maxVisibleFields?: number
  /** In order after the fields, e.g. a secondary and a primary action. */
  actions?: BulkAction[]
  /** Shows the delete button. Confirming is the caller's job. */
  onDelete?: () => void
  deleteLabel?: string
  /** The × — deselects everything, which dismisses the bar. */
  onClearSelection: () => void
  label?: string
}) {
  const { ref, edges, update } = useScrollEdges()
  const canSelectAll =
    !!onSelectAll && totalCount !== undefined && selectedCount < totalCount
  const hasActions = actions.length > 0 || !!onDelete
  const step = (direction: 1 | -1) =>
    ref.current?.scrollBy({
      left: direction * (FIELD_WIDTH + FIELD_GAP),
      behavior: "smooth",
    })

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-4 z-(--aia-layer-floating) flex justify-center px-4">
      <div
        role="region"
        aria-label={label}
        className="pointer-events-auto inline-flex max-w-full items-center gap-2 rounded-xl border bg-popover p-3 text-popover-foreground shadow-overlay"
      >
        <span
          aria-live="polite"
          className="shrink-0 text-label-medium font-semibold whitespace-nowrap text-muted-foreground tabular-nums"
        >
          {selectedCount} selected
        </span>
        {canSelectAll && (
          <Button variant="outline" size="sm" onClick={onSelectAll}>
            <CheckCheckIcon />
            Select all {totalCount}
          </Button>
        )}

        {fields.length > 0 && (
          <>
            <Divider />
            {edges.overflows && (
              <Button
                variant="secondary"
                size="icon-xs"
                aria-label="Scroll fields left"
                disabled={edges.atStart}
                onClick={() => step(-1)}
              >
                <ChevronLeftIcon />
              </Button>
            )}
            <div
              ref={ref}
              onScroll={update}
              style={{
                maxWidth:
                  maxVisibleFields * FIELD_WIDTH +
                  (maxVisibleFields - 1) * FIELD_GAP,
              }}
              className="min-w-0 [scrollbar-width:none] overflow-x-auto scroll-smooth [&::-webkit-scrollbar]:hidden"
            >
              <div className="flex w-max items-center gap-2">
                {fields.map((field) => (
                  <FieldPicker
                    key={field.key}
                    field={field}
                    onChange={(value) => onFieldChange?.(field.key, value)}
                  />
                ))}
              </div>
            </div>
            {edges.overflows && (
              <Button
                variant="secondary"
                size="icon-xs"
                aria-label="Scroll fields right"
                disabled={edges.atEnd}
                onClick={() => step(1)}
              >
                <ChevronRightIcon />
              </Button>
            )}
          </>
        )}

        {hasActions && (
          <>
            <Divider />
            <div className="flex shrink-0 items-center gap-2">
              {actions.map((action, index) => (
                <Button
                  key={index}
                  variant={action.variant === "primary" ? "default" : "outline"}
                  size="sm"
                  disabled={action.disabled}
                  onClick={action.onClick}
                >
                  {action.label}
                </Button>
              ))}
              {onDelete && (
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label={deleteLabel}
                  title={deleteLabel}
                  onClick={onDelete}
                  className="border-destructive text-destructive hover:bg-destructive-subtle hover:text-destructive active:bg-destructive-subtle-hover"
                >
                  <Trash2Icon />
                </Button>
              )}
            </div>
          </>
        )}

        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Clear selection"
          title="Clear selection"
          onClick={onClearSelection}
          className="shrink-0 text-muted-foreground"
        >
          <XIcon />
        </Button>
      </div>
    </div>
  )
}
