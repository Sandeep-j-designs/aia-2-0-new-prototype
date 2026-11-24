import { cn } from "@/lib/utils"
import type { OrderStatus, Progress } from "@/lib/sales-orders/orders"
import { DotLabel } from "@/components/purchases/statuses"

// One status per order (Draft, Open, Closed, Cancelled), and dispatch and
// invoicing as their own columns beside it: one chip can't say "half here,
// nothing invoiced" (PO/SO research, rule 1). Status is dot + label, as every
// module table does; the two progress columns are bars, since they measure.

export const ORDER_STATUS: Record<
  OrderStatus,
  { label: string; tone: React.ComponentProps<typeof DotLabel>["tone"] }
> = {
  draft: { label: "Draft", tone: "neutral" },
  open: { label: "Open", tone: "information" },
  closed: { label: "Closed", tone: "success" },
  cancelled: { label: "Cancelled", tone: "danger" },
}

export function StatusCell({ status }: { status: OrderStatus }) {
  return (
    <DotLabel tone={ORDER_STATUS[status].tone}>
      {ORDER_STATUS[status].label}
    </DotLabel>
  )
}

const WORDS = {
  dispatched: { none: "Nothing dispatched", full: "Fully dispatched" },
  invoiced: { none: "Nothing invoiced", full: "Fully invoiced" },
}

/**
 * How much of the order, by value, has been dispatched or invoiced: a bar that
 * fills to the share, then the percentage. The column header names the
 * measure, so the table cell is just the number; the order page's summary,
 * with no header above it, says "dispatched" or "invoiced" after it.
 *
 * Part-done orders are the ones that need work, so they carry the strongest
 * ink. Nothing yet reads quiet; finished turns the bar green and the figure
 * steps back to the label colour.
 */
export function ProgressCell({
  kind,
  progress,
  percent,
  muted,
  labelled,
}: {
  kind: "dispatched" | "invoiced"
  progress: Progress
  percent: number
  /** Drafts and cancelled orders: nothing to receive, shown as a dash. */
  muted?: boolean
  /** Names the measure after the figure, where no column header does. */
  labelled?: boolean
}) {
  if (muted)
    return (
      <span
        className="text-muted-foreground"
        title={`Nothing to track until the order is open`}
      >
        —
      </span>
    )
  return (
    <span
      className="flex min-w-0 items-center gap-2 text-body-small"
      title={progress === "partial" ? `${percent}% ${kind} by value` : WORDS[kind][progress]}
    >
      <ProgressMark progress={progress} percent={percent} />
      <span
        className={cn(
          "tabular-nums",
          !labelled && "w-[4ch] text-right",
          progress === "partial"
            ? "font-semibold text-foreground"
            : progress === "full"
              ? "text-label"
              : "text-muted-foreground"
        )}
      >
        {percent}%
      </span>
      {labelled && <span className="truncate text-label">{kind}</span>}
    </span>
  )
}

export function ProgressMark({
  progress,
  percent,
  className,
}: {
  progress: Progress
  percent: number
  className?: string
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "relative h-1 w-10 shrink-0 overflow-hidden rounded-full bg-(--aia-background-neutral)",
        className
      )}
    >
      {progress !== "none" && (
        <span
          className={cn(
            "absolute inset-y-0 left-0 rounded-full",
            progress === "full"
              ? "bg-(--aia-icon-success)"
              : "bg-(--aia-background-brand-bold)"
          )}
          style={{ width: `${percent}%` }}
        />
      )}
    </span>
  )
}
