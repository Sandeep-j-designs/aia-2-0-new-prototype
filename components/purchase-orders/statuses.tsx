import { cn } from "@/lib/utils"
import type { OrderStatus, Progress } from "@/lib/purchase-orders/orders"
import type { ReceiptStatus } from "@/lib/purchase-orders/receipt-notes"
import { DotLabel } from "@/components/purchases/statuses"

// One status per order, in plain words for what it's waiting on: Draft →
// Awaiting goods → Awaiting bill → Done, or On hold, or Closed.
// Receiving and billing keep their own columns beside it, since the chip
// says what's left, not how much (PO/SO research, rule 1). Status is dot +
// label, as every module table does; the progress columns are bars.
// Awaiting bill is amber: goods are in and the books don't show them yet.

type Tone = React.ComponentProps<typeof DotLabel>["tone"]

export const ORDER_STATUS: Record<OrderStatus, { label: string; tone: Tone }> =
  {
    draft: { label: "Draft", tone: "neutral" },
    "awaiting-goods": { label: "Awaiting goods", tone: "information" },
    "awaiting-bill": { label: "Awaiting bill", tone: "warning" },
    done: { label: "Done", tone: "success" },
    "on-hold": { label: "On hold", tone: "neutral" },
    // Both ended early; the order's banner says which.
    "short-closed": { label: "Closed", tone: "neutral" },
    cancelled: { label: "Closed", tone: "neutral" },
  }

// One "Closed" option: it stands for cancelled orders too (lib/purchase-
// orders/table.ts matches both).
export const PO_STATUS_OPTIONS = (Object.keys(ORDER_STATUS) as OrderStatus[])
  .filter((value) => value !== "cancelled")
  .map((value) => ({ value, label: ORDER_STATUS[value].label }))

export function StatusCell({ status }: { status: OrderStatus }) {
  return (
    <DotLabel tone={ORDER_STATUS[status].tone}>
      {ORDER_STATUS[status].label}
    </DotLabel>
  )
}

const WORDS = {
  received: { none: "Nothing received", full: "Fully received" },
  billed: { none: "Nothing billed", full: "Fully billed" },
}

/**
 * How much of the order, by value, has arrived or been billed: a bar that
 * fills to the share, then the percentage. The column header names the
 * measure, so the table cell is just the number; the order page's summary,
 * with no header above it, says "received" or "billed" after it.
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
  kind: "received" | "billed"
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

// Receipt notes: Awaiting bill is amber for the same reason as an order's:
// goods in, not in the books yet.
export const RECEIPT_STATUS: Record<
  ReceiptStatus,
  { label: string; tone: Tone }
> = {
  "awaiting-bill": { label: "Awaiting bill", tone: "warning" },
  "partly-billed": { label: "Partly billed", tone: "information" },
  billed: { label: "Billed", tone: "success" },
  returned: { label: "Returned", tone: "neutral" },
}

export function ReceiptStatusCell({ status }: { status: ReceiptStatus }) {
  return (
    <DotLabel tone={RECEIPT_STATUS[status].tone}>
      {RECEIPT_STATUS[status].label}
    </DotLabel>
  )
}
