"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import {
  NeoAvatar,
  STATE_WORDS,
  type NeoAvatarState,
  type NeoAvatarVariant,
} from "./avatar"

const STATES: NeoAvatarState[] = [
  "resting",
  "idle",
  "listening",
  "thinking",
  "working",
  "needs-you",
  "done",
  "failed",
]

/** When each state shows, in a run's own words. */
const WHEN: Record<NeoAvatarState, string> = {
  resting: "Neo isn't open",
  idle: "Open, nothing running",
  listening: "You're typing",
  thinking: "Reading and deciding",
  working: "Making or changing records",
  "needs-you": "A decision is waiting",
  done: "Run finished",
  failed: "A step failed",
}

const VARIANTS: { id: NeoAvatarVariant; name: string; note: string }[] = [
  { id: "living", name: "D · Living N", note: "The N's strokes are the face" },
  { id: "mark", name: "A · The mark", note: "The N comes alive" },
  { id: "eyes", name: "B · Eyes", note: "Two eyes on the tile" },
  { id: "stamp", name: "C · Stamp", note: "A rubber stamp with a face" },
]

const SIZES = [16, 24, 32, 96]
const CYCLE_MS = 2600

/**
 * /dev/neo-avatar: the three avatar directions, side by side, through every
 * state, at every size Neo uses, in both themes and in place.
 */
