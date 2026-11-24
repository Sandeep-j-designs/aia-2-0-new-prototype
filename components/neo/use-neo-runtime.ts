"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { usePathname, useRouter } from "next/navigation"

import { opensInCanvas } from "@/lib/neo/canvas"
import { takeFiles } from "@/lib/neo/files"
import { isNeoHref, NEO_HREF, onNeoPage } from "@/lib/neo/route"
import { subscribeNeoSelection } from "@/lib/neo/selection"
import { fallbackFor, pickTask } from "@/lib/neo/tasks"
import type {
  NeoAction,
  NeoAttachment,
  NeoCard,
  NeoChat,
  NeoContext,
  NeoItemKind,
  NeoMessage,
  NeoOption,
  NeoRef,
  NeoRun,
  NeoRunStatus,
  NeoTaskApi,
} from "@/lib/neo/types"

/**
 * Neo's runtime: the conversation, the runs, and the loop that plays a task
 * against them (ported from aia-neo-shadcn's use-neo-runtime).
 *
 * A task is written as a straight-line script — ask, wait for the answer,
 * show a card, wait for the choice — and this hook turns each of those
 * awaits into something on screen and a promise that resolves when the user
 * answers it. That is the shape of an agent loop with elicitation. A live
 * backend must also enforce authorisation, validation, idempotent writes and
 * approval independently of the event stream.
 *
 * DEV: `startRun` calls the scripted `pickTask(...).run(api)`. Replace with a
 * stream from POST /api/neo/runs whose events map one-to-one onto the `api`
 * methods, and send answers back on POST /api/neo/runs/:id/replies.
 */

/** One answer given in a run: a pick on a question, or a card's action. */
type NeoDecision =
  | { kind: "ask"; value: string }
  | { kind: "card"; value: string; card: NeoCard }

const uid = (p: string) =>
  `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`

class Stopped extends Error {
  constructor() {
    super("Task stopped")
  }
}

/**
 * A chat's title, from its first request: the first sentence, at most eight
 * words, without the question mark.
 */
const titleFrom = (text: string) => {
  const first = text
    .replace(/\s+/g, " ")
    .trim()
    .split(/(?<=[.?!])\s/)[0]
  const words = first.replace(/[?.!]+$/, "").split(" ")
  const title = words.slice(0, 8).join(" ") + (words.length > 8 ? "…" : "")
  return title.charAt(0).toUpperCase() + title.slice(1) || "New chat"
}

const PANEL_WIDTH_KEY = "aia.neo.panelWidth"
export const PANEL_MIN = 384
export const PANEL_MAX = 560

const reducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches

/** The record a route shows, so "this" means it. */
const recordOf = (
  pathname: string
): {
  itemId?: string
  itemKind?: NeoItemKind
  module?: NeoContext["module"]
} => {
  const [, first, second] = pathname.split("/")
  const id = second && second !== "new" ? decodeURIComponent(second) : undefined
  switch (first) {
    case "purchase-orders":
      return {
        module: "purchase-orders",
        itemId: id,
        itemKind: id ? "po" : undefined,
      }
    case "sales-orders":
      return {
        module: "sales-orders",
        itemId: id,
        itemKind: id ? "so" : undefined,
      }
    case "receipt-notes":
      return {
        module: "receipt-notes",
        itemId: id,
        itemKind: id ? "grn" : undefined,
      }
    case "purchase-vouchers":
      return {
        module: "purchases",
        itemId: id,
        itemKind: id ? "bill" : undefined,
      }
    case "purchases":
      return { module: "purchases" }
    default:
      return {}
  }
}

