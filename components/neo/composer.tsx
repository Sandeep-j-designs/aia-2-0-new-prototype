import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react"
import {
  ArrowUp,
  FileText,
  Paperclip,
  Plus,
  Slash,
  Square,
  X,
} from "@/components/neo/icons"
import { useNeo } from "@/components/neo/provider"
import { NEO_COMMANDS } from "@/lib/neo/suggestions"
import type { NeoAttachment, NeoDecisionItem } from "@/lib/neo/types"
import { cn } from "@/lib/utils"
import { EDIT_LAST_EVENT, useLiveMessage } from "./thread"
import { QuestionsInBox } from "./message"

type Props = {
  value: string
  busy: boolean
  attachments: NeoAttachment[]
  onChange: (value: string) => void
  onSend: () => void
  onStop: () => void
  onAttachFiles: (files: FileList) => void
  onRemoveAttachment: (name: string) => void
  /** "page" is the wider box on Neo's page; "panel" the docked one. */
  variant?: "panel" | "page"
  placeholder?: string
  /** Sits in the toolbar beside +: what "this" is (the context pill). */
  context?: React.ReactNode
  /** The box sits near the top (Neo's empty home): the / menu opens below. */
  menuBelow?: boolean
  /** Drawn inside a surface that owns the edge (Neo's home card): no border
   *  or fill of its own. */
  bare?: boolean
}

type Pick = { id: string; label: string; hint?: string; insert: string }

/**
 * Where you ask (21 Oct 2026, one line as in ChatGPT): the paperclip, the
 * text, and send — which becomes stop while Neo works. The text grows into
 * more lines as you write; the buttons stay on its last line. What Neo is
 * looking at sits above the line when there is something.
 *
 * / at the start offers Neo's jobs. ↑ in an empty box edits your last
 * request. Enter sends, Shift+Enter breaks the line.
 *
 * The paperclip opens the system's file dialog. Bills chosen with nothing
 * typed go straight to upload (use-composer); while Neo is working they
 * wait here as tiles and go with the next message.
 */
