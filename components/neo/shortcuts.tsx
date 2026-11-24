"use client"

import * as React from "react"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Kbd } from "@/components/ui/kbd"

const KEYS: [string, string[]][] = [
  ["Open or close Neo", ["Ctrl", "J"]],
  ["New chat", ["Ctrl", "Shift", "O"]],
  ["Send", ["Enter"]],
  ["New line", ["Shift", "Enter"]],
  ["Edit your last request", ["↑"]],
  ["What Neo can do", ["/"]],
  ["Answer Neo's question", ["1–9"]],
  ["Take the main action (drafts only)", ["Ctrl", "Enter"]],
  ["Stop Neo, close a document, close Neo", ["Esc"]],
  ["This list", ["Ctrl", "/"]],
]

/**
 * Neo's keys, one press away (Ctrl /) instead of a legend under the prompt
 * box. Drawn by whichever Neo is on screen, the page or the panel.
 */
export function Shortcuts() {
  const [open, setOpen] = React.useState(false)
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "/") {
        e.preventDefault()
        setOpen((o) => !o)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Neo keyboard shortcuts</DialogTitle>
          <DialogDescription>
            Press Ctrl / to show this again.
          </DialogDescription>
        </DialogHeader>
        <ul className="divide-y divide-border">
          {KEYS.map(([what, keys]) => (
            <li
              key={what}
              className="flex items-center justify-between gap-4 py-2 text-body-medium text-foreground"
            >
              {what}
              <span className="flex flex-none gap-1">
                {keys.map((k) => (
                  <Kbd key={k}>{k}</Kbd>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  )
}
