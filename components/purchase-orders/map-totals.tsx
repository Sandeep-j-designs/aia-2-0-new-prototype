"use client"

import { cn } from "@/lib/utils"
import {
  plural,
  shortINR,
  type MapHighlight,
  type Total,
} from "@/lib/purchase-orders/pipeline"

/**
 * The four totals over the Purchases Map (P2P PRD, "Linkage dashboard"):
 * open orders, pending receipt, received not billed, billed unpaid, each
 * with its count, its value and what makes it urgent. Picking one lights
 * its documents on the map; picking it again clears the highlight.
 */
export function MapTotals({
  totals,
  value,
  onChange,
}: {
  totals: Total[]
  value: MapHighlight
  onChange: (next: MapHighlight) => void
}) {
  return (
    <div
      role="group"
      aria-label="Totals"
      className="grid grid-cols-4 overflow-hidden rounded-lg border bg-background"
    >
      {totals.map((total, i) => {
        const on = value === total.key
        return (
          <button
            key={total.key}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? "all" : total.key)}
            className={cn(
              "flex min-w-0 flex-col gap-0.5 px-4 py-2 text-left outline-none hover:bg-hover-layer focus-visible:shadow-focus-ring",
              i > 0 && "border-l",
              on &&
                "bg-selected shadow-[inset_0_-2px_0_var(--aia-border-selected)] hover:bg-(--aia-background-selected-hovered)"
            )}
          >
            <span
              className={cn(
                "truncate text-body-small",
                on ? "text-(--aia-text-selected)" : "text-label"
              )}
            >
              {total.label}
            </span>
            <span className="flex min-w-0 items-baseline gap-2">
              <span className="shrink-0 text-metric-small text-foreground tabular-nums">
                {shortINR(total.value)}
              </span>
              <span className="truncate text-body-small text-label tabular-nums">
                {plural(total.count, total.noun)}
                {total.age && (
                  <>
                    {" · "}
                    <span
                      className={
                        total.age.tone === "over"
                          ? "text-(--aia-text-danger)"
                          : "text-(--aia-text-warning)"
                      }
                    >
                      {total.age.text}
                    </span>
                  </>
                )}
              </span>
            </span>
          </button>
        )
      })}
    </div>
  )
}
