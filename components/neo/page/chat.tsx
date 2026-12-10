"use client"

import * as React from "react"

import { CURRENT_USER } from "@/lib/purchases/bills"
import { HOME_PROMPTS } from "@/lib/neo/suggestions"
import { cn } from "@/lib/utils"
import { Canvas } from "../canvas"
import { Composer } from "../composer"
import { ContextChip } from "../context-chip"
import { DropZone } from "../drop-zone"
import { ClipboardList, PackageCheck, Receipt, ShoppingCart } from "../icons"
import { useNeo } from "../provider"
import { Shortcuts } from "../shortcuts"
import { Thread, useLiveMessage } from "../thread"
import { useComposer } from "../use-composer"
import { ChatTitle } from "./chat-title"
import { NeoPeek } from "./neo-peek"
import { NeoMenuButton, useNeoColumnHidden } from "./index"

const NOTE =
  "Neo prepares; you approve. Nothing is raised, recorded or synced without your click."

/** The home's starter prompts, each with its glyph. */
const GLYPHS = [ClipboardList, ShoppingCart, PackageCheck, Receipt]

/**
 * Neo › Chat. Empty, it is a home: the greeting, the prompt box and four
 * starters, each one a job Neo runs on the orders. Once something is asked,
 * the conversation runs down the middle with the box pinned beneath; a
 * document Neo makes opens beside it.
 */
export function NeoChatPage() {
  const neo = useNeo()
  const box = useComposer(neo)
  const live = useLiveMessage(neo)
  const input = React.useRef<HTMLTextAreaElement>(null)
  const homeBox = React.useRef<HTMLDivElement>(null)
  const empty = !neo.messages.length
  const columnHidden = useNeoColumnHidden()

  React.useEffect(() => {
    input.current?.focus()
  }, [neo.chatId])

  // Digits answer the open question, Esc stops a run — as in the panel.
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing || e.defaultPrevented) return
    const typing = (e.target as HTMLElement).closest(
      "input, textarea, select, [contenteditable=true]"
    )
    if (e.key === "Escape" && neo.busy) {
      e.preventDefault()
      neo.stop()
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
    }
  }

  // Expanded from the panel: what the panel was looking at comes along.
  const ctx = neo.runContext || neo.context
  const carried = !!(ctx.itemId || ctx.selectedIds.length)

  const composer = (
    <Composer
      ref={input}
      variant="page"
      menuBelow={empty}
      bare={empty}
      placeholder={empty ? "Ask a question or give a command" : undefined}
      value={box.draft}
      busy={!!neo.busy}
      attachments={box.attachments}
      onChange={box.setDraft}
      onSend={() => box.send()}
      onStop={neo.stop}
      onAttachFiles={box.attachFiles}
      onRemoveAttachment={box.removeAttachment}
      context={
        carried ? (
          <ContextChip
            context={ctx}
            onClear={neo.detach}
            locked={!!neo.runContext}
          />
        ) : undefined
      }
    />
  )

  return (
    <section
      aria-label="Neo chat"
      onKeyDown={onKeyDown}
      className="relative flex min-h-0 flex-1"
    >
      <DropZone
        onFiles={box.attachFiles}
        disabled={!!neo.busy}
        className="flex min-h-0 min-w-0 flex-1 flex-col"
      >
        {/* The home's tint runs up behind the bar. */}
        {empty && <div className="neo-home-backdrop" aria-hidden="true" />}
        {/* The chat's own bar: its title menu once there's a conversation. */}
        <header
          className={cn(
            "relative flex h-12 flex-none items-center gap-1 px-2 lg:px-4",
            !empty && "border-b border-border"
          )}
        >
          <div className={cn(empty && !columnHidden && "lg:hidden")}>
            <NeoMenuButton />
          </div>
          {!empty && <ChatTitle compact />}
        </header>

        {empty ? (
          // my-auto centres the home and still lets it scroll from the top
          // when the window is shorter than it.
          <div className="relative flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto px-5 py-10 sm:px-6 [@media(max-height:700px)]:py-5">
            {/* One surface (30 Nov): the greeting sits in the band Neo peeks
                into, and the box and its starters are a single card that Neo
                stands behind. */}
            <div className="relative mx-auto my-auto w-full max-w-[672px]">
              <div className="neo-home-rise flex min-h-[100px] flex-col justify-end pr-[136px] pb-5 [animation-delay:60ms] max-sm:pr-0 [@media(max-height:700px)]:min-h-[81px] [@media(max-height:700px)]:pr-[112px] [@media(max-height:700px)]:pb-4">
                <h2 className="text-heading-large text-pretty text-foreground [@media(max-height:700px)]:text-heading-medium">
                  <span className="text-brand">Hi {CURRENT_USER},</span> what
                  can I help you with?
                </h2>
                <p className="mt-2 text-body-medium text-pretty text-subtle [@media(max-height:700px)]:mt-1.5">
                  Raise orders, record what came in and match bills to their
                  POs, all from here.
                </p>
              </div>

              <div
                ref={homeBox}
                className="neo-home-rise relative [animation-delay:120ms]"
              >
                <NeoPeek box={homeBox} draft={box.draft} />
                <div className="neo-home-card relative z-10 rounded-2xl border border-input bg-background">
                  {composer}
                  <section
                    aria-labelledby="neo-prompts"
                    className="neo-home-tray rounded-b-2xl border-t border-border p-1.5"
                  >
                    <h3 id="neo-prompts" className="sr-only">
                      Starter prompts
                    </h3>
                    <ul className="grid grid-cols-[auto_minmax(0,1fr)] gap-0.5 max-sm:grid-cols-1">
                      {HOME_PROMPTS.map((text, i) => {
                        const Glyph = GLYPHS[i % GLYPHS.length]
                        return (
                          <li key={text} className="flex">
                            <button
                              type="button"
                              onClick={() => box.send(text)}
                              className="group flex min-h-10 flex-1 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-body-medium text-subtle transition-colors outline-none hover:bg-hover hover:text-foreground focus-visible:shadow-focus-ring"
                            >
                              <Glyph
                                aria-hidden
                                className="size-4 flex-none text-muted-foreground transition-colors group-hover:text-brand"
                              />
                              <span className="min-w-0 text-pretty">{text}</span>
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  </section>
                </div>
              </div>

              <p className="mt-4 text-center text-body-small text-muted-foreground [@media(max-height:700px)]:mt-3">
                Neo asks before raising, recording or syncing anything.
              </p>
            </div>
          </div>
        ) : (
          <>
            <Thread variant="page" onPrompt={(t) => box.send(t)} />
            {/* The same column as the thread, so what you type and what Neo
                asks line up with what is said. */}
            <div className="flex-none bg-background px-4 pt-2 pb-3 sm:px-6 sm:pb-4">
              <div className="mx-auto max-w-[672px]">
                {composer}
                {!neo.signedOff && (
                  <p className="mt-2 text-center text-body-small text-muted-foreground max-sm:hidden">
                    {NOTE}
                  </p>
                )}
              </div>
            </div>
          </>
        )}
      </DropZone>
      <Canvas variant="page" />
      <Shortcuts />
    </section>
  )
}
