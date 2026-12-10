import type { NeoRunStatus, NeoStep } from "./types"

/**
 * What Neo's character is doing. Each state has one look (see STATES in
 * components/neo/neo-mark.tsx); no two scenarios share one.
 */
export type NeoState =
  // around the prompt box
  | "idle"
  | "greet"
  | "listening"
  | "typing"
  | "draft"
  // working on a run
  | "thinking"
  | "reading"
  | "checking"
  | "drafting"
  | "syncing"
  | "needs-you"
  | "paused"
  // how a run ended
  | "done"
  | "partial"
  | "failed"
  | "stopped"
  | "undone"

export const NEO_STATES: NeoState[] = [
  "idle",
  "greet",
  "listening",
  "typing",
  "draft",
  "thinking",
  "reading",
  "checking",
  "drafting",
  "syncing",
  "needs-you",
  "paused",
  "done",
  "partial",
  "failed",
  "stopped",
  "undone",
]

/** States in which Neo is busy on a run, for the small mark's bob. */
export const WORKING: ReadonlySet<NeoState> = new Set([
  "thinking",
  "reading",
  "checking",
  "drafting",
  "syncing",
])

/** The step's tool, or failing that the verb its label starts with. */
export function stateForStep(
  step?: Pick<NeoStep, "tool" | "label" | "kind">
): NeoState {
  if (!step || step.kind === "thought") return "thinking"
  const word = (step.tool || step.label || "").toLowerCase()
  if (/^(sync|push|post|send)/.test(word) || /tally/.test(word))
    return "syncing"
  if (/^(check|match|compar|verif|reconcil|pair)/.test(word)) return "checking"
  if (/^(prepar|draft|writ|creat|fill|mak|add|updat|record)/.test(word))
    return "drafting"
  if (/^(read|look|open|scan|upload|find|fetch|search|pull|load)/.test(word))
    return "reading"
  return "thinking"
}

/**
 * One run's state. `waiting` = an open question or sign-off; `step` = the
 * step running now, if any.
 */
export function neoStateFor({
  status,
  running,
  paused,
  waiting,
  step,
}: {
  status?: NeoRunStatus
  running?: boolean
  paused?: boolean
  waiting?: boolean
  step?: Pick<NeoStep, "tool" | "label" | "kind">
}): NeoState {
  if (running) {
    if (paused) return "paused"
    if (waiting || status === "needs-you") return "needs-you"
    return stateForStep(step)
  }
  switch (status) {
    case "needs-you":
    case "waiting":
      return "needs-you"
    case "partial":
      return "partial"
    case "failed":
      return "failed"
    case "stopped":
      return "stopped"
    case "undone":
      return "undone"
    case "done":
      return "done"
    default:
      return "idle"
  }
}
