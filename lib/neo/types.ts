import type { DefaultValues } from "react-hook-form"

import type { ReceiptForm } from "@/lib/purchase-orders/receipt"
import type { PurchaseOrderForm } from "@/lib/purchase-orders/schema"
import type { SalesOrderForm } from "@/lib/sales-orders/schema"

/**
 * Neo, the in-app agent (ported 24 Nov 2026 from aia-neo-shadcn).
 *
 * These are the contracts between the agent runtime and the chat that draws
 * it, shaped as the stream a real agent backend would send: a run emits
 * steps, questions and cards, and waits on the user where a card or a
 * question needs an answer. The prototype's scripted runtime produces
 * exactly these, so swapping it for a model changes where the events come
 * from, not what they are.
 *
 * DEV: POST /api/neo/runs streams these events (SSE); answers go back on
 * POST /api/neo/runs/:id/replies.
 */

/**
 * How much a tool call can change, which decides how much Neo asks.
 *
 * - read     — answers and lists. No confirmation.
 * - draft    — creates or edits work that isn't final: a draft order, a
 *              hold. Previewed, applied on one key, undoable.
 * - commit   — raises, records, approves or syncs to Tally. Neo never does
 *              this on its own; the user's click is the approval.
 * - external — anything that leaves the company. Shown verbatim, sent only
 *              on the user's say-so.
 */
export type NeoRisk = "read" | "draft" | "commit" | "external"

/** A record the agent is pointing at: a citation, or a place to go. */
export type NeoRef = {
  label: string
  href?: string
  /** The record a citation stands for: a PO, GRN, SO or bill id. */
  itemId?: string
}

export type NeoStepStatus = "running" | "done" | "failed"

export type NeoStep = {
  id: string
  label: string
  status: NeoStepStatus
  cite?: NeoRef
  /** The tool that did the step, for the verb on its line. */
  tool?: string
  /** A line of Neo's reasoning rather than a tool call. */
  kind?: "thought"
  startedAt?: number
  endedAt?: number
}

export type NeoOption = {
  id: string
  label: string
  hint?: string
}

/**
 * One question on a decision sheet. Neo works out everything it needs
 * before asking, pre-picks its recommendation, and folds what the books
 * already settle; the person confirms the lot with one click.
 */
export type NeoDecisionItem = {
  id: string
  /** The question's tab, a word or two. */
  header?: string
  /** One line: what Neo needs to know. */
  question: string
  /** Why it's asking, on hover. */
  why?: string
  /** Recommended first. */
  options: NeoOption[]
  /** The answer Neo recommends; the sheet opens on it. Empty: no basis. */
  recommended: string
  /** The current answer; starts as `recommended`. */
  pick: string
  /** Set when the books settle it: the question isn't asked. */
  settled?: string
  /** Shown only while another item's pick is one of these. */
  when?: { id: string; in: string[] }
  /**
   * "Something else": an answer in your own words. The task gets
   * `fallback` as the pick and the words as a note.
   */
  other?: { fallback: string; placeholder?: string }
  note?: string
}

export type NeoAsk = {
  question: string
  options: NeoOption[]
  /** Answered in words: the field's placeholder. Options become fills. */
  input?: { placeholder: string }
  /** The option picked, once answered. The question stays on screen. */
  answer?: string
}

/** A purchase order Neo has prepared, or one that exists (`id`). */
export type OrderDraft = {
  doc: "po"
  form: DefaultValues<PurchaseOrderForm>
  /** Editing this order rather than raising a new one. */
  baseId?: string
}

export type SalesDraft = {
  doc: "so"
  form: DefaultValues<SalesOrderForm>
  baseId?: string
}

/** One line on a receipt Neo has prepared: the PO line it's against. */
export type ReceiptDraftRow = {
  poId: string
  poNo: string
  poLineId: string
  itemId: string
  ordered: number
  received: number
}

export type ReceiptDraft = {
  vendorId: string
  rows: ReceiptDraftRow[]
  form: ReceiptForm
}

export type NeoCard =
  | {
      /** A purchase order: a preview to raise or save, or a live one. */
      kind: "order"
      draft?: OrderDraft
      /** A live order, read from the store. */
      id?: string
    }
  | {
      /** A sales order, the same way. */
      kind: "sales-order"
      draft?: SalesDraft
      id?: string
    }
  | {
      /** A receipt note: a preview to record, or a recorded one. */
      kind: "receipt"
      draft?: ReceiptDraft
      id?: string
    }
  | {
      /** A bill beside its purchase order, with the differences flagged. */
      kind: "bill-match"
      billId: string
      /** The order it's being matched to; empty: unordered. */
      orderId: string
    }
  | {
      kind: "decisions"
      /** What the answers are for: "Before I raise the order". */
      title: string
      items: NeoDecisionItem[]
    }

