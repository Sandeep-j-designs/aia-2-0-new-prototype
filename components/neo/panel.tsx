"use client"

import * as React from "react"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { unanswered } from "@/lib/neo/decisions"
import { NEO_HREF, onNeoPage } from "@/lib/neo/route"
import { suggestionsFor } from "@/lib/neo/suggestions"
import { Canvas } from "./canvas"
import { Composer } from "./composer"
import { ContextChip } from "./context-chip"
import { DropZone } from "./drop-zone"
import { ArrowRight, History, Maximize, SquarePen, X } from "./icons"
import { NeoMark } from "./neo-mark"
import { useNeoMarkState } from "./use-neo-mark-state"
import { ChatTitle } from "./page/chat-title"
import { useNeo } from "./provider"
import { Shortcuts } from "./shortcuts"
import { Thread, useLiveMessage } from "./thread"
import { useComposer } from "./use-composer"

const ICON_BUTTON =
  "grid size-8 shrink-0 place-items-center rounded-md text-subtle outline-none hover:bg-hover hover:text-foreground focus-visible:shadow-focus-ring disabled:opacity-(--aia-opacity-disabled)"

/**
 * Neo, docked: the same chat as Neo's page, made small and set beside the
 * work ("one Neo, two sizes"). It is for asking about what is on screen,
 * and its empty state offers the jobs for that screen; past chats live on
 * Neo's page. Expand opens the page on this chat, carrying its "this".
 *
 * Its left edge drags it wider (384–560px). A document Neo makes opens to
 * its left, over the work, so the sign-off in the chat stays in view.
 *
 * It is never drawn on Neo's own page: Neo does not dock beside Neo.
 *
 * The panel owns its keys while focus is inside it — digits answer the open
 * question, Ctrl+Enter takes the card's main action, Esc stops a run or
 * closes — so none of them reach the list's shortcuts behind it.
 */
