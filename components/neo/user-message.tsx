import React, { useEffect, useLayoutEffect, useRef, useState } from "react"
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileText,
  Pencil,
} from "@/components/neo/icons"
import type { NeoMessage } from "@/lib/neo/types"
import { cn } from "@/lib/utils"
import { IconAction } from "./turn-actions"

type Props = {
  message: NeoMessage
  /** No edits or version changes while a run is live. */
  busy: boolean
  editing: boolean
  onEditing: (on: boolean) => void
  onEdit: (text: string) => void
  onVersion: (n: number) => void
}

/** Taller than this and the message folds behind "Show more". */
const FOLD = 168

/**
 * What the person asked: a quiet grey bubble on the right, so the answer is
 * what the eye lands on. Hover offers Copy and Edit; an edited or retried
 * request keeps its versions, switched with ‹ 2 / 3 ›.
 */
export const UserMessage = ({
  message: m,
  busy,
  editing,
  onEditing,
  onEdit,
  onVersion,
}: Props) => {
  const [draft, setDraft] = useState(m.text || "")
  const [copied, setCopied] = useState(false)
  const [tall, setTall] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [allFiles, setAllFiles] = useState(false)
  const body = useRef<HTMLParagraphElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)

  useLayoutEffect(() => {
    if (body.current) setTall(body.current.scrollHeight > FOLD + 24)
  }, [m.text])

  // Opening the editor starts from the message as it stands.
  const [wasEditing, setWasEditing] = useState(editing)
  if (editing !== wasEditing) {
    setWasEditing(editing)
    if (editing) setDraft(m.text || "")
  }
  useEffect(() => {
    if (!editing) return
    window.setTimeout(() => {
      const f = field.current
      if (!f) return
      f.focus()
      f.setSelectionRange(f.value.length, f.value.length)
    }, 0)
  }, [editing])

  const versions = m.versions?.length || 0
  const v = m.version ?? 0

  if (editing)
    return (
      <div className="w-full self-stretch rounded-2xl border border-input bg-background p-3 shadow-raised focus-within:border-primary">
        <label htmlFor={`neo-edit-${m.id}`} className="sr-only">
          Edit your message
        </label>
        <textarea
          id={`neo-edit-${m.id}`}
          ref={field}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return
            if (e.key === "Escape") {
              e.preventDefault()
              e.stopPropagation()
              onEditing(false)
            }
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault()
              if (draft.trim()) onEdit(draft.trim())
            }
          }}
          rows={1}
          className="[field-sizing:content] max-h-60 min-h-12 w-full resize-none bg-transparent text-body-medium leading-[22px] text-foreground focus-visible:outline-none"
        />
        <div className="mt-2 flex items-center justify-between gap-2">
          <p className="text-body-small text-muted-foreground">
            Neo answers again from here. The earlier answer stays as a version.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onEditing(false)}
              className="h-8 rounded-sm border border-input bg-background px-3 text-body-medium font-medium text-foreground shadow-raised hover:bg-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!draft.trim() || busy}
              onClick={() => onEdit(draft.trim())}
              className="h-8 rounded-sm border border-primary-edge bg-primary px-3 text-body-medium font-semibold text-primary-foreground hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
            >
              Send
            </button>
          </div>
        </div>
      </div>
    )

  return (
    <div className="group/user ml-10 flex flex-col items-end gap-1.5 self-end">
      {m.attachments && m.attachments.length > 0 && (
        <ul
          aria-label="Attached files"
          className="flex flex-wrap justify-end gap-1.5"
        >
          {(allFiles || m.attachments.length <= 4
            ? m.attachments
            : m.attachments.slice(0, 3)
          ).map((a) => (
            <li
              key={a.name}
              className="flex max-w-[13rem] items-center gap-2 rounded-lg border border-border bg-background py-1.5 pr-2.5 pl-1.5 shadow-raised"
            >
              <span className="grid h-7 w-7 flex-none place-items-center rounded-sm bg-hover text-subtle">
                <FileText className="h-3.5 w-3.5" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-body-small leading-4 font-medium text-foreground">
                  {a.name}
                </span>
                <span className="block text-body-small leading-4 text-muted-foreground uppercase">
                  {a.name.split(".").pop()}
                </span>
              </span>
            </li>
          ))}
          {!allFiles && m.attachments.length > 4 && (
            <li>
              <button
                type="button"
                onClick={() => setAllFiles(true)}
                className="flex h-full min-h-[44px] items-center rounded-lg border border-border bg-background px-3 text-body-small font-medium text-subtle shadow-raised hover:bg-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                +{m.attachments.length - 3} more
              </button>
            </li>
          )}
        </ul>
      )}
      <div className="relative max-w-full rounded-2xl bg-muted px-4 py-2.5">
        <p
          ref={body}
          className={cn(
            "text-body-medium leading-[22px] whitespace-pre-wrap text-foreground",
            tall && !expanded && "overflow-hidden"
          )}
          style={tall && !expanded ? { maxHeight: FOLD } : undefined}
        >
          {m.text}
        </p>
        {tall && (
          <button
            type="button"
            onClick={() => setExpanded((x) => !x)}
            className={cn(
              "mt-1 text-body-small font-medium text-subtle hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              !expanded &&
                "before:pointer-events-none before:absolute before:inset-x-0 before:bottom-8 before:h-10 before:bg-gradient-to-t before:from-hover before:to-transparent"
            )}
          >
            {expanded ? "Show less" : "Show more"}
          </button>
        )}
      </div>
      <div
        className={cn(
          "-mb-2 flex items-center gap-0.5 transition-opacity",
          versions > 1
            ? "opacity-100"
            : "opacity-0 group-hover/user:opacity-100 focus-within:opacity-100"
        )}
      >
        {versions > 1 && (
          <span className="mr-1 flex items-center text-body-small text-subtle tabular-nums">
            <IconAction
              label="Previous version"
              disabled={busy || v === 0}
              onClick={() => onVersion(v - 1)}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </IconAction>
            {v + 1} / {versions}
            <IconAction
              label="Next version"
              disabled={busy || v === versions - 1}
              onClick={() => onVersion(v + 1)}
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </IconAction>
          </span>
        )}
        <IconAction
          label={copied ? "Copied" : "Copy"}
          onClick={() => {
            void navigator.clipboard?.writeText(m.text || "")
            setCopied(true)
            window.setTimeout(() => setCopied(false), 1600)
          }}
        >
          {copied ? (
            <Check className="h-3.5 w-3.5" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
        </IconAction>
        <IconAction
          label="Edit"
          disabled={busy}
          onClick={() => onEditing(true)}
        >
          <Pencil className="h-3.5 w-3.5" />
        </IconAction>
      </div>
    </div>
  )
}
