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
            <div className="relative my-auto flex w-full flex-col items-center">
              <span
                aria-hidden
                className="neo-home-rise neo-home-emblem grid size-12 place-items-center rounded-[15px] text-brand [@media(max-height:700px)]:size-10"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="size-6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={3.4}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M5 19V6.2C5 4.9 5.8 4.6 6.6 5.6L17.4 18.4C18.2 19.4 19 19.1 19 17.8V5" />
                </svg>
              </span>
              <h2 className="neo-home-rise relative mt-6 text-center text-heading-large text-balance text-foreground [animation-delay:60ms] [@media(max-height:700px)]:mt-4 [@media(max-height:700px)]:text-heading-medium">
                <span className="text-brand">Hi {CURRENT_USER},</span> what can
                I help you with?
              </h2>
              <p className="neo-home-rise relative mt-3 text-center text-body-large text-subtle [animation-delay:90ms] [@media(max-height:700px)]:mt-2 [@media(max-height:700px)]:text-body-medium">
                Raise orders, record what came in and match bills to their POs,
                all from here.
              </p>
              <div className="neo-home-rise relative mt-10 w-full max-w-[672px] [animation-delay:120ms] [@media(max-height:700px)]:mt-6">
                {composer}
              </div>

              <section
                aria-labelledby="neo-prompts"
                className="neo-home-rise relative mt-7 flex w-full max-w-[672px] flex-col items-center [animation-delay:180ms] [@media(max-height:700px)]:mt-5"
              >
                <h3
                  id="neo-prompts"
                  className="text-body-medium text-muted-foreground"
                >
                  Try one of these prompts:
                </h3>
                <ul className="mt-3 flex flex-wrap justify-center gap-2.5">
                  {HOME_PROMPTS.map((text, i) => {
                    const Glyph = GLYPHS[i % GLYPHS.length]
                    return (
                      <li key={text}>
                        <button
                          type="button"
                          onClick={() => box.send(text)}
                          className="neo-home-chip group flex h-9 items-center gap-3 rounded-full border border-input bg-background pr-[15px] pl-4 text-label-medium whitespace-nowrap text-foreground outline-none focus-visible:shadow-focus-ring"
                        >
                          <Glyph
                            aria-hidden
                            className="size-4 flex-none text-subtle"
                          />
                          {text}
                        </button>
                      </li>
                    )
                  })}
                </ul>
                <p className="mt-5 text-center text-body-small text-muted-foreground [@media(max-height:700px)]:mt-3">
                  Neo asks for your confirmation before raising, recording or
                  syncing anything.
                </p>
              </section>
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
