import type { NeoAttachment, NeoContext, NeoTask } from "../types"
import { billsSkill } from "./bills"
import { coreTasks } from "./core"
import { purchaseOrdersSkill } from "./purchase-orders"
import { salesOrdersSkill } from "./sales-orders"
import { tallySkill } from "./tally"
import type { NeoCommand, NeoRecordType, NeoSkill } from "./types"

/**
 * The skills Neo has in this prototype. Order matters only on a tie: a
 * request goes to the task whose `match` scores it highest, and on equal
 * scores to the skill listed first.
 */
const MODULES: NeoSkill[] = [purchaseOrdersSkill, salesOrdersSkill, billsSkill]

const recordTypes = (): NeoRecordType[] =>
  MODULES.flatMap((s) => s.records ?? [])

export const SKILLS: NeoSkill[] = [...MODULES, tallySkill(recordTypes)]

/**
 * Every job Neo can run: each skill's tasks, then Neo's own. A keyword
 * planner, because the prototype is scripted.
 *
 * DEV: with a model, these become tools and the model picks; each task's
 * store calls are the tool's API calls.
 */
export const NEO_TASKS: NeoTask[] = [
  ...SKILLS.flatMap((s) => s.tasks),
  ...coreTasks(() => SKILLS),
]

export function pickTask(
  prompt: string,
  context: NeoContext,
  attachments: NeoAttachment[] = []
) {
  let best: NeoTask | undefined
  let score = 0
  for (const task of NEO_TASKS) {
    const s = task.match(prompt, context, attachments)
    if (s > score) {
      best = task
      score = s
    }
  }
  return best
}

const listed = (words: string[]) =>
  words.length > 1
    ? `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`
    : (words[0] ?? "")

/** What Neo says when nothing it does fits the request. */
export function fallbackFor(text: string) {
  void text
  return {
    text: `I can't do that yet. In this prototype I work with ${listed(SKILLS.map((s) => s.noun))}.`,
    suggestions: [
      "What can you do?",
      "What needs me today?",
      ...SKILLS.flatMap((s) => s.starters ?? []).slice(0, 1),
    ],
  }
}

/** Takes the skills' lists in turns, so no one skill fills the space. */
function inTurns(lists: string[][], n: number) {
  const out: string[] = []
  for (let i = 0; out.length < n && lists.some((l) => l[i]); i++)
    for (const l of lists) if (l[i] && out.length < n) out.push(l[i])
  return out
}

/** The / menu: every skill's commands, then Neo's own. */
export const NEO_COMMANDS: NeoCommand[] = [
  ...SKILLS.flatMap((s) => s.commands ?? []),
  { cmd: "today", label: "What needs me", prompt: "What needs me today?" },
]

/** The home's starter prompts. */
export const HOME_PROMPTS = [
  "What needs me today?",
  ...inTurns(
    SKILLS.map((s) => s.starters ?? []),
    3
  ),
]

/**
 * What the docked panel offers when the chat is empty: the skill that owns
 * the record or register on screen speaks first; otherwise a mix.
 */
export function suggestionsFor(context: NeoContext): string[] {
  for (const skill of SKILLS) {
    const own = skill.suggest?.(context)
    if (own) return own
  }
  return [
    "What needs me today?",
    ...inTurns(
      SKILLS.map((s) => s.everyday ?? []),
      3
    ),
  ]
}

export type { NeoCommand } from "./types"