export const useNeoRuntime = () => {
  const router = useRouter()
  const pathname = usePathname() ?? "/"
  // The key handler is bound once; it reads the route through these.
  const routeRef = useRef({ router, pathname })
  routeRef.current = { router, pathname }
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<NeoMessage[]>([])
  // Edits and retries read the conversation outside a render.
  const messagesRef = useRef(messages)
  messagesRef.current = messages
  // The document open beside the chat (a message id), page and panel alike.
  const [canvas, setCanvas] = useState<string | null>(null)
  // The docked panel's width, dragged from its left edge. Per viewer.
  const [panelWidth, setPanelWidthState] = useState(PANEL_MIN)
  useEffect(() => {
    try {
      const saved = Number(window.localStorage.getItem(PANEL_WIDTH_KEY))
      if (saved >= PANEL_MIN && saved <= PANEL_MAX) setPanelWidthState(saved)
    } catch {
      /* storage blocked: the default width stands */
    }
  }, [])
  const setPanelWidth = useCallback((w: number) => {
    const next = Math.round(Math.min(PANEL_MAX, Math.max(PANEL_MIN, w)))
    setPanelWidthState(next)
    try {
      window.localStorage.setItem(PANEL_WIDTH_KEY, String(next))
    } catch {
      /* storage blocked: the width holds for this visit */
    }
  }, [])
  // Recent chats. The current conversation is filed under `chatId` as soon
  // as it has a message, so the page's list shows it while it runs.
  // DEV: seed from GET /api/neo/chats
  const [chats, setChats] = useState<NeoChat[]>([])
  const [chatId, setChatId] = useState(() => uid("chat"))
  const [runs, setRuns] = useState<NeoRun[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [detached, setDetached] = useState(false)
  const [launchers, setLaunchers] = useState(0)
  const [paused, setPaused] = useState(false)
  // Once a sign-off has been given this visit, the footer note has made its
  // point and steps aside.
  const [signedOff, setSignedOff] = useState(false)
  const pausedRef = useRef(false)
  const resumers = useRef<(() => void)[]>([])

  const resolvers = useRef(new Map<string, (value: string) => void>())
  const rejecters = useRef(new Map<string, (e: Error) => void>())
  const controller = useRef<AbortController | null>(null)
  const undos = useRef(
    new Map<string, (() => { reversed: string[]; skipped: string[] })[]>()
  )
  const editableCards = useRef(new Map<string, NeoCard>())
  /**
   * What each run was asked and every decision made in it, in order — so a
   * stopped run can be continued: replayed to where it stood, then carried
   * on live.
   */
  const runMeta = useRef(
    new Map<
      string,
      {
        prompt: string
        attachments: NeoAttachment[]
        context: NeoContext
        decisions: NeoDecision[]
      }
    >()
  )

  useEffect(() => subscribeNeoSelection(setSelectedIds), [])

  const record = useMemo(() => recordOf(pathname), [pathname])
  // A new screen is a new "this": whatever was detached re-attaches.
  useEffect(() => setDetached(false), [record.itemId, record.module])

  /*
    Neo's own page shows no record, so "this" there is nothing — unless the
    chat was expanded from the panel, which carries the panel's "this" along
    (`carried`) until a new chat or ×.
  */
  const onNeo = onNeoPage(pathname)
  const [carried, setCarried] = useState<NeoContext | null>(null)
  useEffect(() => {
    if (!onNeo) setCarried(null)
    // Neo never docks beside Neo: entering its page folds the panel.
    else setOpen(false)
  }, [onNeo])

  const context: NeoContext = useMemo(
    () =>
      detached
        ? { selectedIds: [] }
        : onNeo
          ? (carried ?? { selectedIds: [] })
          : {
              ...record,
              selectedIds: record.itemId ? [] : selectedIds,
            },
    [detached, onNeo, carried, record, selectedIds]
  )

  /*
    Leaving Neo's page for a record keeps the conversation on screen: the
    panel docks beside where you landed. The canvas closes on the way out:
    the record is the document now. Its tile in the thread reopens it.
  */
  const dockAfter = (fromNeo: boolean, href: string) => {
    if (fromNeo && !isNeoHref(href)) setOpen(true)
    if (!isNeoHref(href)) setCanvas(null)
  }

  /* ---------------------------------------------------- conversation ops */

  const patch = (id: string, f: (m: NeoMessage) => NeoMessage) =>
    setMessages((ms) => ms.map((m) => (m.id === id ? f(m) : m)))

  const patchRun = (id: string, p: Partial<NeoRun>) =>
    setRuns((rs) => rs.map((r) => (r.id === id ? { ...r, ...p } : r)))

  const goTo = useCallback(
    (ref: NeoRef) => {
      if (!ref.href) return
      const fromNeo = onNeoPage(routeRef.current.pathname)
      routeRef.current.router.push(ref.href)
      dockAfter(fromNeo, ref.href)
    },
    []
  )

  /* ------------------------------------------------------------- runs */

  const startRun = useCallback(
    async (
      prompt: string,
      attachments: NeoAttachment[] = [],
      // An edit or retry has already put the user's message on screen.
      // Continue also brings the stopped run's "this" and its decisions.
      opts: {
        userId?: string
        context?: NeoContext
        replay?: NeoDecision[]
      } = {}
    ) => {
      const text =
        prompt.trim() ||
        (attachments.length
          ? `${attachments.length} file${attachments.length === 1 ? "" : "s"} attached`
          : "")
      if (!text || controller.current) return
      const runId = uid("run")
      const ctx = structuredClone(opts.context || context)
      const files = takeFiles(attachments.map((a) => a.name))

      if (!opts.userId)
        setMessages((ms) => [
          ...ms,
          {
            id: uid("m"),
            role: "user",
            text,
            attachments: attachments.length ? attachments : undefined,
          },
        ])

      const task = pickTask(text, ctx, attachments)
      if (!task) {
        // Nothing does it; still say what Neo can do here.
        // DEV: every miss is worth logging; it's the research.
        const f = fallbackFor(text)
        setMessages((ms) => [
          ...ms,
          {
            id: uid("m"),
            role: "neo",
            text: f.text,
            suggestions: f.suggestions,
          },
        ])
        return
      }

      const abort = new AbortController()
      controller.current = abort
      // Continuing: the decisions already made are answered again at once,
      // and nothing waits until they run out.
      const replay = [...(opts.replay || [])]
      const decisions: NeoDecision[] = []
      runMeta.current.set(runId, {
        prompt: text,
        attachments,
        context: structuredClone(ctx),
        decisions,
      })
      const stopReason = "Stopped by you"
      let reason = stopReason
      const touched = new Set<string>()
      setBusy(runId)
      undos.current.set(runId, [])
      setRuns((rs) => [
        {
          id: runId,
          context: ctx,
          title: task.title,
          status: "running",
          startedAt: new Date().toISOString(),
          touched: [],
          undoable: false,
        },
        ...rs,
      ])

      let stepsMsg: string | null = null
      // The run is waiting on a sign-off: Esc then cancels it.
      let atSignOff = false
      const guard = () => {
        if (abort.signal.aborted) throw new Stopped()
      }
      const wait = (ms: number) =>
        new Promise<void>((resolve, reject) => {
          guard()
          if (replay.length) ms = 0
          const onAbort = () => {
            window.clearTimeout(t)
            reject(new Stopped())
          }
          const t = window.setTimeout(
            () => {
              abort.signal.removeEventListener("abort", onAbort)
              try {
                guard()
                resolve()
              } catch (e) {
                reject(e)
              }
            },
            reducedMotion() ? Math.min(ms, 40) : ms
          )
          abort.signal.addEventListener("abort", onAbort, { once: true })
        })
      const push = (m: Omit<NeoMessage, "id" | "role" | "runId">) => {
        const id = uid("m")
        stepsMsg = null
        setMessages((ms) => [...ms, { id, role: "neo", runId, ...m }])
        return id
      }
      // The open reasoning block, or a new one: everything Neo reads and
      // works out between two things it says or asks.
      const reasoning = () => {
        if (stepsMsg) return stepsMsg
        const id = uid("m")
        stepsMsg = id
        setMessages((ms) => [...ms, { id, role: "neo", runId, steps: [] }])
        return id
      }
      const waitFor = (id: string, status: NeoRunStatus = "needs-you") =>
        new Promise<string>((resolve, reject) => {
          patchRun(runId, { status })
          resolvers.current.set(id, (v) => {
            patchRun(runId, { status: "running" })
            resolve(v)
          })
          rejecters.current.set(id, reject)
        })

      let outcome: NeoRunStatus = "done"
      const api: NeoTaskApi = {
        outcome: (status) => {
          outcome = status
        },
        runId,
        prompt: text,
        attachments,
        files,
        context: ctx,
        signal: abort.signal,
        wait,
        say: async (said, links) => {
          guard()
          // Written out word by word, as a model streams: a beat before the
          // first word, then about 30ms a word, never more than 2.4s.
          if (reducedMotion() || replay.length) {
            push({ text: said, links })
            return
          }
          await wait(280)
          const id = push({ text: "", links: undefined, streaming: true })
          const words = said.split(/(\s+)/)
          const perTick = Math.max(2, Math.ceil(words.length / 80))
          const tick = Math.min(60, 2400 / Math.ceil(words.length / perTick))
          for (let i = 0; i < words.length; i += perTick) {
            const shown = words.slice(0, i + perTick).join("")
            patch(id, (m) => ({ ...m, text: shown }))
            await wait(tick)
          }
          patch(id, (m) => ({ ...m, text: said, links, streaming: false }))
        },
        think: async (thought) => {
          guard()
          const id = reasoning()
          const now = Date.now()
          patch(id, (m) => ({
            ...m,
            steps: [
              ...(m.steps || []),
              {
                id: uid("s"),
                label: thought,
                status: "done",
                kind: "thought",
                startedAt: now,
                endedAt: now,
              },
            ],
          }))
          // Thoughts sit folded under the live line, so a short beat each.
          await wait(Math.min(700, 240 + thought.length * 4))
        },
        step: async (label, cite, tool) => {
          guard()
          const stepId = uid("s")
          const id = reasoning()
          patch(id, (m) => ({
            ...m,
            steps: [
              ...(m.steps || []),
              {
                id: stepId,
                label,
                status: "running",
                cite,
                tool,
                startedAt: Date.now(),
              },
            ],
          }))
          const owner = id
          await wait(260)
          return (done?: string) =>
            patch(owner, (m) => ({
              ...m,
              steps: m.steps?.map((s) =>
                s.id === stepId
                  ? {
                      ...s,
                      status: "done",
                      label: done || s.label,
                      endedAt: Date.now(),
                    }
                  : s
              ),
            }))
        },
        suggest: (prompts) => {
          guard()
          push({ suggestions: prompts })
        },
        askText: async (question, o) => {
          guard()
          const parse = o.parse || ((t: string) => t.trim() || undefined)
          if (replay[0]?.kind === "ask") {
            const { value } = replay.shift()!
            const parsed = parse(value)
            if (parsed) {
              push({
                ask: {
                  question,
                  options: o.options || [],
                  input: { placeholder: o.placeholder },
                  answer: value,
                },
              })
              decisions.push({ kind: "ask", value })
              return parsed
            }
          }
          replay.length = 0
          let q = question
          for (;;) {
            const id = push({
              ask: {
                question: q,
                options: o.options || [],
                input: { placeholder: o.placeholder },
              },
            })
            const raw = await waitFor(id)
            guard()
            patch(id, (m) => ({ ...m, ask: { ...m.ask!, answer: raw } }))
            const parsed = parse(raw)
            if (parsed) {
              decisions.push({ kind: "ask", value: raw })
              return parsed
            }
            q = `${o.retry || "I couldn't read that."}\n${question.split("\n")[0]}`
          }
        },
        fail: (label) => {
          push({ steps: [{ id: uid("s"), label, status: "failed" }] })
        },
        ask: async (question: string, options: NeoOption[]) => {
          guard()
          if (replay[0]?.kind === "ask") {
            const { value } = replay.shift()!
            push({ ask: { question, options, answer: value } })
            decisions.push({ kind: "ask", value })
            return value
          }
          // The run went a different way this time: stop replaying.
          replay.length = 0
          const id = push({ ask: { question, options } })
          const answer = await waitFor(id)
          guard()
          patch(id, (m) => ({ ...m, ask: { ...m.ask!, answer } }))
          decisions.push({ kind: "ask", value: answer })
          return answer
        },
        card: async (card: NeoCard, actions: NeoAction[]) => {
          guard()
          if (replay[0]?.kind === "card" && replay[0].card.kind === card.kind) {
            const d = replay.shift() as Extract<NeoDecision, { kind: "card" }>
            // The person's edits to the card come back with it.
            if (card.kind === "decisions" && d.card.kind === "decisions")
              card.items = d.card.items
            push({ card, actions, chosen: d.value })
            decisions.push({ kind: "card", value: d.value, card })
            return d.value
          }
          replay.length = 0
          const id = push({ card, actions })
          if (opensInCanvas(card)) setCanvas(id)
          editableCards.current.set(id, card)
          atSignOff = actions.some(
            (a) => a.primary && a.risk && a.risk !== "read"
          )
          const choice = await waitFor(id)
          atSignOff = false
          guard()
          if (actions.find((a) => a.id === choice)?.risk) setSignedOff(true)
          const edited = editableCards.current.get(id)
          if (card.kind === "decisions" && edited?.kind === "decisions")
            card.items = edited.items
          editableCards.current.delete(id)
          patch(id, (m) => ({ ...m, chosen: choice }))
          decisions.push({ kind: "card", value: choice, card })
          return choice
        },
        confirm: async (actions) => {
          guard()
          if (replay[0]?.kind === "ask") {
            const { value } = replay.shift()!
            push({ actions, chosen: value })
            decisions.push({ kind: "ask", value })
            return value
          }
          replay.length = 0
          const id = push({ actions })
          atSignOff = actions.some(
            (a) => a.primary && a.risk && a.risk !== "read"
          )
          const choice = await waitFor(id)
          atSignOff = false
          guard()
          if (actions.find((a) => a.id === choice)?.risk) setSignedOff(true)
          patch(id, (m) => ({ ...m, chosen: choice }))
          decisions.push({ kind: "ask", value: choice })
          return choice
        },
        show: (card, opts) => {
          guard()
          // A document shown along the way doesn't end the reasoning: the
          // block keeps its later lines, with the tile under it.
          const keep = stepsMsg
          const id = push({ card })
          stepsMsg = keep
          // Below 1440px a document opens over the chat, so it waits for a
          // click there; `open: true` opens it from a small laptop up.
          if (
            opensInCanvas(card) &&
            (opts?.open === true
              ? window.innerWidth >= 768
              : opts?.open !== false && window.innerWidth >= 1440)
          )
            setCanvas(id)
          return (next) => patch(id, (m) => ({ ...m, card: next }))
        },
        touch: (ids) => {
          ids.forEach((id) => touched.add(id))
          setRuns((rs) =>
            rs.map((r) =>
              r.id === runId
                ? { ...r, touched: [...new Set([...r.touched, ...ids])] }
                : r
            )
          )
        },
        onUndo: (undo) => {
          undos.current.get(runId)?.push(undo)
          patchRun(runId, { undoable: true })
        },
        checkpoint: async () => {
          guard()
          if (!pausedRef.current) return
          patchRun(runId, { status: "needs-you" })
          await new Promise<void>((resolve, reject) => {
            resumers.current.push(resolve)
            abort.signal.addEventListener("abort", () => reject(new Stopped()))
          })
          patchRun(runId, { status: "running" })
        },
        navigate: async (path) => {
          guard()
          const fromNeo = onNeoPage(routeRef.current.pathname)
          if (routeRef.current.pathname !== path)
            routeRef.current.router.push(path)
          dockAfter(fromNeo, path)
        },
      }

      try {
        const summary = await task.run(api)
        patchRun(runId, {
          status: outcome,
          summary: typeof summary === "string" ? summary : undefined,
        })
      } catch (error) {
        if (error instanceof Stopped || abort.signal.aborted) {
          if (atSignOff) reason = "Cancelled at the sign-off"
          patchRun(runId, {
            status: "stopped",
            summary: `${reason} · ${touched.size} records touched`,
          })
          setMessages((ms) => [
            ...ms,
            {
              id: uid("m"),
              role: "neo",
              runId,
              stopped: { reason, touched: touched.size },
            },
          ])
        } else {
          console.error("[Neo]", error)
          patchRun(runId, { status: "failed", summary: "Something went wrong" })
          setMessages((ms) => [
            ...ms,
            {
              id: uid("m"),
              role: "neo",
              runId,
              steps: [
                {
                  id: uid("s"),
                  label: `${error instanceof Error ? error.message : "That didn't work."}${touched.size ? ` ${touched.size} records were changed before this.` : " Nothing was changed."}`,
                  status: "failed",
                },
              ],
            },
          ])
        }
      } finally {
        // A stopped answer stops arriving where it stood.
        setMessages((ms) =>
          ms.map((m) => (m.streaming ? { ...m, streaming: false } : m))
        )
        editableCards.current.clear()
        // Any question still open on screen belongs to a run that has ended.
        resolvers.current.clear()
        rejecters.current.clear()
        controller.current = null
        pausedRef.current = false
        resumers.current = []
        setPaused(false)
        setBusy(null)
      }
    },
    [context]
  )

  /** Answer the open question or card. */
  const answer = useCallback((messageId: string, value: string) => {
    const resolve = resolvers.current.get(messageId)
    if (!resolve) return
    resolvers.current.delete(messageId)
    rejecters.current.delete(messageId)
    resolve(value)
  }, [])

  const editCard = useCallback((messageId: string, card: NeoCard) => {
    if (!resolvers.current.has(messageId)) return
    editableCards.current.set(messageId, card)
    setMessages((ms) =>
      ms.map((m) => (m.id === messageId ? { ...m, card } : m))
    )
  }, [])

  const pause = useCallback(() => {
    if (!controller.current) return
    pausedRef.current = true
    setPaused(true)
  }, [])

  const resume = useCallback(() => {
    pausedRef.current = false
    setPaused(false)
    const waiting = resumers.current
    resumers.current = []
    waiting.forEach((f) => f())
  }, [])

  const stop = useCallback(() => {
    if (!controller.current) return
    controller.current.abort()
    rejecters.current.forEach((reject) => reject(new Stopped()))
  }, [])

  const undo = useCallback((runId: string) => {
    if (controller.current) return
    const list = undos.current.get(runId) || []
    if (!list.length) return
    const results = [...list].reverse().map((f) => f())
    const reversed = [...new Set(results.flatMap((r) => r.reversed))]
    const skipped = [...new Set(results.flatMap((r) => r.skipped))]
    undos.current.set(runId, [])
    setRuns((rs) =>
      rs.map((r) =>
        r.id === runId
          ? {
              ...r,
              status: skipped.length ? r.status : "undone",
              summary: `${reversed.length} reversed · ${skipped.length} kept`,
              undoable: false,
            }
          : r
      )
    )
    setMessages((ms) => [
      ...ms,
      {
        id: uid("m"),
        role: "neo",
        runId,
        text: reversed.length
          ? `Undone: ${reversed.join(", ")}.${skipped.length ? ` Kept ${skipped.join(", ")}: ${skipped.length === 1 ? "it has" : "they have"} changed since.` : ""}`
          : `Nothing was undone. ${skipped.join(", ")} ${skipped.length === 1 ? "has" : "have"} changed since, so ${skipped.length === 1 ? "it stays" : "they stay"} as ${skipped.length === 1 ? "it is" : "they are"}.`,
      },
    ])
  }, [])

  useEffect(() => {
    if (!messages.length) return
    const first = messages.find((m) => m.role === "user")
    // Titled once Neo has answered, so the list doesn't flicker mid-request.
    const answered = messages.some((m) => m.role === "neo")
    const title = answered ? titleFrom(first?.text || "") : "New chat"
    setChats((cs) => {
      const entry: NeoChat = {
        id: chatId,
        title,
        updatedAt: new Date().toISOString(),
        messages,
      }
      return cs.some((c) => c.id === chatId)
        ? cs.map((c) =>
            c.id === chatId
              ? {
                  ...entry,
                  starred: c.starred,
                  named: c.named,
                  title:
                    c.named || c.title !== "New chat" ? c.title : entry.title,
                }
              : c
          )
        : [entry, ...cs]
    })
  }, [messages, chatId])

  const reset = useCallback(() => {
    if (controller.current) return
    setMessages([])
    setChatId(uid("chat"))
    setCarried(null)
    setCanvas(null)
  }, [])

  /* ------------------------------------------- edits, retries, versions */

  /**
   * Ask again from a user message: the old answer (and everything after it)
   * is kept as a version, and the new one runs in its place.
   */
  const branch = useCallback(
    (userId: string, text: string) => {
      if (controller.current || !text.trim()) return
      const ms = messagesRef.current
      const idx = ms.findIndex((m) => m.id === userId && m.role === "user")
      if (idx < 0) return
      const u = ms[idx]
      const versions = (
        u.versions || [
          { text: u.text || "", attachments: u.attachments, after: [] },
        ]
      ).map((v) => ({ ...v }))
      const cur = u.version ?? 0
      versions[cur] = {
        text: u.text || "",
        attachments: u.attachments,
        after: ms.slice(idx + 1),
      }
      versions.push({ text, attachments: u.attachments, after: [] })
      setMessages([
        ...ms.slice(0, idx),
        { ...u, text, versions, version: versions.length - 1 },
      ])
      setCanvas(null)
      void startRun(text, u.attachments || [], { userId })
    },
    [startRun]
  )

  const retry = useCallback(
    (userId: string) => {
      const u = messagesRef.current.find((m) => m.id === userId)
      if (u?.text) branch(userId, u.text)
    },
    [branch]
  )

  /** Show another version of a user turn, with the conversation it had. */
  const switchVersion = useCallback((userId: string, n: number) => {
    if (controller.current) return
    const ms = messagesRef.current
    const idx = ms.findIndex((m) => m.id === userId)
    const u = ms[idx]
    if (!u?.versions?.[n] || n === (u.version ?? 0)) return
    const versions = u.versions.map((v) => ({ ...v }))
    versions[u.version ?? 0] = {
      text: u.text || "",
      attachments: u.attachments,
      after: ms.slice(idx + 1),
    }
    const v = versions[n]
    setMessages([
      ...ms.slice(0, idx),
      { ...u, text: v.text, attachments: v.attachments, versions, version: n },
      ...v.after,
    ])
    setCanvas(null)
  }, [])

  /**
   * Rate an answer. DEV: POST /api/neo/feedback { messageId, value, note }.
   * The same value again clears it.
   */
  const rate = useCallback(
    (messageId: string, value: "up" | "down", note?: string) =>
      setMessages((ms) =>
        ms.map((m) =>
          m.id === messageId
            ? {
                ...m,
                feedback:
                  m.feedback?.value === value && note === undefined
                    ? undefined
                    : { value, note },
              }
            : m
        )
      ),
    []
  )

  /**
   * Carry on a stopped run: its messages are replaced by the same task run
   * again, with every decision already made answered at once. Only when the
   * stop left nothing changed — a replay must never write twice.
   */
  const continueRun = useCallback(
    (stoppedId: string) => {
      if (controller.current) return
      const ms = messagesRef.current
      const stopped = ms.find((m) => m.id === stoppedId)
      const meta = stopped?.runId && runMeta.current.get(stopped.runId)
      if (!stopped?.stopped || !meta || stopped.stopped.touched) return
      const first = ms.findIndex((m) => m.runId === stopped.runId)
      const user = [...ms.slice(0, first)]
        .reverse()
        .find((m) => m.role === "user")
      setMessages(ms.filter((m) => m.runId !== stopped.runId))
      setCanvas(null)
      void startRun(meta.prompt, meta.attachments, {
        userId: user?.id,
        context: meta.context,
        replay: meta.decisions,
      })
    },
    [startRun]
  )

  /* ------------------------------------------------------ chat management */

  const renameChat = useCallback((id: string, title: string) => {
    const t = title.replace(/\s+/g, " ").trim()
    if (!t) return
    setChats((cs) =>
      cs.map((c) => (c.id === id ? { ...c, title: t, named: true } : c))
    )
  }, [])

  const toggleStar = useCallback(
    (id: string) =>
      setChats((cs) =>
        cs.map((c) => (c.id === id ? { ...c, starred: !c.starred } : c))
      ),
    []
  )

  /** The panel's chat, full width on Neo's page, with its "this" carried. */
  const expand = useCallback(() => {
    setCarried(context.itemId || context.selectedIds.length ? context : null)
    router.push(NEO_HREF)
  }, [context, router])

  /** Carry on an earlier conversation. Not while a run is live. */
  const openChat = useCallback(
    (id: string) => {
      if (controller.current) return
      const chat = chats.find((c) => c.id === id)
      if (!chat) return
      setChatId(id)
      setMessages(chat.messages)
      setCanvas(null)
    },
    [chats]
  )

  /** Delete a chat. Deleting the one on screen starts a new one. */
  const deleteChat = useCallback(
    (id: string) => {
      if (controller.current && id === chatId) return
      setChats((cs) => cs.filter((c) => c.id !== id))
      if (id === chatId) {
        setMessages([])
        setChatId(uid("chat"))
        setCanvas(null)
      }
    },
    [chatId]
  )

  /* ---------------------------------------------------------- global keys */

  useEffect(() => {
    const focusComposer = () =>
      window.setTimeout(
        () => document.getElementById("neo-composer")?.focus(),
        60
      )
    const onKey = (e: KeyboardEvent) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        !e.shiftKey &&
        !e.altKey &&
        e.code === "KeyJ"
      ) {
        e.preventDefault()
        // Inside Neo, Ctrl J is the prompt box, not a second Neo.
        if (onNeoPage(routeRef.current.pathname)) focusComposer()
        else setOpen((o) => !o)
      }
      // Ctrl Shift O: a new chat, as in the chat apps.
      if (
        (e.ctrlKey || e.metaKey) &&
        e.shiftKey &&
        !e.altKey &&
        e.code === "KeyO"
      ) {
        if (controller.current) return
        e.preventDefault()
        setMessages([])
        setChatId(uid("chat"))
        setCarried(null)
        setCanvas(null)
        focusComposer()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  const registerLauncher = useCallback(() => {
    setLaunchers((n) => n + 1)
    return () => setLaunchers((n) => n - 1)
  }, [])

  return {
    open,
    setOpen,
    messages,
    runs,
    busy,
    context,
    runContext: runs.find((r) => r.id === busy)?.context,
    detach: () => {
      setCarried(null)
      setDetached(true)
    },
    expand,
    startRun,
    answer,
    editCard,
    signedOff,
    /** The open question answered in words, if any: the prompt box answers it. */
    textAsk: busy
      ? [...messages]
          .reverse()
          .find(
            (m) =>
              m.runId === busy && m.ask?.input && m.ask.answer === undefined
          )?.id
      : undefined,
    stop,
    undo,
    reset,
    chats,
    chatId,
    openChat,
    deleteChat,
    renameChat,
    toggleStar,
    retry,
    edit: branch,
    continueRun,
    switchVersion,
    rate,
    canvas,
    setCanvas,
    panelWidth,
    setPanelWidth,
    goTo,
    hasLauncher: launchers > 0,
    paused,
    pause,
    resume,
    registerLauncher,
    pathname,
  }
}

export type NeoRuntime = ReturnType<typeof useNeoRuntime>
