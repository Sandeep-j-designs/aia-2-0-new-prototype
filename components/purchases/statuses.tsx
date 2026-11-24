import {
  CheckCheckIcon,
  CloudAlertIcon,
  CloudCheckIcon,
  CloudIcon,
  CloudUploadIcon,
  type IconComponent,
} from "@/components/icons"
import { cn } from "@/lib/utils"
import type { PaymentStatus, SyncStatus } from "@/lib/purchases/bills"
import type { ProcessingStatus, ReviewState } from "@/lib/purchases/table"
import { Spinner } from "@/components/ui/spinner"

export type Option<T extends string = string> = { value: T; label: string }

// Sync is the AIA - Icons status/sync component: cloud icons, icon and label in
// one role (icon/* on the icon, text/* on the label): subtle until synced,
// brand once syncing or synced, danger only when the sync failed. The other states
// are dot + label, as every module table does (Figma table standard, 28 Oct).

export const SYNC: Record<
  SyncStatus,
  { icon: IconComponent; tone: string; iconTone: string; label: string }
> = {
  "not-synced": {
    icon: CloudIcon,
    tone: "text-(--aia-text-subtle)",
    iconTone: "text-(--aia-icon-subtle)",
    label: "Not synced",
  },
  syncing: {
    icon: CloudUploadIcon,
    tone: "text-(--aia-text-brand)",
    iconTone: "text-(--aia-icon-brand)",
    label: "Syncing…",
  },
  synced: {
    icon: CloudCheckIcon,
    tone: "text-(--aia-text-brand)",
    iconTone: "text-(--aia-icon-brand)",
    label: "Synced",
  },
  failed: {
    icon: CloudAlertIcon,
    tone: "text-(--aia-text-danger)",
    iconTone: "text-(--aia-icon-danger)",
    label: "Sync failed",
  },
}

export const SYNC_OPTIONS: Option<SyncStatus>[] = (
  ["not-synced", "synced", "failed"] as const
).map((value) => ({ value, label: SYNC[value].label }))

export function SyncCell({
  status,
  reason,
}: {
  status: SyncStatus
  reason?: string
}) {
  const sync = SYNC[status]
  const Icon = sync.icon
  return (
    <span
      className={cn("flex items-center gap-1.5 text-body-small", sync.tone)}
      title={status === "failed" ? reason : undefined}
    >
      <Icon
        className={cn(
          "size-4 shrink-0",
          sync.iconTone,
          status === "syncing" && "animate-pulse"
        )}
      />
      {sync.label}
    </span>
  )
}

type Tone = "information" | "warning" | "danger" | "success" | "neutral"

const DOT: Record<Tone, string> = {
  information: "bg-(--aia-icon-information)",
  warning: "bg-(--aia-icon-warning)",
  danger: "bg-(--aia-icon-danger)",
  success: "bg-(--aia-icon-success)",
  neutral: "bg-(--aia-icon-subtlest)",
}

export function DotLabel({
  tone,
  children,
}: {
  tone: Tone
  children: React.ReactNode
}) {
  return (
    <span className="flex min-w-0 items-center gap-2 text-body-small text-label">
      <span
        aria-hidden
        className={cn("size-1.5 shrink-0 rounded-full", DOT[tone])}
      />
      <span className="truncate">{children}</span>
    </span>
  )
}

export const REVIEW: Record<ReviewState, { label: string; tone: Tone }> = {
  reading: { label: "Reading…", tone: "neutral" },
  ready: { label: "To review", tone: "information" },
  duplicate: { label: "Duplicate", tone: "warning" },
  failed: { label: "Couldn't read", tone: "danger" },
}

export const REVIEW_OPTIONS: Option<ReviewState>[] = (
  ["ready", "duplicate", "failed", "reading"] as const
).map((value) => ({ value, label: REVIEW[value].label }))

export function ReviewCell({ state }: { state: ReviewState }) {
  if (state === "reading")
    return (
      <span className="flex items-center gap-2 text-body-small text-label">
        <Spinner className="size-3" />
        Reading…
      </span>
    )
  return <DotLabel tone={REVIEW[state].tone}>{REVIEW[state].label}</DotLabel>
}

export const PROCESSING: Record<ProcessingStatus, { label: string }> = {
  processing: { label: "Processing" },
  completed: { label: "Completed" },
}

export const PROCESSING_OPTIONS: Option<ProcessingStatus>[] = (
  ["completed", "processing"] as const
).map((value) => ({ value, label: PROCESSING[value].label }))

/** Production's processing pill: green with a double tick once done. */
export function ProcessingCell({ status }: { status: ProcessingStatus }) {
  const done = status === "completed"
  return (
    <span
      className={cn(
        "inline-flex h-6 max-w-full items-center gap-1.5 rounded-sm px-2 text-body-small",
        done
          ? "bg-(--aia-background-success) text-(--aia-text-success)"
          : "bg-(--aia-background-neutral) text-label"
      )}
    >
      {done ? (
        <CheckCheckIcon className="size-4 shrink-0 text-(--aia-icon-success)" />
      ) : (
        <Spinner className="size-3 shrink-0" />
      )}
      <span className="truncate">{PROCESSING[status].label}</span>
    </span>
  )
}

export const PAYMENT: Record<PaymentStatus, { label: string; tone: Tone }> = {
  unpaid: { label: "Unpaid", tone: "warning" },
  partial: { label: "Part paid", tone: "information" },
  paid: { label: "Paid", tone: "success" },
}

export const PAYMENT_OPTIONS: Option<PaymentStatus>[] = (
  ["unpaid", "partial", "paid"] as const
).map((value) => ({ value, label: PAYMENT[value].label }))

export const EDITOR_OPTIONS: Option[] = [
  { value: "Lakksith", label: "Lakksith" },
  { value: "Harbhajan", label: "Harbhajan" },
]
