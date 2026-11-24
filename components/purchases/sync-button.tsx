"use client"

import { RefreshCwIcon } from "@/components/icons"
import { useSyncDialog } from "./sync-dialog"

/** The top bar's Sync: every approved voucher not yet in Tally. */
export function SyncButton() {
  const { openSync } = useSyncDialog()
  return (
    <button
      type="button"
      onClick={() => openSync()}
      className="relative flex h-8 items-center gap-2 rounded-md border border-(--aia-border-on-bold) px-2 text-label-medium text-foreground outline-none hover:bg-hover focus-visible:shadow-focus-ring"
    >
      <RefreshCwIcon className="size-4 text-(--aia-icon-subtlest)" />
      Sync
      {/* Tally connected. */}
      <span
        aria-label="Tally connected"
        className="absolute -top-[3px] left-[66px] size-2 rounded-full bg-(--aia-icon-success) shadow-[0_0_0_2px_var(--aia-background-top-bar-start)]"
      />
    </button>
  )
}