export function NeoPanel() {
  const neo = useNeo()
  const markState = useNeoMarkState(neo)
  const box = useComposer(neo)
  const live = useLiveMessage(neo)
  const input = React.useRef<HTMLTextAreaElement>(null)
  const suggestions = suggestionsFor(neo.context)

  React.useEffect(() => {
    if (neo.open) window.setTimeout(() => input.current?.focus(), 60)
  }, [neo.open])

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing || e.defaultPrevented) return
    const typing = (e.target as HTMLElement).closest(
      "input, textarea, select, [contenteditable=true]"
    )
    if (e.key === "Escape") {
      e.preventDefault()
      e.stopPropagation()
      if (neo.busy) neo.stop()
      else if (neo.canvas) neo.setCanvas(null)
      else neo.setOpen(false)
      return
    }
    if (
      !neo.messages.length &&
      !box.draft &&
      !typing &&
      /^[1-4]$/.test(e.key) &&
      suggestions[Number(e.key) - 1]
    ) {
      e.preventDefault()
      box.send(suggestions[Number(e.key) - 1])
      return
    }
    if (
      live?.ask &&
      !live.ask.input &&
      !typing &&
      !box.draft &&
      /^[1-9]$/.test(e.key)
    ) {
      const option = live.ask.options[Number(e.key) - 1]
      if (option) {
        e.preventDefault()
        neo.answer(live.id, option.id)
      }
      return
    }
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault()
      const primary = live?.actions?.find((a) => a.primary)
      if (
        live &&
        primary &&
        !typing &&
        primary.risk !== "commit" &&
        primary.risk !== "external" &&
        !unanswered(live.card)
      )
        neo.answer(live.id, primary.id)
    }
    e.stopPropagation()
  }

  // Dragging the left edge sets the width; double-click resets it.
  const startResize = (e: React.PointerEvent) => {
    e.preventDefault()
    const startX = e.clientX
    const startW = neo.panelWidth
    const move = (ev: PointerEvent) =>
      neo.setPanelWidth(startW + (startX - ev.clientX))
    const up = () => {
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", up)
      document.body.style.removeProperty("cursor")
      document.body.style.removeProperty("user-select")
    }
    document.body.style.cursor = "col-resize"
    document.body.style.userSelect = "none"
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", up)
  }

  if (onNeoPage(neo.pathname)) return null

  if (!neo.open)
    return neo.hasLauncher ? null : (
      <button
        type="button"
        onClick={() => neo.setOpen(true)}
        title="Ask Neo (Ctrl J)"
        className="fixed top-1/2 right-0 z-(--aia-layer-panel) flex -translate-y-1/2 flex-col items-center gap-2 rounded-l-xl border border-r-0 border-border bg-background px-1.5 py-3 text-foreground shadow-overlay outline-none hover:bg-hover focus-visible:shadow-focus-ring"
      >
        <NeoMark className="size-6" state={markState} />
        <span className="text-body-small-strong [writing-mode:vertical-rl]">
          Ask Neo
        </span>
      </button>
    )

  const recent = neo.chats.filter((c) => c.id !== neo.chatId).slice(0, 8)
  const ctx = neo.runContext || neo.context

  return (
    <>
      <aside
        aria-label="Neo"
        onKeyDown={onKeyDown}
        style={{ width: `min(100vw, ${neo.panelWidth}px)` }}
        className="neo-panel neo-scope fixed top-0 right-0 z-(--aia-layer-panel) flex h-dvh max-w-full animate-in flex-col border-l border-border bg-background text-foreground shadow-overlay duration-200 fade-in-0 slide-in-from-right-8 motion-reduce:animate-none"
      >
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize Neo"
          title="Drag to resize · double-click to reset"
          onPointerDown={startResize}
          onDoubleClick={() => neo.setPanelWidth(0)}
          className="absolute inset-y-0 -left-1 z-10 hidden w-2 cursor-col-resize after:absolute after:inset-y-0 after:left-[3px] after:w-0.5 after:bg-transparent after:transition-colors hover:after:bg-brand-edge sm:block"
        />
        <header className="flex h-top-bar flex-none items-center gap-1 border-b border-border pr-2 pl-3">
          <NeoMark className="mr-1" state={markState} />
          <div className="flex min-w-0 flex-1 items-center">
            <ChatTitle compact />
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Recent chats"
                title="Recent chats"
                disabled={!!neo.busy || !recent.length}
                className={ICON_BUTTON}
              >
                <History className="size-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              <DropdownMenuLabel>Recent chats</DropdownMenuLabel>
              {recent.map((c) => (
                <DropdownMenuItem
                  key={c.id}
                  onSelect={() => neo.openChat(c.id)}
                >
                  <span className="truncate">{c.title}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <button
            type="button"
            aria-label="New chat"
            title="New chat (Ctrl Shift O)"
            disabled={!!neo.busy || !neo.messages.length}
            onClick={neo.reset}
            className={ICON_BUTTON}
          >
            <SquarePen className="size-4" />
          </button>
          <button
            type="button"
            aria-label="Expand to Neo"
            title="Expand to Neo"
            onClick={neo.expand}
            className={ICON_BUTTON}
          >
            <Maximize className="size-4" />
          </button>
          <button
            type="button"
            aria-label="Close Neo"
            title="Close (Esc)"
            onClick={() => neo.setOpen(false)}
            className={ICON_BUTTON}
          >
            <X className="size-4" />
          </button>
        </header>

        <DropZone
          onFiles={box.attachFiles}
          disabled={!!neo.busy}
          className="flex min-h-0 flex-1 flex-col"
        >
          {neo.messages.length ? (
            <Thread variant="panel" onPrompt={(t) => box.send(t)} />
          ) : (
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-6">
              <NeoMark className="mb-3 size-24" />
              <p className="text-heading-medium text-foreground">
                What should Neo do?
              </p>
              <ul className="mt-5 flex flex-col">
                {suggestions.map((s, i) => (
                  <li key={s} className="border-t border-border last:border-b">
                    <button
                      type="button"
                      onClick={() => box.send(s)}
                      className="group flex w-full items-center gap-3 py-3 text-left text-body-medium text-foreground transition-colors outline-none focus-visible:shadow-focus-ring"
                    >
                      <kbd className="grid h-5 min-w-5 flex-none place-items-center rounded-xs border border-border font-sans text-label-small text-subtle group-hover:border-brand-edge group-hover:text-brand">
                        {i + 1}
                      </kbd>
                      <span className="flex-1">{s}</span>
                      <ArrowRight className="size-3.5 flex-none text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                    </button>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => neo.goTo({ label: "", href: NEO_HREF })}
                className="mt-5 inline-flex items-center gap-1 rounded-sm text-label-medium text-brand outline-none hover:underline focus-visible:shadow-focus-ring"
              >
                Open Neo for past chats
                <ArrowRight className="size-3.5" />
              </button>
            </div>
          )}

          <Composer
            ref={input}
            value={box.draft}
            busy={!!neo.busy}
            attachments={box.attachments}
            onChange={box.setDraft}
            onSend={() => box.send()}
            onStop={neo.stop}
            onAttachFiles={box.attachFiles}
            onRemoveAttachment={box.removeAttachment}
            placeholder="Ask about orders, receipts or bills"
            context={
              <ContextChip
                context={ctx}
                onClear={neo.detach}
                locked={!!neo.runContext}
              />
            }
          />
          {/* The rule, until the person has signed off once. */}
          {(neo.runContext || !neo.signedOff) && (
            <p className="flex-none px-4 pb-2.5 text-center text-body-small text-muted-foreground">
              {neo.runContext
                ? "Run scope is fixed"
                : "Neo prepares, you approve"}
            </p>
          )}
        </DropZone>
      </aside>
      <Canvas variant="panel" />
      <Shortcuts />
    </>
  )
}