export function NeoAvatarGallery() {
  const [state, setState] = React.useState<NeoAvatarState>("idle")
  const [cycle, setCycle] = React.useState(true)
  const [inContext, setInContext] = React.useState<NeoAvatarVariant>("living")

  React.useEffect(() => {
    if (!cycle) return
    const t = window.setInterval(
      () => setState((s) => STATES[(STATES.indexOf(s) + 1) % STATES.length]),
      CYCLE_MS
    )
    return () => window.clearInterval(t)
  }, [cycle])

  return (
    <main className="flex flex-col gap-10 bg-background p-page pb-16 text-foreground">
      <header className="flex flex-col gap-1">
        <h1 className="text-heading-small">Neo avatar</h1>
        <p className="max-w-[640px] text-body-medium text-subtle">
          D is the worked-out direction; A to C stay below for comparison. One
          face per run state. It moves when the state changes; only thinking and
          working loop, while they last.
        </p>
      </header>

      {/* Controls, sticky so they stay in reach while scrolling. */}
      <div className="sticky top-0 z-10 -mx-2 flex flex-wrap items-center gap-2 border-b border-border bg-background/95 px-2 py-3 backdrop-blur">
        <div
          role="radiogroup"
          aria-label="State"
          className="flex flex-wrap gap-1"
        >
          {STATES.map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={state === s}
              onClick={() => {
                setState(s)
                setCycle(false)
              }}
              className={cn(
                "h-8 rounded-md border px-3 text-body-small transition-colors",
                state === s
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background hover:bg-muted"
              )}
            >
              {STATE_WORDS[s][0].toUpperCase() + STATE_WORDS[s].slice(1)}
            </button>
          ))}
        </div>
        <label className="ml-auto flex h-8 items-center gap-2 text-body-small">
          <input
            type="checkbox"
            checked={cycle}
            onChange={(e) => setCycle(e.target.checked)}
            className="size-4 accent-[var(--aia-background-brand-bold)]"
          />
          Cycle through states
        </label>
      </div>

      <Hero state={state} />

      <Section
        title="How it's built"
        note="One set of strokes, four jobs. The face never stops being the logo."
      >
        <Construction />
      </Section>

      <Section
        title="Every size"
        note={`Now: ${STATE_WORDS[state]}, ${WHEN[state].toLowerCase()}.`}
      >
        <div className="grid gap-4 lg:grid-cols-2">
          <SizeTable state={state} />
          <div className="dark rounded-xl">
            <SizeTable state={state} />
          </div>
        </div>
      </Section>

      <Section
        title="Every state"
        note="Each cell holds its state, so loops run side by side."
      >
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-left">
            <thead className="bg-muted text-body-small-strong text-subtle">
              <tr>
                <th className="px-4 py-2.5 font-medium">State</th>
                {VARIANTS.map((v) => (
                  <th key={v.id} className="px-4 py-2.5 font-medium">
                    {v.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {STATES.map((s) => (
                <tr key={s} className="border-t border-border">
                  <td className="px-4 py-3">
                    <div className="text-body-medium-strong">
                      {STATE_WORDS[s][0].toUpperCase() +
                        STATE_WORDS[s].slice(1)}
                    </div>
                    <div className="text-body-small text-subtle">{WHEN[s]}</div>
                  </td>
                  {VARIANTS.map((v) => (
                    <td key={v.id} className="px-4 py-3">
                      <span className="flex items-center gap-5">
                        <NeoAvatar variant={v.id} state={s} size={48} />
                        <NeoAvatar variant={v.id} state={s} size={24} />
                        <NeoAvatar variant={v.id} state={s} size={16} />
                      </span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section
        title="In place"
        note="Where Neo shows today: the top bar, a message, the composer."
        action={
          <div role="radiogroup" aria-label="Direction" className="flex gap-1">
            {VARIANTS.map((v) => (
              <button
                key={v.id}
                type="button"
                role="radio"
                aria-checked={inContext === v.id}
                onClick={() => setInContext(v.id)}
                className={cn(
                  "h-8 rounded-md border px-3 text-body-small transition-colors",
                  inContext === v.id
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background hover:bg-muted"
                )}
              >
                {v.name.split(" · ")[0]}
              </button>
            ))}
          </div>
        }
      >
        <InPlace variant={inContext} state={state} />
      </Section>

      <Section
        title="Where it looks"
        note="Move the pointer over the panel; the eyes follow. Open a record and Neo glances at it."
      >
        <LookDemo />
      </Section>
    </main>
  )
}

function Section({
  title,
  note,
  action,
  children,
}: {
  title: string
  note?: string
  action?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-heading-xsmall">{title}</h2>
          {note && <p className="text-body-small text-subtle">{note}</p>}
        </div>
        {action && <div className="ml-auto">{action}</div>}
      </div>
      {children}
    </section>
  )
}

function SizeTable({ state }: { state: NeoAvatarState }) {
  return (
    <div className="rounded-xl border border-border bg-background p-5 text-foreground">
      <div className="grid grid-cols-[112px_repeat(4,auto)] items-center gap-x-6 gap-y-5">
        <span />
        {SIZES.map((s) => (
          <span key={s} className="text-body-small text-subtle">
            {s}px
          </span>
        ))}
        {VARIANTS.map((v) => (
          <React.Fragment key={v.id}>
            <span className="flex flex-col">
              <span className="text-body-small-strong">{v.name}</span>
              <span className="text-body-small text-subtle">{v.note}</span>
            </span>
            {SIZES.map((s) => (
              <NeoAvatar key={s} variant={v.id} state={state} size={s} />
            ))}
          </React.Fragment>
        ))}
      </div>
    </div>
  )
}

/** Mock-ups of the three places the avatar would live. */
function InPlace({
  variant,
  state,
}: {
  variant: NeoAvatarVariant
  state: NeoAvatarState
}) {
  const line: Record<NeoAvatarState, string> = {
    resting: "Ask Neo",
    idle: "Ask Neo",
    listening: "Ask Neo",
    thinking: "Reading 8 bills…",
    working: "Matching 8 bills to their POs…",
    "needs-you": "2 bills need your decision",
    done: "Matched 6 bills, 2 left for review",
    failed: "Tally refused PUR/26-27/0411",
  }
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {/* Top bar button, on the real top-bar gradient. */}
      <figure className="flex flex-col gap-2">
        <div className="flex h-12 items-center justify-end gap-2 rounded-xl bg-(image:--aia-gradient-top-bar) px-3">
          <span className="dark flex h-8 items-center gap-2 rounded-md bg-white/10 pr-3 pl-1.5 text-body-small-strong text-foreground">
            <NeoAvatar variant={variant} state={state} size={20} />
            {state === "working" || state === "thinking" ? "Working" : "Neo"}
          </span>
        </div>
        <figcaption className="text-body-small text-subtle">
          Top bar · 20px · the state reads from any screen
        </figcaption>
      </figure>

      {/* A message head. */}
      <figure className="flex flex-col gap-2">
        <div className="flex items-start gap-3 rounded-xl border border-border bg-background p-4">
          <NeoAvatar variant={variant} state={state} size={28} />
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-body-small-strong">Neo</span>
            <span
              className={cn(
                "truncate text-body-medium",
                state === "failed" ? "text-destructive" : "text-subtle"
              )}
            >
              {line[state]}
            </span>
          </div>
        </div>
        <figcaption className="text-body-small text-subtle">
          Message · 28px · replaces the spinning ring
        </figcaption>
      </figure>

      {/* The composer. */}
      <figure className="flex flex-col gap-2">
        <div className="flex h-12 items-center gap-2.5 rounded-xl border border-border bg-background px-3">
          <NeoAvatar variant={variant} state={state} size={16} />
          <span className="text-subtlest truncate text-body-medium">
            {state === "listening"
              ? "Status of PO/26-27/0043|"
              : "Ask Neo, or / for jobs"}
          </span>
        </div>
        <figcaption className="text-body-small text-subtle">
          Composer · 16px · the smallest it gets
        </figcaption>
      </figure>
    </div>
  )
}

/** The eyes follow the pointer; "Open a record" makes Neo glance at it. */
function LookDemo() {
  const ref = React.useRef<HTMLDivElement>(null)
  const [look, setLook] = React.useState({ x: 0, y: 0 })
  const [record, setRecord] = React.useState(false)
  const timer = React.useRef<number | undefined>(undefined)

  const onMove = (e: React.PointerEvent) => {
    if (record) return
    const r = ref.current?.getBoundingClientRect()
    if (!r) return
    const clamp = (n: number) => Math.max(-1, Math.min(1, n))
    // Relative to the avatar column, so the gaze points at the pointer.
    setLook({
      x: clamp((e.clientX - (r.left + 120)) / 260),
      y: clamp((e.clientY - (r.top + r.height / 2)) / 140),
    })
  }

  const open = () => {
    window.clearTimeout(timer.current)
    setRecord(true)
    setLook({ x: 1, y: 0.2 })
    timer.current = window.setTimeout(() => setLook({ x: 0, y: 0 }), 1400)
  }

  React.useEffect(() => () => window.clearTimeout(timer.current), [])

  return (
    <div
      ref={ref}
      onPointerMove={onMove}
      onPointerLeave={() => !record && setLook({ x: 0, y: 0 })}
      className="grid min-h-[260px] grid-cols-[240px_1fr] overflow-hidden rounded-xl border border-border bg-background"
    >
      <div className="flex flex-col items-center justify-center gap-6 border-r border-border bg-muted p-6">
        <div className="flex items-center gap-6">
          <NeoAvatar variant="eyes" state="idle" size={72} lookAt={look} />
          <NeoAvatar variant="stamp" state="idle" size={72} lookAt={look} />
        </div>
        <button
          type="button"
          onClick={() => (record ? setRecord(false) : open())}
          className="h-9 rounded-md border border-primary bg-primary px-4 text-body-small-strong text-primary-foreground hover:bg-primary-hover"
        >
          {record ? "Close the record" : "Open a record"}
        </button>
      </div>
      <div className="relative p-6">
        {record ? (
          <div className="flex h-full flex-col gap-3 rounded-lg border border-border p-5">
            <span className="text-body-small text-subtle">Purchase order</span>
            <span className="text-heading-xsmall">PO/26-27/0043</span>
            <span className="text-body-medium text-subtle">
              Time Technoplast Ltd · ₹7,08,000.00 · Awaiting goods
            </span>
            <div className="mt-2 grid gap-2">
              {[78, 64, 52].map((w) => (
                <span
                  key={w}
                  className="h-2.5 rounded-full bg-muted"
                  style={{ width: `${w}%` }}
                />
              ))}
            </div>
          </div>
        ) : (
          <span className="text-subtlest absolute inset-0 grid place-items-center text-body-medium">
            The canvas: a record opens here
          </span>
        )}
      </div>
    </div>
  )
}

/** D large, following the pointer, with the reasons beside it. */
function Hero({ state }: { state: NeoAvatarState }) {
  const ref = React.useRef<HTMLDivElement>(null)
  const [look, setLook] = React.useState({ x: 0, y: 0 })
  const [waking, setWaking] = React.useState<NeoAvatarState | null>(null)
  const timer = React.useRef<number | undefined>(undefined)

  const onMove = (e: React.PointerEvent) => {
    const r = ref.current?.getBoundingClientRect()
    if (!r) return
    const clamp = (n: number) => Math.max(-1, Math.min(1, n))
    setLook({
      x: clamp((e.clientX - (r.left + r.width / 2)) / 220),
      y: clamp((e.clientY - (r.top + r.height / 2)) / 160),
    })
  }

  const wake = () => {
    window.clearTimeout(timer.current)
    setWaking("resting")
    timer.current = window.setTimeout(() => setWaking("idle"), 900)
    window.setTimeout(() => setWaking(null), 2400)
  }
  React.useEffect(() => () => window.clearTimeout(timer.current), [])

  const shown = waking ?? state
  return (
    <section
      onPointerMove={onMove}
      onPointerLeave={() => setLook({ x: 0, y: 0 })}
      className="grid overflow-hidden rounded-xl border border-border bg-background lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
    >
      <div
        ref={ref}
        className="flex flex-col items-center justify-center gap-6 border-b border-border bg-muted px-6 py-10 lg:border-r lg:border-b-0"
      >
        <NeoAvatar variant="living" state={shown} size={160} lookAt={look} />
        <div className="flex flex-col items-center gap-1 text-center">
          <span className="text-body-medium-strong">
            {STATE_WORDS[shown][0].toUpperCase() + STATE_WORDS[shown].slice(1)}
          </span>
          <span className="text-body-small text-subtle">{WHEN[shown]}</span>
        </div>
        <button
          type="button"
          onClick={wake}
          className="hover:bg-background-hover h-9 rounded-md border border-border bg-background px-4 text-body-small-strong"
        >
          Wake Neo
        </button>
      </div>
      <div className="flex flex-col gap-5 p-6 lg:p-8">
        <div className="flex flex-col gap-1">
          <span className="text-body-small text-subtle">D · Living N</span>
          <h2 className="text-heading-medium">The logo is the face</h2>
        </div>
        <dl className="grid gap-4 sm:grid-cols-2">
          {REASONS.map(([title, body]) => (
            <div key={title} className="flex flex-col gap-1">
              <dt className="text-body-medium-strong">{title}</dt>
              <dd className="text-body-small text-subtle">{body}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}

const REASONS: [string, string][] = [
  [
    "The N wakes up",
    "At rest Neo is the plain mark. Opened, the diagonal pulls back and the two stems become eyes. A face, without a second logo.",
  ],
  [
    "It ticks, like an accountant",
    "When a run finishes, the same two strokes swing into a tick: the mark every auditor puts against a checked entry.",
  ],
  [
    "It reads line by line",
    "Working, the eyes drop and follow a line sweeping under them: a finger running down a ledger, not a spinner.",
  ],
  [
    "It looks where the work is",
    "The eyes follow what's happening and glance at a record when it opens; the near eye grows a touch, for depth.",
  ],
  [
    "Quiet unless something changes",
    "It blinks on a change of state and now and then. Only thinking and working loop. Reduced motion keeps the poses.",
  ],
  [
    "Cut for 16px",
    "Below 20px the strokes get heavier and sit wider; the reading line and highlight drop out. Same blue and white in both themes.",
  ],
]

/** The story in frames: the N, awake, reading, ticked. */
function Construction() {
  const frames: {
    state: NeoAvatarState
    title: string
    body: string
    doneAs?: "tick" | "smile"
  }[] = [
    {
      state: "resting",
      title: "The mark",
      body: "Two stems and a diagonal, on a squircle.",
    },
    {
      state: "idle",
      title: "Awake",
      body: "Diagonal retracts; stems shorten, thicken and close in.",
    },
    {
      state: "working",
      title: "Reading",
      body: "Eyes drop and track the line under them.",
    },
    {
      state: "done",
      title: "Ticked",
      body: "Left stem becomes the short arm, right the long.",
      doneAs: "tick",
    },
  ]
  return (
    <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {frames.map((f, i) => (
        <li
          key={f.title}
          className="flex flex-col gap-4 rounded-xl border border-border bg-background p-5"
        >
          <span className="text-subtlest text-body-small">Step {i + 1}</span>
          <NeoAvatar
            variant="living"
            state={f.state}
            size={72}
            doneAs={f.doneAs}
          />
          <div className="flex flex-col gap-1">
            <span className="text-body-medium-strong">{f.title}</span>
            <span className="text-body-small text-subtle">{f.body}</span>
          </div>
        </li>
      ))}
    </ol>
  )
}