export type NeoAction = {
  id: string
  label: string
  primary?: boolean
  risk?: NeoRisk
}

/** A file sent with a request. */
export type NeoAttachment = { name: string; size?: number }

export type NeoMessage = {
  id: string
  role: "user" | "neo"
  /** On an answer that follows Neo's reasoning: how long it took. */
  timing?: { ms?: number }
  attachments?: NeoAttachment[]
  runId?: string
  text?: string
  steps?: NeoStep[]
  ask?: NeoAsk
  card?: NeoCard
  actions?: NeoAction[]
  /** The action taken on this card, once decided. Locks its buttons. */
  chosen?: string
  links?: NeoRef[]
  /** Prompts offered as one-tap follow-ups; picking one sends it. */
  suggestions?: string[]
  /**
   * The run ended here because it was stopped: why, and how many records it
   * had already changed. Continue is offered only when that is none.
   */
  stopped?: { reason: string; touched: number }
  /** Neo is still writing this text; the reader shows it arriving. */
  streaming?: boolean
  feedback?: { value: "up" | "down"; note?: string }
  /**
   * A user message that has been edited or retried keeps every version of
   * itself with the conversation that followed it.
   */
  versions?: NeoVersion[]
  version?: number
}

export type NeoVersion = {
  text: string
  attachments?: NeoAttachment[]
  after: NeoMessage[]
}

export type NeoRunStatus =
  | "running"
  | "needs-you"
  | "done"
  | "partial"
  | "waiting"
  | "failed"
  | "stopped"
  | "undone"

export type NeoRun = {
  id: string
  context: NeoContext
  title: string
  status: NeoRunStatus
  startedAt: string
  /** Records this run created or changed, for Undo. */
  touched: string[]
  summary?: string
  undoable: boolean
}

/** Which kind of record "this" is. */
export type NeoItemKind = "po" | "so" | "grn" | "bill"

/** What "this" means when the user types it. */
export type NeoContext = {
  /** The record open on screen. */
  itemId?: string
  itemKind?: NeoItemKind
  /** Rows ticked in a list. */
  selectedIds: string[]
  /** Which register is on screen, if any. */
  module?: "purchases" | "purchase-orders" | "receipt-notes" | "sales-orders"
}

/**
 * The runtime's side of a task: what a scripted task (or, later, the model's
 * tool calls) can do to the conversation.
 */
export type NeoTaskApi = {
  outcome: (status: "done" | "partial" | "waiting" | "needs-you") => void
  runId: string
  prompt: string
  attachments: NeoAttachment[]
  /** The files themselves, for an upload. */
  files: File[]
  context: NeoContext
  signal: AbortSignal
  say: (text: string, links?: NeoRef[]) => Promise<void>
  /** One line of reasoning: what Neo is reading, noticing or deciding. */
  think: (text: string) => Promise<void>
  /** Offer follow-up requests as one-tap chips once the run is done. */
  suggest: (prompts: string[]) => void
  /** A question answered in words, not picked. */
  askText: (
    question: string,
    opts: {
      placeholder: string
      options?: NeoOption[]
      parse?: (text: string) => string | undefined
      retry?: string
    }
  ) => Promise<string>
  step: (
    label: string,
    cite?: NeoRef,
    tool?: string
  ) => Promise<(label?: string) => void>
  fail: (label: string) => void
  ask: (question: string, options: NeoOption[]) => Promise<string>
  card: (card: NeoCard, actions: NeoAction[]) => Promise<string>
  /** A sign-off with nothing to show but its buttons: "Sync 6 to Tally". */
  confirm: (actions: NeoAction[]) => Promise<string>
  /** Show a card that doesn't wait on the user; returns its updater. */
  show: (card: NeoCard, opts?: { open?: boolean }) => (card: NeoCard) => void
  touch: (ids: string[]) => void
  onUndo: (undo: () => { reversed: string[]; skipped: string[] }) => void
  wait: (ms: number) => Promise<void>
  /** Wait here while the user has the run paused. */
  checkpoint: () => Promise<void>
  navigate: (path: string) => Promise<void>
}

export type NeoTask = {
  id: string
  title: string
  /** Whether this task answers the prompt, and how strongly. 0 is no. */
  match: (
    prompt: string,
    context: NeoContext,
    attachments?: NeoAttachment[]
  ) => number
  run: (api: NeoTaskApi) => Promise<string | void>
}

/**
 * One conversation in Neo's Recent chats. The page and the docked panel show
 * the same current chat; New chat files it here.
 *
 * DEV: GET /api/neo/chats (titles), GET /api/neo/chats/:id (messages).
 */
export type NeoChat = {
  id: string
  title: string
  updatedAt: string
  messages: NeoMessage[]
  starred?: boolean
  /** Renamed by the person: the automatic title never overwrites it. */
  named?: boolean
}
