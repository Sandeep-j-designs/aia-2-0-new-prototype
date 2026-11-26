"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { NeoCharacter, POSE_WORDS, type NeoPose } from "./character"

/** Every pose, the flow that calls for it, and what triggers it. */
const SHEET: { pose: NeoPose; flow: string; when: string }[] = [
  {
    pose: "resting",
    flow: "Anywhere",
    when: "Neo isn't open. Glasses up on its forehead, dozing.",
  },
  {
    pose: "hello",
    flow: "Welcome, first open",
    when: "Meet Neo, or the first open of the day.",
  },
  {
    pose: "idle",
    flow: "Chat",
    when: "Open, nothing running. Blinks, follows what's happening.",
  },
  {
    pose: "listening",
    flow: "Composer",
    when: "You're typing. Leans in, eyes on what you write.",
  },
  {
    pose: "thinking",
    flow: "Any request",
    when: "Working out what you asked. Taps the pencil on its chin.",
  },
  {
    pose: "reading",
    flow: "Bill upload, document intake",
    when: "Reading a file you dropped in. Glasses down the nose.",
  },
  {
    pose: "checking",
    flow: "Bill vs PO differences",
    when: "A rate, quantity or tax doesn't agree. Peers over its glasses.",
  },
  {
    pose: "drafting",
    flow: "Create or edit a PO, SO",
    when: "Preparing a record. Clipboard and pencil.",
  },
  {
    pose: "receiving",
    flow: "Receipt note (GRN)",
    when: "Recording goods in. A carton with tally marks.",
  },
  {
    pose: "matching",
    flow: "Match bills to POs",
    when: "Pairing documents. Eyes go back and forth.",
  },
  {
    pose: "needs-you",
    flow: "Decision sheet, approvals",
    when: "A choice is yours. Holds up the card; amber dot.",
  },
  {
    pose: "syncing",
    flow: "Sync to Tally",
    when: "Sending records. Paper planes, off to Tally.",
  },
  {
    pose: "done",
    flow: "Any run that finished",
    when: "Ticks it off in the air.",
  },
  {
    pose: "late",
    flow: "Late orders, What needs me",
    when: "Something is past its date. Checks its watch.",
  },
  {
    pose: "undo",
    flow: "Undo",
    when: "Reversing a run. The pencil turns to the eraser.",
  },
  {
    pose: "all-clear",
    flow: "Nothing waiting",
    when: "The desk is clear. Leans back with a cutting chai.",
  },
  {
    pose: "failed",
    flow: "Sync failed, a step failed",
    when: "Glasses crooked, scratching its head; red dot.",
  },
]

const TRAITS: [string, string][] = [
  [
    "A book-keeper, not a robot",
    "A small blue bean with round reading glasses: the colleague who checks everything twice, a little fussy, never in a hurry.",
  ],
  [
    "The glasses do the acting",
    "Down the nose to read, peered over when a number is off, pushed up on its forehead when it dozes, crooked when something breaks.",
  ],
  [
    "One pencil, four jobs",
    "Writes the draft, taps its chin while thinking, ticks off what's done, and flips to the eraser for Undo.",
  ],
  [
    "A prop for every flow",
    "Paper to read, two papers to match, a carton to receive, a card to ask you, paper planes to Tally, a watch when it's late.",
  ],
  [
    "Its hair is the N",
    "The tuft is the logo's N, so the character carries the brand without a badge.",
  ],
  [
    "Chai when the desk is clear",
    "The one moment it's allowed to be smug. A cutting chai, leaning back.",
  ],
]

/** Which pose the live engine would show, by what Neo is doing. */
const MAPPING: [string, string][] = [
  ["Run starts, reading the request", "thinking"],
  ["Step tool read / lookup / upload", "reading"],
  ["Step tool check, or a flag is raised", "checking"],
  ["Step tool prepare / write", "drafting (receiving for receipt notes)"],
  ["Step tool match", "matching"],
  ["Step tool sync", "syncing"],
  ["Run waits on a card or decision sheet", "needs-you"],
  ["Run done / partial", "done"],
  ["Run failed, or a sync came back failed", "failed"],
  ["Undo pressed", "undo"],
  ["What needs me: late items lead", "late"],
  ["What needs me: nothing waiting", "all-clear"],
  ["Panel closed", "resting"],
]

