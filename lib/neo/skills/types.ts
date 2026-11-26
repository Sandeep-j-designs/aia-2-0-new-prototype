import type { NeoContext, NeoItemKind, NeoTask } from "../types"

/**
 * A skill is one area of the product taught to Neo: purchase orders, bills,
 * sales orders, Tally. Neo itself (the chat, the home, What needs me, help,
 * the / menu, sync) knows nothing about any of them; it asks the skills.
 * Adding banking or recon later is adding a skill here, not changing Neo.
 *
 * DEV: with a model, a skill's tasks become its tools and the rest of this
 * contract becomes what the backend tells the agent about the module.
 */
export type NeoSkill = {
  id: string
  /** What the skill covers, in the fallback line: "sales orders". */
  noun: string
  /** Its lines in "What can you do?", one bullet each. */
  help: string[]
  tasks: NeoTask[]
  /** The record types the skill owns. Sync, status and links read these. */
  records?: NeoRecordType[]
  /** What it raises in What needs me. */
  attention?: () => NeoAttention[]
  /** Its / menu entries. */
  commands?: NeoCommand[]
  /** Prompts it offers on Neo's home, best first. */
  starters?: string[]
  /** Prompts it offers in the docked panel when nothing is on screen. */
  everyday?: string[]
  /**
   * Prompts for what's on screen, when the record or register is the
   * skill's own; undefined when it isn't.
   */
  suggest?: (context: NeoContext) => string[] | undefined
}

/** A / menu entry. */
export type NeoCommand = { cmd: string; label: string; prompt: string }

/** One line in What needs me: something waiting on someone. */
export type NeoAttention = {
  id: string
  label: string
  count: number
  /** The detail column: which ones, or what's wrong with them. */
  note?: string
  /** Where it sits in the list; lower first. */
  rank: number
  /** The follow-up it offers, if any. */
  prompt?: string
}

/** A record as Neo's general jobs (sync, status, links) see it. */
export type NeoRecord = {
  kind: NeoItemKind
  id: string
  no: string
  party: string
  href: string
  syncStatus: string
  syncError?: string
  /** Drafts never go to Tally. */
  draft?: boolean
  /** Whether it can go to Tally at all (approved bill, raised order). */
  syncable: boolean
}

/** A kind of record a skill owns, and how Neo reaches it. */
export type NeoRecordType = {
  kind: NeoItemKind
  noun: [one: string, many: string]
  /** The words that name the kind in a request: /\b(po|pos)\b/. */
  words: RegExp
  /** The one a request names by number. */
  find: (prompt: string) => NeoRecord | undefined
  get: (id: string) => NeoRecord | undefined
  all: () => NeoRecord[]
  /** Sends these to Tally; resolves to the ids Tally refused. */
  sync?: (ids: string[]) => Promise<string[]>
}
