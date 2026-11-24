"use client"

import { XIcon } from "@/components/icons"

import { cn } from "@/lib/utils"

/**
 * The × that empties a filled dropdown or date field. It sits over the
 * trigger's chevron (a sibling, never nested in the trigger button), so the
 * field has to hide its own chevron while this is showing.
 */
export function ClearButton({
  label,
  onClear,
  className,
}: {
  /** The field's label, read as "Clear Voucher Type". */
  label: string
  onClear: () => void
  className?: string
}) {
  return (
    <button
      type="button"
      aria-label={`Clear ${label}`}
      onClick={onClear}
      // Keep focus where it is; the field takes it back after clearing.
      onPointerDown={(event) => event.preventDefault()}
      className={cn(
        "absolute top-1/2 right-2 flex size-6 -translate-y-1/2 items-center justify-center rounded-sm text-muted-foreground transition-colors outline-none hover:bg-hover hover:text-foreground focus-visible:shadow-focus-ring [&_svg]:size-4",
        className
      )}
    >
      <XIcon />
    </button>
  )
}
