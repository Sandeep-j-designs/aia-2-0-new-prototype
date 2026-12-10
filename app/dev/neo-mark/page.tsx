"use client"

import * as React from "react"
import { useSearchParams } from "next/navigation"

import { NeoMark } from "@/components/neo/neo-mark"
import { NEO_STATES, type NeoState } from "@/lib/neo/mark-state"

/** When each state happens, for the gallery's captions. */
const WHEN: Record<NeoState, string> = {
  idle: "Nothing happening",
  greet: "Arrives, or is clicked",
  listening: "Prompt box focused, empty",
  typing: "You're typing",
  draft: "A draft sits unsent",
  thinking: "Reasoning",
  reading: "Reading a document or record",
  checking: "Checking or matching",
  drafting: "Preparing a record",
  syncing: "Syncing to Tally",
  "needs-you": "Waiting on your answer",
  paused: "You paused the run",
  done: "Run done",
  partial: "Partly done",
  failed: "Run failed",
  stopped: "You stopped it",
  undone: "After Undo",
}

const GROUPS: { title: string; states: NeoState[] }[] = [
  {
    title: "Around the prompt box",
    states: ["idle", "greet", "listening", "typing", "draft"],
  },
  {
    title: "On a run",
    states: [
      "thinking",
      "reading",
      "checking",
      "drafting",
      "syncing",
      "needs-you",
      "paused",
    ],
  },
  {
    title: "How a run ended",
    states: ["done", "partial", "failed", "stopped", "undone"],
  },
]

/** A run, start to finish, to watch the hand-offs. */
const RUN: [NeoState, number][] = [
  ["listening", 1600],
  ["typing", 2200],
  ["thinking", 2400],
  ["reading", 3200],
  ["checking", 3000],
  ["needs-you", 2600],
  ["drafting", 2600],
  ["syncing", 2400],
  ["done", 2600],
  ["idle", 1800],
]

/** Neo's states. ?state= pins one. */
export default function Page() {
  return (
    <React.Suspense>
      <Preview />
    </React.Suspense>
  )
}

function Preview() {
  const pinned = useSearchParams().get("state") as NeoState | null
  const [state, setState] = React.useState<NeoState>(
    pinned && NEO_STATES.includes(pinned) ? pinned : "idle"
  )
  const [playing, setPlaying] = React.useState(false)

  React.useEffect(() => {
    if (!playing) return
    let i = 0
    let t: ReturnType<typeof setTimeout>
    const next = () => {
      const [s, ms] = RUN[i]
      setState(s)
      i++
      t = setTimeout(() => (i < RUN.length ? next() : setPlaying(false)), ms)
    }
    next()
    return () => clearTimeout(t)
  }, [playing])

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-10 p-10">
      <section className="flex items-center gap-10">
        <NeoMark state={state} className="size-64" />
        <div className="flex flex-col gap-4">
          <div>
            <p className="text-heading-medium text-foreground">{state}</p>
            <p className="text-body-medium text-subtle">{WHEN[state]}</p>
          </div>
          <div className="flex items-end gap-5">
            {[20, 24, 32, 56, 96].map((s) => (
              <div key={s} className="flex flex-col items-center gap-1">
                <span style={{ width: s, height: s }} className="relative flex">
                  <NeoMark state={state} className="size-full" />
                </span>
                <span className="text-body-small text-subtle">{s}</span>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className="self-start rounded-md border border-border px-3 py-1.5 text-label-medium hover:bg-hover"
          >
            {playing ? "Stop" : "Play a run"}
          </button>
        </div>
      </section>

      {GROUPS.map((g) => (
        <section key={g.title} className="flex flex-col gap-3">
          <h2 className="text-label-medium text-subtle">{g.title}</h2>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
            {g.states.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setPlaying(false)
                  setState(s)
                }}
                className={`flex flex-col items-center gap-2 rounded-md border p-3 text-left hover:bg-hover ${
                  s === state ? "border-brand" : "border-border"
                }`}
              >
                <NeoMark state={s} className="size-24" />
                <span className="w-full">
                  <span className="block text-label-medium text-foreground">
                    {s}
                  </span>
                  <span className="block text-body-small text-subtle">
                    {WHEN[s]}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </main>
  )
}