export const Composer = forwardRef<HTMLTextAreaElement, Props>(
  (
    {
      value,
      busy,
      attachments,
      onChange,
      onSend,
      onStop,
      onAttachFiles,
      onRemoveAttachment,
      variant = "panel",
      placeholder,
      context,
      menuBelow,
      bare,
    },
    ref
  ) => {
    const neo = useNeo()
    const live = useLiveMessage(neo)
    const [typed, setTyped] = useState<{ text: string; n: number }>()
    const [openQ, setOpenQ] = useState<NeoDecisionItem>()
    // Neo is waiting on the person, not working: a question or a sign-off.
    const answering = !!neo.textAsk
    const signOff = live?.actions?.find((a) => a.primary)
    const [caret, setCaret] = useState(0)
    const [active, setActive] = useState(0)
    const [dismissed, setDismissed] = useState<string | null>(null)
    const file = useRef<HTMLInputElement>(null)
    const field = useRef<HTMLTextAreaElement>(null)
    useImperativeHandle(ref, () => field.current as HTMLTextAreaElement)

    // What the caret is in the middle of: "/re" at the start.
    const before = value.slice(0, caret)
    const command = before.match(/^\/(\w*)$/)
    const trigger = command ? `/${command[1]}` : null
    const picks: Pick[] = useMemo(() => {
      if (command) {
        const q = command[1].toLowerCase()
        return NEO_COMMANDS.filter(
          (c) => c.cmd.startsWith(q) || c.label.toLowerCase().includes(q)
        ).map((c) => ({
          id: c.cmd,
          label: c.label,
          hint: `/${c.cmd}`,
          insert: c.prompt,
        }))
      }
      return []
    }, [command])
    const open = !!trigger && trigger !== dismissed && picks.length > 0
    useEffect(() => setActive(0), [trigger])

    const choose = (p: Pick) => {
      const f = field.current
      const next = p.insert + value.slice(caret)
      const at = p.insert.length
      onChange(next)
      setCaret(at)
      window.setTimeout(() => {
        f?.focus()
        f?.setSelectionRange(at, at)
      }, 0)
    }

    const canSend = answering
      ? !!value.trim()
      : !!value.trim() || attachments.length > 0
    const placeholderText = null
    const page = variant === "page"

    // Neo is asking: its questions rise out of the top of the prompt box,
    // joined to it, and the box stays. Typing there answers the open
    // question in your own words, as "Something else".
    const asking = live?.card?.kind === "decisions" ? live : undefined
    const sendTyped = () => {
      if (!asking || !value.trim() || !openQ) return
      setTyped((t) => ({ text: value.trim(), n: (t?.n || 0) + 1 }))
      onChange("")
    }

    return (
      <div className={cn("flex-none", !page && "bg-background px-4 pt-2 pb-3")}>
        {asking && (
          // Structured questions replace the chat field until resolved.
          <div
            key={asking.id}
            className={cn(
              "neo-sheet-rise relative z-0 max-h-[min(64vh,520px)] overflow-y-auto rounded-xl"
            )}
          >
            <QuestionsInBox
              m={asking}
              onAnswer={(v) => neo.answer(asking.id, v)}
              onEditCard={(card) => neo.editCard(asking.id, card)}
              typed={typed}
              onActive={setOpenQ}
            />
          </div>
        )}
        <div
          hidden={!!asking}
          data-guide-id="neo-composer"
          className={cn(
            "relative z-10 transition-[border-color,box-shadow,background-color] duration-200",
            bare
              ? "rounded-t-2xl"
              : asking
                ? "rounded-2xl border border-input bg-background focus-within:border-brand-edge focus-within:ring-2 focus-within:ring-secondary"
                : "rounded-xl border border-input bg-background focus-within:border-brand-edge"
          )}
        >
          {open && (
            <div
              role="listbox"
              aria-label="Commands"
              className={cn(
                "absolute inset-x-0 z-20 max-h-[min(280px,40vh)] animate-in overflow-y-auto rounded-xl border border-input bg-background p-1 shadow-overlay duration-150 fade-in-0",
                menuBelow
                  ? "top-full mt-2 slide-in-from-top-1"
                  : "bottom-full mb-2 slide-in-from-bottom-1"
              )}
            >
              <p className="px-2.5 pt-1 pb-1 text-body-small font-medium text-muted-foreground">
                What Neo can do
              </p>
              {picks.map((p, i) => (
                <button
                  key={p.id}
                  type="button"
                  role="option"
                  aria-selected={i === active}
                  onMouseEnter={() => setActive(i)}
                  onMouseDown={(e) => {
                    e.preventDefault()
                    choose(p)
                  }}
                  className={cn(
                    "flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-body-medium text-foreground",
                    i === active && "bg-hover/70"
                  )}
                >
                  <Slash className="h-3.5 w-3.5 flex-none text-subtle" />
                  <span className="min-w-0 flex-1 truncate">{p.label}</span>
                  {p.hint && (
                    <span className="font-mono text-body-small text-muted-foreground">
                      {p.hint}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}

          {attachments.length > 0 && (
            <ul
              aria-label="Attached files"
              className="flex max-h-[7.5rem] flex-wrap gap-2 overflow-y-auto px-3 pt-3"
            >
              {attachments.map((a) => (
                <li
                  key={a.name}
                  className="group/file relative flex w-44 animate-in items-center gap-2 rounded-lg border border-border bg-background py-1.5 pr-2 pl-1.5 shadow-raised duration-150 fade-in-0 zoom-in-95"
                >
                  <span className="grid h-8 w-8 flex-none place-items-center rounded-sm bg-hover text-subtle">
                    <FileText className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-body-small leading-4 font-medium text-foreground">
                      {a.name}
                    </span>
                    <span className="block text-body-small leading-4 text-muted-foreground uppercase">
                      {a.name.split(".").pop()}
                    </span>
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove ${a.name}`}
                    onClick={() => onRemoveAttachment(a.name)}
                    className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full border border-border bg-background text-subtle opacity-0 shadow-raised transition-opacity group-hover/file:opacity-100 hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {context && (
            <div className="flex min-w-0 items-center gap-1.5 px-3 pt-2.5">
              {context}
            </div>
          )}
          <label htmlFor="neo-composer" className="sr-only">
            Ask Neo
          </label>
          <div
            className={cn(
              "flex items-end gap-1",
              bare
                ? "items-center px-3 py-3.5"
                : page
                  ? "items-center px-2.5 py-2.5"
                  : "px-2 py-1.5"
            )}
          >
            <div className="flex-none">
              <button
                type="button"
                aria-label="Attach files"
                data-guide-id="neo-attach-button"
                title="Attach files"
                disabled={(busy && !!live?.ask) || (!!asking && !openQ)}
                onClick={() => file.current?.click()}
                className={cn(
                  "grid place-items-center rounded-lg transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-40",
                  asking
                    ? "text-subtle hover:bg-hover hover:text-foreground"
                    : "text-subtle hover:bg-hover hover:text-foreground",
                  page ? "h-8 w-8" : "h-9 w-9"
                )}
              >
                {asking ? (
                  <Plus className="h-5 w-5" />
                ) : (
                  <Paperclip className="h-[18px] w-[18px]" />
                )}
              </button>
              <input
                ref={file}
                id="neo-attach"
                type="file"
                multiple
                className="sr-only"
                tabIndex={-1}
                onChange={(e) => {
                  if (e.target.files?.length) onAttachFiles(e.target.files)
                  e.target.value = ""
                }}
              />
            </div>
            <textarea
              id="neo-composer"
              ref={field}
              rows={1}
              disabled={!!asking && !openQ}
              value={value}
              onChange={(e) => {
                onChange(e.target.value)
                setCaret(e.target.selectionStart)
                setDismissed(null)
              }}
              onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return
                if (open) {
                  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                    e.preventDefault()
                    const d = e.key === "ArrowDown" ? 1 : -1
                    setActive((i) => (i + d + picks.length) % picks.length)
                    return
                  }
                  if (e.key === "Enter" || e.key === "Tab") {
                    e.preventDefault()
                    choose(picks[active])
                    return
                  }
                  if (e.key === "Escape") {
                    e.preventDefault()
                    e.stopPropagation()
                    setDismissed(trigger)
                    return
                  }
                }
                if (e.key === "ArrowUp" && !value && !attachments.length) {
                  e.preventDefault()
                  window.dispatchEvent(new Event(EDIT_LAST_EVENT))
                  return
                }
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.ctrlKey &&
                  !e.metaKey
                ) {
                  e.preventDefault()
                  if (asking) sendTyped()
                  else onSend()
                }
              }}
              placeholder={
                asking
                  ? openQ
                    ? "Or reply directly…"
                    : "Review your answers above to continue"
                  : answering
                    ? `${live?.ask?.input?.placeholder || "Type your answer"} · Enter answers`
                    : busy && live?.ask
                      ? `Pick an answer above (1–${Math.min(9, live.ask.options.length)}) · Esc stops`
                      : busy && signOff
                        ? signOff.risk === "commit" ||
                          signOff.risk === "external"
                          ? "Waiting for your sign-off · Esc cancels"
                          : "Waiting for your sign-off · Ctrl ↵ applies · Esc cancels"
                        : busy
                          ? "Neo is working · Esc stops it"
                          : placeholderText
                            ? placeholderText
                            : attachments.length
                              ? "What should Neo know about these?"
                              : placeholder || "Ask Neo, or type / for a job"
              }
              className={cn(
                "block [field-sizing:content] min-w-0 flex-1 resize-none bg-transparent px-2 text-foreground focus-visible:outline-none",
                asking
                  ? "placeholder:text-muted-foreground disabled:opacity-75"
                  : "placeholder:text-muted-foreground",
                page
                  ? "max-h-40 min-h-[32px] px-3 py-1 text-body-large leading-6 sm:text-body-medium sm:leading-5"
                  : "max-h-44 min-h-[36px] py-1.5 text-body-large leading-6 sm:text-body-medium"
              )}
            />

            {busy && !asking && !answering ? (
              <button
                type="button"
                aria-label={signOff || live?.ask ? "Cancel" : "Stop"}
                title={signOff || live?.ask ? "Cancel (Esc)" : "Stop (Esc)"}
                onClick={onStop}
                className={cn(
                  "grid h-8 w-8 flex-none animate-in place-items-center rounded-lg transition-[color,background-color,transform] duration-150 zoom-in-75 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  asking || live?.ask
                    ? "bg-background/80 text-subtle shadow-raised ring-1 ring-input ring-inset hover:bg-hover hover:text-foreground"
                    : "bg-foreground text-background hover:opacity-90"
                )}
              >
                {asking || live?.ask ? (
                  <X className="h-4 w-4" />
                ) : (
                  <Square className="h-3 w-3 fill-current" />
                )}
              </button>
            ) : (
              <button
                type="button"
                aria-label="Send"
                title="Send (Enter)"
                disabled={asking ? !openQ || !value.trim() : !canSend}
                onClick={asking ? sendTyped : onSend}
                className="grid h-8 w-8 flex-none animate-in place-items-center rounded-lg bg-primary text-primary-foreground transition-[opacity,transform] duration-150 zoom-in-75 hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:bg-disabled disabled:text-(--aia-text-disabled)"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    )
  }
)
Composer.displayName = "Composer"