export function NeoCharacterSheet() {
  const [pose, setPose] = React.useState<NeoPose>("hello")
  const [look, setLook] = React.useState({ x: 0, y: 0 })
  const ref = React.useRef<HTMLDivElement>(null)

  const onMove = (e: React.PointerEvent) => {
    const r = ref.current?.getBoundingClientRect()
    if (!r) return
    const clamp = (n: number) => Math.max(-1, Math.min(1, n))
    setLook({
      x: clamp((e.clientX - (r.left + r.width / 2)) / 240),
      y: clamp((e.clientY - (r.top + r.height / 2)) / 180),
    })
  }
  const meta = SHEET.find((s) => s.pose === pose)!

  return (
    <main className="flex flex-col gap-10 bg-background p-page pb-16 text-foreground">
      <header className="flex flex-col gap-1">
        <h1 className="text-heading-small">Neo, the character</h1>
        <p className="max-w-[680px] text-body-medium text-subtle">
          A pose for every job Neo does in the flows. Pick one, or hover the
          stage: when Neo is free, it watches the pointer.
        </p>
      </header>

      <section
        onPointerMove={onMove}
        onPointerLeave={() => setLook({ x: 0, y: 0 })}
        className="grid overflow-hidden rounded-xl border border-border lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
      >
        <div
          ref={ref}
          className="flex flex-col items-center justify-center gap-5 border-b border-border bg-muted px-6 py-8 lg:border-r lg:border-b-0"
        >
          <NeoCharacter pose={pose} size={220} lookAt={look} />
          <div className="flex flex-col items-center gap-1 text-center">
            <span className="text-body-medium-strong">{POSE_WORDS[pose]}</span>
            <span className="text-body-small text-subtle">{meta.flow}</span>
          </div>
        </div>
        <div className="flex flex-col gap-6 p-6 lg:p-8">
          <div
            role="radiogroup"
            aria-label="Pose"
            className="flex flex-wrap gap-1.5"
          >
            {SHEET.map((s) => (
              <button
                key={s.pose}
                type="button"
                role="radio"
                aria-checked={pose === s.pose}
                onClick={() => setPose(s.pose)}
                className={cn(
                  "h-8 rounded-md border px-3 text-body-small transition-colors",
                  pose === s.pose
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background hover:bg-muted"
                )}
              >
                {POSE_WORDS[s.pose]}
              </button>
            ))}
          </div>
          <p className="text-body-medium text-subtle">{meta.when}</p>
          <dl className="grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
            {TRAITS.map(([title, body]) => (
              <div key={title} className="flex flex-col gap-1">
                <dt className="text-body-medium-strong">{title}</dt>
                <dd className="text-body-small text-subtle">{body}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-heading-xsmall">Every pose, by flow</h2>
          <p className="text-body-small text-subtle">
            Each one holds its pose and loops while it lasts.
          </p>
        </div>
        <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {SHEET.map((s) => (
            <li key={s.pose}>
              <button
                type="button"
                onClick={() => {
                  setPose(s.pose)
                  window.scrollTo({ top: 0, behavior: "smooth" })
                }}
                className="flex h-full w-full flex-col items-center gap-3 rounded-xl border border-border bg-background p-4 text-center transition-colors hover:bg-muted"
              >
                <NeoCharacter pose={s.pose} size={104} />
                <span className="flex flex-col gap-0.5">
                  <span className="text-body-small-strong">
                    {POSE_WORDS[s.pose]}
                  </span>
                  <span className="text-body-small text-subtle">{s.flow}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-0.5">
            <h2 className="text-heading-xsmall">Small sizes</h2>
            <p className="text-body-small text-subtle">
              At 28px and under it becomes a head: tuft, glasses, mouth.
            </p>
          </div>
          {[false, true].map((dark) => (
            <div
              key={String(dark)}
              className={cn(
                "flex flex-wrap items-center gap-6 rounded-xl border border-border bg-background p-5",
                dark && "dark"
              )}
            >
              {(
                ["idle", "thinking", "needs-you", "done", "failed"] as const
              ).map((p) => (
                <span key={p} className="flex items-end gap-3">
                  <NeoCharacter pose={p} size={16} />
                  <NeoCharacter pose={p} size={24} />
                  <NeoCharacter pose={p} size={44} />
                </span>
              ))}
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-0.5">
            <h2 className="text-heading-xsmall">What drives it</h2>
            <p className="text-body-small text-subtle">
              The engine already reports these; nothing new to track.
            </p>
          </div>
          <div className="overflow-hidden rounded-xl border border-border">
            <table className="w-full text-left">
              <tbody>
                {MAPPING.map(([when, pose]) => (
                  <tr
                    key={when}
                    className="border-b border-border last:border-0"
                  >
                    <td className="px-4 py-2 text-body-small">{when}</td>
                    <td className="px-4 py-2 font-mono text-body-small text-subtle">
                      {pose}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-heading-xsmall">In place</h2>
          <p className="text-body-small text-subtle">
            The top bar and composer use the head; a message uses the full
            character only while a job runs.
          </p>
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <figure className="flex flex-col gap-2">
            <div className="flex h-12 items-center justify-end rounded-xl bg-(image:--aia-gradient-top-bar) px-3">
              <span className="dark flex h-8 items-center gap-2 rounded-md bg-white/10 pr-3 pl-1.5 text-body-small-strong text-foreground">
                <NeoCharacter pose={pose} size={22} />
                Neo
              </span>
            </div>
            <figcaption className="text-body-small text-subtle">
              Top bar · head, 22px
            </figcaption>
          </figure>
          <figure className="flex flex-col gap-2">
            <div className="flex items-center gap-3 rounded-xl border border-border bg-background p-3">
              <NeoCharacter pose={pose} size={56} />
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-body-small-strong">Neo</span>
                <span className="truncate text-body-medium text-subtle">
                  {meta.when.split(".")[0]}
                </span>
              </div>
            </div>
            <figcaption className="text-body-small text-subtle">
              Message, while a job runs · full, 56px
            </figcaption>
          </figure>
          <figure className="flex flex-col gap-2">
            <div className="flex h-12 items-center gap-2.5 rounded-xl border border-border bg-background px-3">
              <NeoCharacter
                pose={pose === "listening" ? "listening" : "idle"}
                size={20}
              />
              <span className="text-subtlest truncate text-body-medium">
                Ask Neo, or / for jobs
              </span>
            </div>
            <figcaption className="text-body-small text-subtle">
              Composer · head, 20px
            </figcaption>
          </figure>
        </div>
      </section>
    </main>
  )
}
