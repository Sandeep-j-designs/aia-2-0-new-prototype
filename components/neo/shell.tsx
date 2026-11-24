"use client"

import * as React from "react"

import { onNeoPage } from "@/lib/neo/route"
import { cn } from "@/lib/utils"
import { useNeo } from "./provider"

/**
 * Makes room for the panel on wide screens. At 1440px and up the page moves
 * over and nothing is covered; below that the panel overlays, because at
 * the 1280 target the lists can't give up the panel's 384–560px and still
 * show the columns a decision is made on.
 */
export function NeoShell({ children }: { children: React.ReactNode }) {
  const neo = useNeo()
  // On Neo's own page the panel isn't drawn, so nothing needs making room.
  const open = neo.open && !onNeoPage(neo.pathname)
  // Tells page-level chrome (the toaster) that the right edge is taken.
  React.useEffect(() => {
    const root = document.documentElement
    if (open) root.dataset.neoOpen = ""
    else delete root.dataset.neoOpen
    root.style.setProperty("--neo-w", `${neo.panelWidth}px`)
  }, [open, neo.panelWidth])
  return (
    <div className={cn("min-w-0", open && "min-[1440px]:pr-(--neo-w)")}>
      {children}
    </div>
  )
}
