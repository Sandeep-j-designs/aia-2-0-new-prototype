"use client"

import { stores } from "@/lib/neo/bridge"
import type { NeoContext } from "@/lib/neo/types"
import { vendorName } from "@/lib/purchase-orders/orders"
import { customerName } from "@/lib/sales-orders/orders"
import { cn } from "@/lib/utils"
import { Crosshair, X } from "./icons"

const MODULE_NAME: Record<NonNullable<NeoContext["module"]>, string> = {
  purchases: "Purchases",
  "purchase-orders": "Purchase Orders",
  "receipt-notes": "Receipt Notes",
  "sales-orders": "Sales Orders",
}

/** What "this" is, in words: the record on screen, the rows ticked, the list. */
export function contextLabel(context: NeoContext) {
  const s = stores()
  if (context.itemId)
    switch (context.itemKind) {
      case "po": {
        const po = s.orders.get(context.itemId)
        return po ? `${po.poNo} · ${vendorName(po.vendorId)}` : ""
      }
      case "so": {
        const so = s.sales.get(context.itemId)
        return so ? `${so.soNo} · ${customerName(so.customerId)}` : ""
      }
      case "grn": {
        const grn = s.orders.getReceipt(context.itemId)
        return grn ? `${grn.grnNo} · ${vendorName(grn.vendorId)}` : ""
      }
      case "bill": {
        const bill = s.bills.get(context.itemId)
        return bill
          ? `${bill.voucherNo || bill.file?.name} · ${vendorName(bill.vendorId)}`
          : ""
      }
    }
  if (context.selectedIds.length)
    return `${context.selectedIds.length} selected row${context.selectedIds.length === 1 ? "" : "s"}`
  return context.module ? MODULE_NAME[context.module] : ""
}

/**
 * What "this" means right now. Neo reads the screen, and says so — the chip
 * is the difference between an agent that guesses and one that is pointing
 * at the same record you are. × detaches it, for a question about
 * something else.
 */
export function ContextChip({
  context,
  onClear,
  locked,
  className,
}: {
  context: NeoContext
  onClear: () => void
  locked?: boolean
  className?: string
}) {
  const label = contextLabel(context)
  if (!label) return null
  return (
    <span
      className={cn(
        "flex h-7 min-w-0 items-center gap-1.5 rounded-full border border-border bg-background pr-1 pl-2.5 text-body-small text-subtle",
        className
      )}
      title={label}
    >
      <Crosshair className="size-3 flex-none" aria-hidden />
      <span className="sr-only">{locked ? "Working on" : "Looking at"}</span>
      <span className="truncate text-label-small text-foreground">{label}</span>
      <button
        type="button"
        aria-label="Stop using this as context"
        disabled={locked}
        onClick={onClear}
        className="grid size-5 flex-none place-items-center rounded-full text-subtle outline-none hover:bg-hover hover:text-foreground focus-visible:shadow-focus-ring disabled:opacity-(--aia-opacity-disabled)"
      >
        <X className="size-3" />
      </button>
    </span>
  )
}
