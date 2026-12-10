"use client"

import * as React from "react"

import { neoStateFor, type NeoState } from "@/lib/neo/mark-state"
import type { NeoRuntime } from "./use-neo-runtime"

/** How long the outside marks (launcher, panel header) show how a run ended. */
const ENDED_FOR = 8000

/**
 * Neo's state for the marks outside the thread: the run going now, or for a
 * few seconds after, how the last one ended. Then back to idle.
 */
export function useNeoMarkState(neo: NeoRuntime | null | undefined): NeoState {
  const busy = neo?.busy
  // runs are newest first
  const last = neo?.runs[0]
  // an open question or sign-off in the run going now
  const live =
    !!busy &&
    !!neo?.messages.some(
      (m) =>
        m.runId === busy &&
        ((m.ask && !m.ask.answer) || (m.actions?.length && !m.chosen))
    )
  const step = React.useMemo(() => {
    if (!busy || !neo) return undefined
    for (let i = neo.messages.length - 1; i >= 0; i--) {
      const m = neo.messages[i]
      if (m.runId !== busy) continue
      const s = m.steps?.findLast((s) => s.status === "running")
      if (s) return s
      if (m.steps?.length) return undefined
    }
  }, [busy, neo])

  const state = neoStateFor({
    running: !!busy,
    paused: neo?.paused,
    waiting: live,
    status: busy ? neo?.runs.find((r) => r.id === busy)?.status : last?.status,
    step,
  })

  // An ended run shows for a few seconds, then Neo goes back to idle.
  const ended = !busy && state !== "idle"
  const key = `${last?.id}:${last?.status}`
  const [settled, setSettled] = React.useState<string | null>(null)
  React.useEffect(() => {
    if (!ended) return
    const t = setTimeout(() => setSettled(key), ENDED_FOR)
    return () => clearTimeout(t)
  }, [ended, key])

  return ended && settled === key ? "idle" : state
}
