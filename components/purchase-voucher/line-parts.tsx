"use client"

import * as React from "react"
import {
  CopyIcon,
  EraserIcon,
  MoreHorizontalIcon,
  PencilIcon,
  Trash2Icon,
} from "@/components/icons"
import { useWatch } from "react-hook-form"

import type { PurchaseVoucher } from "@/lib/purchase-voucher/schema"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { GstDetailsDialog } from "./dialogs/gst-details-dialog"

/** Duplicate, clear or delete one line. */
export function LineMenu({
  label,
  onDuplicate,
  onClear,
  onDelete,
}: {
  label: string
  onDuplicate: () => void
  onClear: () => void
  onDelete: () => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon" aria-label={label}>
          <MoreHorizontalIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuGroup>
          <DropdownMenuItem onSelect={onDuplicate}>
            <CopyIcon />
            Duplicate row
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onClear}>
            <EraserIcon />
            Clear row
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem variant="destructive" onSelect={onDelete}>
            <Trash2Icon />
            Delete row
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** The line's HSN/SAC, with the pencil that opens its GST details. */
export function HsnLine({
  line,
}: {
  line: `items.${number}` | `ledgers.${number}`
}) {
  const hsn = useWatch<PurchaseVoucher, `${typeof line}.hsn`>({
    name: `${line}.hsn`,
  })
  const [open, setOpen] = React.useState(false)

  return (
    <span className="flex items-center gap-1 text-body-small text-muted-foreground">
      HSN/SAC {hsn || "—"}
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        aria-label="Edit HSN or SAC code"
        onClick={() => setOpen(true)}
      >
        <PencilIcon />
      </Button>
      <GstDetailsDialog line={line} open={open} onOpenChange={setOpen} />
    </span>
  )
}

/** Row selection: which lines a bulk action applies to. */
export function useLineSelection(ids: string[]) {
  const [selected, setSelected] = React.useState<Set<string>>(() => new Set())
  // Drop ids of lines that no longer exist.
  const current = new Set(ids.filter((id) => selected.has(id)))

  return {
    selected: current,
    toggle: (id: string, on: boolean) =>
      setSelected((set) => {
        const next = new Set(set)
        if (on) next.add(id)
        else next.delete(id)
        return next
      }),
    toggleAll: (on: boolean) => setSelected(new Set(on ? ids : [])),
    clear: () => setSelected(new Set()),
  }
}

export function SelectAllCheckbox({
  total,
  selected,
  onCheckedChange,
}: {
  total: number
  selected: number
  onCheckedChange: (checked: boolean) => void
}) {
  return (
    <Checkbox
      aria-label="Select all rows"
      checked={
        selected > 0 && selected === total
          ? true
          : selected > 0
            ? "indeterminate"
            : false
      }
      onCheckedChange={(checked) => onCheckedChange(checked === true)}
    />
  )
}
