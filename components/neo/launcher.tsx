"use client"

import * as React from "react"
import { useRouter } from "next/navigation"

import { NEO_HREF, onNeoPage } from "@/lib/neo/route"
import { cn } from "@/lib/utils"
import { NeoMark } from "./neo-mark"
import { useOptionalNeo } from "./provider"
import { useNeoMarkState } from "./use-neo-mark-state"

/**
 * Neo's button in the app top bar. Registering tells the panel a launcher
 * is on screen, so the edge tab it shows on bare screens (the full-screen
 * forms) stays out of the way here.
 */
export function NeoLauncher({ className }: { className?: string }) {
  const neo = useOptionalNeo()
  const router = useRouter()
  const markState = useNeoMarkState(neo)
  const register = neo?.registerLauncher
  React.useEffect(() => register?.(), [register])
  if (!neo) return null
  // Inside Neo the button has no panel to open; it goes to the prompt box.
  const onPage = onNeoPage(neo.pathname)
  return (
    <button
      type="button"
      aria-label="Ask Neo"
      aria-pressed={onPage || neo.open}
      title="Ask Neo (Ctrl J)"
      onClick={() => {
        if (!onPage) return neo.setOpen(!neo.open)
        router.push(NEO_HREF)
        window.setTimeout(
          () => document.getElementById("neo-composer")?.focus(),
          60
        )
      }}
      className={cn(
        "flex h-8 shrink-0 items-center gap-2 rounded-md px-1.5 text-label-medium text-label outline-none hover:bg-hover focus-visible:shadow-focus-ring",
        // The bar is dark here, so on reads as the bar's raised fill.
        (onPage || neo.open) && "bg-hover text-foreground",
        className
      )}
    >
      <NeoMark className="size-5 rounded-md" state={markState} />
      <span className="hidden sm:inline">Neo</span>
      {neo.busy && <span className="sr-only">Neo is working</span>}
    </button>
  )
}
