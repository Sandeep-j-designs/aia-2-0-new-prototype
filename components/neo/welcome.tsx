"use client"

import * as React from "react"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import {
  ArrowRight,
  ArrowUp,
  Check,
  ClipboardList,
  NeoStar,
  Pause,
  Play,
  ShoppingCart,
} from "./icons"
import { useNeo } from "./provider"

const SEEN_KEY = "aia.neo.welcomed"
const FIRST_PROMPT = "What needs me today?"

/** The preview's three beats, with their captions. */
const BEATS = [
  "Ask Neo for an order in plain words.",
  "Neo reads your last order with the vendor.",
  "Check the PO it prepared, then raise it.",
]
const BEAT_MS = 3200

/**
 * Meet Neo (ported from aia-neo-shadcn's welcome): a preview on the left,
 * the launch copy on the right. The source plays a recorded reconciliation;
 * here the preview is drawn in the page and tells the order story.
 *
 * Shown on the first visit to Neo's page in a session (the source showed it
 * on every load, which would get in the way of the order screens).
 */
export function NeoWelcome() {
  const neo = useNeo()
  const [open, setOpen] = React.useState(false)
  const [beat, setBeat] = React.useState(0)
  const [paused, setPaused] = React.useState(false)

  React.useEffect(() => {
    // A beat after arrival, so the page is drawn before the dialog rises.
    // Marked as seen only once it shows (effects run twice in dev).
    const t = window.setTimeout(() => {
      try {
        if (window.sessionStorage.getItem(SEEN_KEY)) return
        window.sessionStorage.setItem(SEEN_KEY, "1")
      } catch {
        /* storage blocked: show it, it just won't remember */
      }
      if (!neo.messages.length) setOpen(true)
    }, 300)
    return () => window.clearTimeout(t)
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  React.useEffect(() => {
    if (!open || paused) return
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    if (reduce) return
    const t = window.setInterval(
      () => setBeat((b) => (b + 1) % BEATS.length),
      BEAT_MS
    )
    return () => window.clearInterval(t)
  }, [open, paused])

  // The dialog leaves first; the chat starts once it's gone.
  const start = () => {
    setOpen(false)
    window.setTimeout(() => {
      neo.reset()
      void neo.startRun(FIRST_PROMPT)
    }, 240)
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        onOpenAutoFocus={(e) => e.preventDefault()}
        className="max-h-[calc(100vh-32px)] w-[calc(100vw-32px)] max-w-[1180px] gap-0 overflow-y-auto overscroll-contain p-0 sm:max-w-[1180px]"
      >
        <div className="grid md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          {/* Who Neo is, and the way in. */}
          <div className="order-2 flex flex-col justify-center px-7 py-9 md:px-10 md:py-10">
            <span className="inline-flex w-fit items-center gap-2 rounded-full border border-brand-edge bg-secondary px-3 py-1 text-label-small text-brand">
              <span aria-hidden className="size-1.5 rounded-full bg-primary" />
              New in AI Accountant
            </span>
            <DialogTitle className="mt-6 text-foreground">
              <span className="flex items-center gap-3.5 text-heading-xxlarge">
                <span
                  aria-hidden
                  className="neo-home-emblem grid size-12 flex-none place-items-center rounded-[15px] text-brand"
                >
                  <NeoStar className="size-6" />
                </span>
                Neo
              </span>
              <span className="mt-2 block text-heading-medium font-medium">
                Your accounting assistant
              </span>
            </DialogTitle>
            <DialogDescription className="mt-3 max-w-[360px] text-body-medium text-subtle">
              Ask Neo in chat. Neo does the work. You check it.
            </DialogDescription>
            <section
              aria-label="Purchase and sales orders"
              className="mt-7 rounded-xl border border-border bg-muted p-5"
            >
              <div className="flex items-center gap-2.5">
                <ClipboardList aria-hidden className="size-5 text-brand" />
                <p className="text-label-small tracking-[0.1em] text-brand uppercase">
                  First job
                </p>
              </div>
              <h3 className="mt-3 text-heading-medium text-foreground">
                Purchase and sales orders
              </h3>
              <p className="mt-1.5 max-w-[380px] text-body-medium text-subtle">
                Raise orders, record what came in and match bills to their POs,
                just by asking. Nothing is raised or synced without your click.
              </p>
            </section>
            <button
              type="button"
              onClick={start}
              className="group mt-6 inline-flex h-12 w-full items-center justify-between gap-3 rounded-lg border border-primary-edge bg-primary px-5 text-body-medium-strong text-primary-foreground shadow-control-raised transition-colors outline-none hover:bg-primary-hover focus-visible:shadow-focus-ring active:bg-primary-pressed"
            >
              Try it now
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>

          {/* The preview: a small Neo telling the order story. */}
          <div className="order-1 flex min-w-0 flex-col justify-center overflow-hidden bg-(image:--aia-gradient-top-bar)">
            <div className="flex items-center px-6 py-4">
              <span className="dark text-label-small text-foreground">
                How Neo raises an order
              </span>
            </div>
            <div className="px-6 md:px-11">
              <Preview beat={beat} />
            </div>
            <div className="dark flex items-center gap-3 px-7 pt-4 pb-5">
              <span
                aria-hidden
                className="size-1.5 flex-none rounded-full bg-primary"
              />
              <p
                key={beat}
                className="neo-caption-in min-w-0 flex-1 text-label-small text-subtle"
              >
                {BEATS[beat]}
              </p>
              <ol
                aria-label="Preview progress"
                className="flex flex-none items-center gap-1.5"
              >
                {BEATS.map((b, i) => (
                  <li
                    key={b}
                    aria-current={i === beat ? "step" : undefined}
                    className={cn(
                      "h-1.5 rounded-full transition-[width,background-color] duration-300",
                      i === beat ? "w-5 bg-primary" : "w-1.5 bg-border"
                    )}
                  >
                    <span className="sr-only">{b}</span>
                  </li>
                ))}
              </ol>
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                aria-label={paused ? "Play preview" : "Pause preview"}
                aria-pressed={paused}
                className="grid size-8 flex-none place-items-center rounded-full text-subtle transition-colors outline-none hover:bg-hover focus-visible:shadow-focus-ring"
              >
                {paused ? (
                  <Play className="size-3.5 fill-current" />
                ) : (
                  <Pause className="size-3.5 fill-current" />
                )}
              </button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/** The preview's little Neo, one beat at a time. */
function Preview({ beat }: { beat: number }) {
  return (
    <div className="aspect-[4/3] w-full overflow-hidden rounded-xl bg-background shadow-overlay">
      <div className="flex h-10 items-center gap-2 border-b border-border px-3">
        <span className="grid size-5 place-items-center rounded-md bg-primary text-primary-foreground">
          <NeoStar className="size-3" />
        </span>
        <span className="text-label-small text-foreground">Neo</span>
      </div>
      <div className="flex h-[calc(100%-2.5rem)] flex-col justify-between gap-3 p-4">
        <div className="flex flex-col gap-3">
          <p className="ml-auto max-w-[80%] rounded-2xl bg-muted px-3 py-2 text-body-small text-foreground">
            Order 40 tonnes crude palm from Gokul by 5 Dec
          </p>
          {beat >= 1 && (
            <div
              key="read"
              className="neo-question-enter flex flex-col gap-1.5"
            >
              <p className="flex items-center gap-2 text-body-small text-subtle">
                <span className="grid size-4 place-items-center rounded-full bg-success-subtle text-success">
                  <Check className="size-2.5" />
                </span>
                Read your last order with Gokul
              </p>
              <p className="ml-6 text-body-small text-muted-foreground">
                Rate and terms as on PO/26-27/0041
              </p>
            </div>
          )}
          {beat >= 2 && (
            <div
              key="po"
              className="neo-result-tile flex max-w-[300px] items-center gap-3 rounded-xl border border-brand-edge p-2.5"
            >
              <span className="grid size-8 place-items-center rounded-md bg-secondary text-brand">
                <ShoppingCart className="size-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-body-small-strong text-foreground">
                  PO/26-27/0047
                </span>
                <span className="block truncate text-body-small text-subtle">
                  Gokul Agro · ₹44,80,000.00 · Not raised yet
                </span>
              </span>
            </div>
          )}
        </div>
        <div className="flex h-10 items-center justify-between rounded-lg border border-input px-3">
          <span className="text-body-small text-muted-foreground">
            Ask Neo…
          </span>
          <span className="grid size-6 place-items-center rounded-md bg-primary text-primary-foreground">
            <ArrowUp className="size-3.5" />
          </span>
        </div>
      </div>
    </div>
  )
}
