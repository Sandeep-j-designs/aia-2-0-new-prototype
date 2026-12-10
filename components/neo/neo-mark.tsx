"use client"

import * as React from "react"
import {
  AnimatePresence,
  motion,
  useAnimate,
  useInView,
  useReducedMotion,
  type Transition,
} from "motion/react"

import { WORKING, type NeoState } from "@/lib/neo/mark-state"
import { cn } from "@/lib/utils"

export type { NeoState } from "@/lib/neo/mark-state"

/**
 * Neo, the cobalt pocket-ledger robot, alive.
 *
 * The four renders (ready, thinking, review, answered) are split into a
 * body, a head and a front layer (the hand or clipboard that sits in front
 * of the head); scripts/neo-character builds them. Any head can sit on any
 * body, at its own tilt, so each state gets its own pose:
 *
 *   body (what the arms do) × head (which way it turns, how it tilts)
 *   × eyes × visor display × a line doodle beside the head
 *
 * The doodles follow the original character study: thin ink line work in
 * the air next to Neo (a thought bubble, a magnifier, a paper plane). STATES
 * is the whole table; no two rows share a pose or a doodle.
 *
 * At 32px and under the rig still poses, but nothing moves, there are no
 * doodles, and a dot or tick says needs-you, failed or done. Reduced motion
 * gets the same still rig.
 */

export type NeoPose = "ready" | "thinking" | "review" | "answered"
const POSES: NeoPose[] = ["ready", "thinking", "review", "answered"]
const SRC = (pose: NeoPose, kind: "head" | "body" | "front" | "visor") =>
  `${process.env.NEXT_PUBLIC_BASE_PATH}/neo/character/${pose}-${kind}.webp`

/** Where each head meets its body, in the renders' 384-unit space. */
const NECK: Record<NeoPose, [number, number]> = {
  ready: [205, 215],
  thinking: [185, 205],
  review: [188, 210],
  answered: [183, 209],
}

/** Width at which the live rig takes over from the still one. */
const RICH_FROM = 48

type EyeShape =
  "open" | "wide" | "narrow" | "half" | "closed" | "low" | "happy" | "mixed"
/** Where the eyes go on their own (a `gaze` prop overrides). */
type Look =
  "around" | "you" | "scan" | "read" | "dart" | "down" | "up" | "rewind"
type Rain = "drift" | "slow" | "fast" | "off" | "frozen" | "rise" | "red"
type Visor = "scan" | "blips" | "dots" | "pulse" | "tick"
type Beat =
  "greet" | "hop" | "lean" | "shrug" | "shake" | "settle" | "step-back"
type Cue = "brand" | "red" | "tick"
type Doodle =
  | "hi"
  | "listen"
  | "caret"
  | "return"
  | "think"
  | "magnifier"
  | "compare"
  | "pencil"
  | "plane"
  | "ask"
  | "zz"
  | "sparkles"
  | "pie"
  | "warn"
  | "stop"
  | "undo"

type Spec = {
  /** Which render's arms. */
  body: NeoPose
  /** Which render's head, and how it sits: tilt in degrees, lift in units (+ = lower). */
  head: NeoPose
  nod?: number
  lift?: number
  eyes: EyeShape
  look: Look
  rain: Rain
  visor?: Visor
  doodle?: Doodle
  /** Whole-body sink, as a share of the height. */
  drop?: number
  sway?: boolean
  /** Breath period in seconds; 0 holds still. */
  breath?: number
  /** Blink gap [min, max] ms and how long the lid stays shut; null = no blinks. */
  blink?: [number, number, number?] | null
  beat?: Beat
  cue?: Cue
  /** Rain on arrival for 1.4s before settling to `rain`. */
  enterRain?: Rain
  /** Eye colour; only failed changes it. */
  eyeColor?: string
}

const EYE = "#aab7fb"

// prettier-ignore
const STATES: Record<NeoState, Spec> = {
  // Around the prompt box: quiet, because these happen all the time.
  idle:        { body: "ready",    head: "ready",                          eyes: "open",   look: "around", rain: "drift" },
  greet:       { body: "answered", head: "ready",    nod: 8,               eyes: "happy",  look: "you",    rain: "off",    doodle: "hi",        beat: "greet", blink: null },
  listening:   { body: "ready",    head: "review",   nod: -10,             eyes: "wide",   look: "you",    rain: "slow",   doodle: "listen",    blink: [3000, 6000] },
  typing:      { body: "thinking", head: "review",   nod: 10,  lift: 3,    eyes: "open",   look: "you",    rain: "off",    doodle: "caret",     blink: [4000, 8000] },
  draft:       { body: "ready",    head: "answered", nod: -4,  lift: -2,   eyes: "open",   look: "you",    rain: "slow",   doodle: "return",    blink: [1800, 3200, 240] },
  // On a run: one pose per kind of work.
  thinking:    { body: "thinking", head: "thinking",                       eyes: "open",   look: "scan",   rain: "fast",   doodle: "think",     sway: true },
  reading:     { body: "ready",    head: "ready",    nod: 14,  lift: 4,    eyes: "narrow", look: "read",   rain: "slow",   doodle: "magnifier", visor: "scan", blink: [3500, 7000] },
  checking:    { body: "review",   head: "ready",    nod: 12,  lift: 3,    eyes: "open",   look: "dart",   rain: "drift",  doodle: "compare",   visor: "blips", blink: [4000, 7000] },
  drafting:    { body: "ready",    head: "thinking", nod: 18,  lift: 4,    eyes: "narrow", look: "down",   rain: "off",    doodle: "pencil",    visor: "dots" },
  syncing:     { body: "answered", head: "thinking", nod: -6,  lift: -2,   eyes: "open",   look: "up",     rain: "rise",   doodle: "plane" },
  "needs-you": { body: "review",   head: "review",                         eyes: "wide",   look: "you",    rain: "off",    doodle: "ask",       visor: "pulse", beat: "lean", cue: "brand", blink: [4000, 7000] },
  paused:      { body: "thinking", head: "ready",    nod: 16,  lift: 5,    eyes: "closed", look: "you",    rain: "frozen", doodle: "zz",        breath: 6, blink: null },
  // How a run ended: rarer, so a bigger beat.
  done:        { body: "answered", head: "answered",                       eyes: "happy",  look: "you",    rain: "off",    doodle: "sparkles",  visor: "tick", beat: "hop", cue: "tick", blink: null },
  partial:     { body: "thinking", head: "answered", nod: 6,               eyes: "mixed",  look: "you",    rain: "drift",  doodle: "pie",       beat: "shrug", blink: null },
  failed:      { body: "ready",    head: "review",   nod: 16,  lift: 8,    eyes: "low",    look: "down",   rain: "red",    doodle: "warn",      beat: "shake", drop: 0.02, cue: "red", eyeColor: "#ff9a9e", blink: [5000, 9000] },
  stopped:     { body: "review",   head: "answered", nod: -4,              eyes: "half",   look: "you",    rain: "off",    doodle: "stop",      beat: "settle", blink: [4000, 8000] },
  undone:      { body: "review",   head: "thinking", nod: -6,              eyes: "open",   look: "rewind", rain: "drift",  doodle: "undo",      enterRain: "rise", beat: "step-back" },
}

// Eye geometry in each head's own 384-unit space, measured off the baked
// eyes. r = tilt in degrees; the head turns a little between renders. The
// answered head was drawn with arcs, so its bars are sized like the others.
type Eye = { x: number; y: number; w: number; h: number; r: number }
const EYES: Record<NeoPose, [Eye, Eye]> = {
  ready: [
    { x: 214.7, y: 149.2, w: 15, h: 29, r: 6 },
    { x: 263.4, y: 154.7, w: 13, h: 27, r: 6 },
  ],
  thinking: [
    { x: 200.5, y: 139.4, w: 15, h: 27, r: -8 },
    { x: 249.5, y: 132.5, w: 13, h: 25, r: -8 },
  ],
  review: [
    { x: 204.4, y: 142.6, w: 15, h: 29, r: -6 },
    { x: 254, y: 136.1, w: 14, h: 27, r: -8 },
  ],
  answered: [
    { x: 194, y: 142, w: 15, h: 27, r: -4 },
    { x: 248.5, y: 133, w: 14, h: 25, r: -6 },
  ],
}
/** Happy arcs share one size whichever head draws them. */
const ARC = { w: 25, h: 19 }

const centre = (p: NeoPose) => {
  const [a, b] = EYES[p]
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, r: (a.r + b.r) / 2 }
}

/** An eye's bar for a shape: size, how far it sits down, extra tilt. */
function bar(e: Eye, shape: EyeShape, i: number) {
  switch (shape) {
    case "wide":
      return { w: e.w * 1.2, h: e.h * 1.12, dy: 0, r: 0 }
    case "narrow":
      return { w: e.w * 1.08, h: e.h * 0.42, dy: e.h * 0.08, r: 0 }
    case "half":
      // lids down: the top of the eye goes flat
      return { w: e.w * 1.08, h: e.h * 0.55, dy: e.h * 0.22, r: 0 }
    case "closed":
      // shut: a flat line
      return { w: e.w * 1.25, h: 4.5, dy: e.h * 0.2, r: 0 }
    case "low":
      // short and slanted, inner ends up
      return {
        w: e.w * 1.6,
        h: e.h * 0.36,
        dy: e.h * 0.25,
        r: i === 0 ? -18 : 18,
      }
    default:
      return { w: e.w, h: e.h, dy: 0, r: 0 }
  }
}
const isArc = (shape: EyeShape, i: number) =>
  shape === "happy" || (shape === "mixed" && i === 0)

// Rain: short fading trails falling down the visor; the mask trims them to
// its shape. Spaced unevenly and timed apart so no two fall in step.
const RAIN = [148, 163, 181, 194, 212, 229, 241, 258, 273, 289].map((x, i) => ({
  x,
  len: 34 + ((i * 13) % 4) * 8,
  dur: 1.7 + ((i * 7) % 5) * 0.35,
  delay: -((i * 11) % 10) * 0.33,
}))

const SPRING: Transition = { type: "spring", stiffness: 320, damping: 26 }
const EASE_OUT = [0.22, 1, 0.36, 1] as const

const rand = (a: number, b: number) => a + Math.random() * (b - a)

/** Where the eyes look, -1..1 on each axis (right, down). */
export type NeoGaze = { x: number; y: number }

export function NeoMark({
  className,
  live,
  state = live ? "thinking" : "idle",
  gaze,
}: {
  className?: string
  /** Shorthand for state="thinking". */
  live?: boolean
  state?: NeoState
  /** Steer the eyes (pointer, the prompt box); null lets Neo look on its own. */
  gaze?: NeoGaze | null
}) {
  state = useDwell(state)
  const ref = React.useRef<HTMLSpanElement>(null)
  const [width, setWidth] = React.useState(0)
  const reduced = useReducedMotion()

  // The size comes from className (and media queries), so measure it.
  React.useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const rich = width >= RICH_FROM && !reduced

  return (
    <span
      ref={ref}
      aria-hidden
      data-neo-state={state}
      className={cn("relative inline-block size-8 flex-none", className)}
    >
      {rich ? (
        <LiveNeo state={state} root={ref} gaze={gaze} />
      ) : (
        <StillNeo state={state} still={!!reduced} />
      )}
    </span>
  )
}

/** The work states that hand back to thinking; each holds long enough to read. */
const HELD: ReadonlySet<NeoState> = new Set([
  "reading",
  "checking",
  "drafting",
  "syncing",
])
const HOLD = 1200

/**
 * Steps can finish in a few hundred ms, too fast to see Neo read or check.
 * A work state stays up for at least HOLD before it gives way to thinking
 * or another kind of work. Anything else (needs you, done, failed) cuts in
 * at once.
 */
function useDwell(state: NeoState): NeoState {
  const [shown, setShown] = React.useState(state)
  const since = React.useRef(0)
  React.useEffect(() => {
    if (state === shown) return
    const left = since.current + HOLD - performance.now()
    const wait = HELD.has(shown) && WORKING.has(state) && left > 0
    const go = () => {
      since.current = performance.now()
      setShown(state)
    }
    if (!wait) return go()
    const t = setTimeout(go, left)
    return () => clearTimeout(t)
  }, [state, shown])
  return shown
}

/** How a head sits on a body: its neck moved onto the body's, then tilted. */
function seat(spec: Spec) {
  const [hx, hy] = NECK[spec.head]
  const [bx, by] = NECK[spec.body]
  return {
    x: `${((bx - hx) / 384) * 100}%`,
    y: `${((by - hy + (spec.lift ?? 0)) / 384) * 100}%`,
    rotate: spec.nod ?? 0,
    originX: hx / 384,
    originY: hy / 384,
  }
}

/** Small sizes and reduced motion: the pose, still, with a cue dot. */
function StillNeo({ state, still }: { state: NeoState; still: boolean }) {
  const spec = STATES[state]
  const s = seat(spec)
  return (
    <>
      <span
        className={cn(
          "absolute inset-0",
          !still && WORKING.has(state) && "neo-mark-bob"
        )}
      >
        <Img src={SRC(spec.body, "body")} />
        <span
          className="absolute inset-0"
          style={{
            transform: `translate(${s.x}, ${s.y}) rotate(${s.rotate}deg)`,
            transformOrigin: `${s.originX * 100}% ${s.originY * 100}%`,
          }}
        >
          <Img src={SRC(spec.head, "head")} />
          <Eyes
            spec={spec}
            state={state}
            active={false}
            look={{ x: 0, y: 0 }}
          />
        </span>
        <Img src={SRC(spec.body, "front")} />
      </span>
      <SmallCue cue={spec.cue} state={state} />
    </>
  )
}

function Img({ src, className }: { src: string; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      alt=""
      src={src}
      draggable={false}
      className={cn("absolute inset-0 size-full object-contain", className)}
    />
  )
}

/**
 * The small mark's cue, bottom right: a brand dot while Neo needs you, a
 * red dot when it failed, a tick for a moment when it's done.
 */
function SmallCue({ cue, state }: { cue?: Cue; state: NeoState }) {
  const [tick, setTick] = React.useState(false)
  React.useEffect(() => {
    if (cue !== "tick") return setTick(false)
    setTick(true)
    const t = setTimeout(() => setTick(false), 1500)
    return () => clearTimeout(t)
  }, [cue, state])
  const show = cue === "brand" || cue === "red" || tick
  return (
    <span
      className={cn(
        "neo-mark-cue pointer-events-none absolute -right-[8%] -bottom-[4%] grid aspect-square w-[42%] min-w-1.5 place-items-center rounded-full ring-1 ring-white transition-[opacity,scale] duration-200 ease-out",
        cue === "red"
          ? "bg-danger"
          : cue === "tick"
            ? "bg-success"
            : "bg-brand",
        show ? "scale-100 opacity-100" : "scale-50 opacity-0"
      )}
    >
      {cue === "tick" && (
        <svg viewBox="0 0 10 10" className="size-[80%] text-white">
          <path
            d="M2.4 5.3 4.2 7 7.6 3.2"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </span>
  )
}

/** The eyes' own movement for a Look: an offset and how to get there. */

type LookAt = { x: number; y: number; t?: Transition; side?: 0 | 1 }

function useLook(look: Look, active: boolean, onDart: () => void): LookAt {
  const [at, setAt] = React.useState<LookAt>({ x: 0, y: 0 })
  const dart = React.useRef(onDart)
  dart.current = onDart

  React.useEffect(() => {
    setAt({ x: 0, y: 0 })
    if (!active) return
    let t: ReturnType<typeof setTimeout>
    const after = (ms: number, f: () => void) => (t = setTimeout(f, ms))

    switch (look) {
      case "around": {
        // a glance somewhere now and then, then back to you
        const glance = () =>
          after(rand(3500, 8000), () => {
            setAt({ x: rand(-6, 6), y: rand(-3, 3) })
            after(rand(900, 1600), () => {
              setAt({ x: 0, y: 0 })
              glance()
            })
          })
        glance()
        break
      }
      case "scan": {
        // reasoning: up and to the side, flicking between two thoughts
        let right = true
        const scan = () =>
          after(rand(1100, 1900), () => {
            right = !right
            setAt({ x: 4 + (right ? 2 : -5), y: -5 + (right ? 0 : -1) })
            scan()
          })
        setAt({ x: 4, y: -5 })
        scan()
        break
      }
      case "read": {
        // a line read left to right, then a snap back one line down
        let line = 0
        const sweep = () => {
          setAt({
            x: -6,
            y: -2 + line * 2.5,
            t: { duration: 0.12, ease: "easeOut" },
          })
          after(140, () => {
            setAt({
              x: 6,
              y: -2 + line * 2.5,
              t: { duration: 1, ease: "linear" },
            })
            after(rand(1050, 1250), () => {
              line = (line + 1) % 3
              sweep()
            })
          })
        }
        sweep()
        break
      }
      case "dart": {
        // comparing: one side, the other, a small nod at each
        let side: 0 | 1 = 0
        const go = () =>
          after(rand(420, 680), () => {
            side = side ? 0 : 1
            setAt({
              x: side ? 5 : -6,
              y: 2,
              side,
              t: { type: "spring", stiffness: 420, damping: 26 },
            })
            dart.current()
            go()
          })
        setAt({ x: -6, y: 2, side: 0 })
        go()
        break
      }
      case "down": {
        // writing: eyes down on the page, moving along the line
        let x = -3
        const write = () =>
          after(rand(280, 480), () => {
            x = x > 3 ? -3 : x + rand(1, 2.2)
            setAt({ x, y: 6, t: { duration: 0.18, ease: "easeOut" } })
            write()
          })
        setAt({ x, y: 6 })
        write()
        break
      }
      case "up":
        setAt({ x: 2, y: -7 })
        break
      case "rewind":
        // after Undo: one sweep back across, right to left
        setAt({ x: 6, y: 0, t: { duration: 0.12 } })
        after(160, () => {
          setAt({ x: -6, y: 0, t: { duration: 0.55, ease: [0.4, 0, 0.2, 1] } })
          after(700, () => setAt({ x: 0, y: 0 }))
        })
        break
    }
    return () => clearTimeout(t)
  }, [look, active])

  return at
}

function LiveNeo({
  state,
  root,
  gaze,
}: {
  state: NeoState
  root: React.RefObject<HTMLSpanElement | null>
  gaze?: NeoGaze | null
}) {
  const spec = STATES[state]
  const inView = useInView(root)
  const [visible, setVisible] = React.useState(true)
  React.useEffect(() => {
    const on = () => setVisible(!document.hidden)
    document.addEventListener("visibilitychange", on)
    return () => document.removeEventListener("visibilitychange", on)
  }, [])
  const active = inView && visible

  // Arrival rain (undone runs it backwards for a moment).
  const [entering, setEntering] = React.useState(false)
  React.useEffect(() => {
    if (!spec.enterRain) return
    setEntering(true)
    const t = setTimeout(() => setEntering(false), 1400)
    return () => clearTimeout(t)
  }, [state, spec.enterRain])
  const rain = entering && spec.enterRain ? spec.enterRain : spec.rain

  const [beat, animateBeat] = useAnimate<HTMLSpanElement>()
  const nod = React.useCallback(() => {
    if (beat.current)
      animateBeat(
        beat.current,
        { y: ["0%", "1.2%", "0%"] },
        { duration: 0.22, ease: "easeOut" }
      )
  }, [animateBeat, beat])
  const look = useLook(spec.look, active, nod)

  // A state change: a squash when the arms change, then the state's beat.
  const prev = React.useRef<NeoState | null>(null)
  React.useEffect(() => {
    const was = prev.current
    prev.current = state
    const el = beat.current
    if (was === null || was === state || !el) return
    const posed = STATES[was].body !== spec.body
    if (posed)
      animateBeat(
        el,
        { scaleY: [1, 0.95, 1.02, 1], scaleX: [1, 1.03, 0.99, 1] },
        { duration: 0.42, ease: EASE_OUT }
      )
    const d = posed ? 0.12 : 0
    const bounce = [0.33, 0, 0.2, 1] as const
    switch (spec.beat) {
      case "greet":
        animateBeat(
          el,
          { y: ["0%", "-7%", "0%"], rotate: [0, -5, 4, 0] },
          { duration: 0.6, delay: d, ease: bounce }
        )
        break
      case "hop":
        animateBeat(
          el,
          { y: ["0%", "-6%", "0%"] },
          { duration: 0.5, delay: d, ease: bounce }
        )
        break
      case "lean":
        animateBeat(
          el,
          { scale: [1, 1.04, 1] },
          { duration: 0.36, delay: d, ease: EASE_OUT }
        )
        break
      case "shrug":
        animateBeat(
          el,
          { y: ["0%", "-2%", "0%"], rotate: [0, 5, -2, 0] },
          { duration: 0.6, delay: d, ease: "easeInOut" }
        )
        break
      case "shake":
        animateBeat(
          el,
          { x: ["0%", "-3%", "3%", "-2%", "1%", "0%"] },
          { duration: 0.45, delay: d + 0.1, ease: "easeOut" }
        )
        break
      case "settle":
        animateBeat(
          el,
          { scaleY: [1, 0.96, 1], scaleX: [1, 1.02, 1] },
          { duration: 0.35, delay: d, ease: EASE_OUT }
        )
        break
      case "step-back":
        animateBeat(
          el,
          { scale: [1, 0.95, 1], x: ["0%", "3%", "0%"] },
          { duration: 0.5, delay: d, ease: EASE_OUT }
        )
        break
    }
  }, [state, spec, beat, animateBeat])

  const looping = active ? Infinity : 0
  const breath = spec.breath ?? 3.6
  const s = seat(spec)

  return (
    <span
      ref={beat}
      className="absolute inset-0"
      style={{ transformOrigin: "50% 92%" }}
    >
      {/* resting sink, per state */}
      <motion.span
        className="absolute inset-0"
        initial={false}
        animate={{ y: `${(spec.drop ?? 0) * 100}%` }}
        transition={{ type: "spring", stiffness: 200, damping: 20 }}
      >
        {/* breath from the feet; a sway while reasoning */}
        <motion.span
          className="absolute inset-0"
          style={{ originX: 0.5, originY: 0.92 }}
          animate={
            active && breath
              ? {
                  scaleY: [1, 1.014, 1],
                  scaleX: [1, 0.996, 1],
                  rotate: spec.sway ? [-1.2, 1.2, -1.2] : 0,
                }
              : { scaleY: 1, scaleX: 1, rotate: 0 }
          }
          transition={{
            scaleY: { duration: breath, repeat: looping, ease: "easeInOut" },
            scaleX: { duration: breath, repeat: looping, ease: "easeInOut" },
            rotate: spec.sway
              ? { duration: 3.2, repeat: looping, ease: "easeInOut" }
              : SPRING,
          }}
        >
          {POSES.map((p) => (
            <Layer key={p} on={p === spec.body} src={SRC(p, "body")} />
          ))}
          {/* the head: moves onto the body's neck and tilts, eyes and all */}
          <motion.span
            className="absolute inset-0"
            initial={false}
            style={{ originX: s.originX, originY: s.originY }}
            animate={{ x: s.x, y: s.y, rotate: s.rotate }}
            transition={{ type: "spring", stiffness: 220, damping: 22 }}
          >
            {POSES.map((p) => (
              <HeadLayer
                key={p}
                pose={p}
                on={p === spec.head}
                active={active}
                rain={rain}
                visor={p === spec.head ? spec.visor : undefined}
                state={state}
                side={look.side}
              />
            ))}
            <Eyes
              spec={spec}
              state={state}
              active={active}
              gaze={gaze}
              look={look}
            />
          </motion.span>
          {POSES.map((p) => (
            <Layer key={p} on={p === spec.body} src={SRC(p, "front")} />
          ))}
        </motion.span>
      </motion.span>
      <Doodles kind={spec.doodle} active={active} />
    </span>
  )
}

/** A body or front layer, crossfading in and out. */
function Layer({ on, src }: { on: boolean; src: string }) {
  return (
    <motion.span
      className="absolute inset-0"
      initial={false}
      animate={
        on
          ? { opacity: 1, filter: "blur(0px)" }
          : { opacity: 0, filter: "blur(2px)" }
      }
      transition={
        on
          ? { duration: 0.22, ease: EASE_OUT }
          : { duration: 0.15, ease: "easeOut" }
      }
    >
      <Img src={src} />
    </motion.span>
  )
}

/** One head: the eyeless render, plus rain and the visor display clipped to its visor. */
function HeadLayer({
  pose,
  on,
  active,
  rain,
  visor,
  state,
  side,
}: {
  pose: NeoPose
  on: boolean
  active: boolean
  rain: Rain
  visor?: Visor
  state: NeoState
  side?: 0 | 1
}) {
  const mask = `url(${SRC(pose, "visor")})`
  const id = React.useId().replace(/:/g, "")
  return (
    <motion.span
      className="absolute inset-0"
      initial={false}
      animate={on ? { opacity: 1 } : { opacity: 0 }}
      transition={
        on
          ? { duration: 0.22, ease: EASE_OUT }
          : { duration: 0.15, ease: "easeOut" }
      }
    >
      <Img src={SRC(pose, "head")} />
      <span
        className="absolute inset-0"
        style={{
          maskImage: mask,
          WebkitMaskImage: mask,
          maskSize: "100% 100%",
          WebkitMaskSize: "100% 100%",
        }}
      >
        <span
          className="neo-rain absolute inset-0"
          data-rain={rain}
          data-paused={!on || !active || undefined}
        >
          <svg viewBox="0 0 384 384" className="size-full overflow-visible">
            {RAIN.map((c) => (
              <line
                key={c.x}
                className="neo-rain-col"
                x1={c.x}
                x2={c.x}
                y1={-c.len}
                y2={0}
                stroke={`url(#rain-${id})`}
                style={
                  {
                    "--rain-dur": `${c.dur}s`,
                    animationDelay: `${c.delay}s`,
                  } as React.CSSProperties
                }
              />
            ))}
            <defs>
              <linearGradient
                id={`rain-${id}`}
                gradientUnits="userSpaceOnUse"
                x1="0"
                x2="0"
                y1="-50"
                y2="0"
              >
                <stop
                  className="neo-rain-tail"
                  offset="0"
                  stopColor="#4a72ff"
                  stopOpacity="0"
                />
                <stop
                  className="neo-rain-head"
                  offset="1"
                  stopColor="#7d9bff"
                />
              </linearGradient>
            </defs>
          </svg>
        </span>
        {visor && (
          <VisorFx
            key={`${visor}-${state}`}
            kind={visor}
            pose={pose}
            active={active}
            side={side}
            id={id}
          />
        )}
      </span>
    </motion.span>
  )
}

/** What the visor shows besides rain, in the visor's own shape. */
function VisorFx({
  kind,
  pose,
  active,
  side,
  id,
}: {
  kind: Visor
  pose: NeoPose
  active: boolean
  side?: 0 | 1
  id: string
}) {
  const c = centre(pose)
  const repeat = active ? Infinity : 0
  return (
    <svg
      viewBox="0 0 384 384"
      className="pointer-events-none absolute inset-0 size-full overflow-visible mix-blend-screen"
    >
      {kind === "scan" && (
        <>
          <defs>
            <linearGradient id={`scan-${id}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#9fb4ff" stopOpacity="0" />
              <stop offset="0.7" stopColor="#9fb4ff" stopOpacity="0.55" />
              <stop offset="1" stopColor="#d6deff" stopOpacity="0.9" />
            </linearGradient>
          </defs>
          {/* a reading bar sliding down the visor */}
          <motion.rect
            x={c.x - 110}
            width={220}
            height={16}
            fill={`url(#scan-${id})`}
            initial={{ y: c.y - 48, opacity: 0 }}
            animate={{ y: [c.y - 48, c.y + 44], opacity: [0, 1, 1, 0] }}
            transition={{
              duration: 1.6,
              repeat,
              ease: "linear",
              times: [0, 0.15, 0.85, 1],
            }}
          />
        </>
      )}
      {kind === "blips" &&
        [0, 1].map((i) => (
          // two marks under the eyes, lit by turns as Neo compares
          <motion.circle
            key={i}
            cx={c.x + (i ? 26 : -26)}
            cy={c.y + 34}
            r={4.5}
            fill="#c3cfff"
            initial={false}
            animate={{
              opacity: side === i ? 1 : 0.22,
              scale: side === i ? 1.15 : 1,
            }}
            style={{ originX: 0.5, originY: 0.5, transformBox: "fill-box" }}
            transition={{ duration: 0.16, ease: "easeOut" }}
          />
        ))}
      {kind === "dots" &&
        [0, 1, 2].map((i) => (
          // typing dots: Neo is writing something up
          <motion.circle
            key={i}
            cx={c.x - 16 + i * 16}
            cy={c.y + 34}
            r={4}
            fill="#c3cfff"
            initial={{ opacity: 0.25 }}
            animate={{ opacity: [0.25, 1, 0.25], y: [0, -3, 0] }}
            transition={{
              duration: 0.9,
              repeat,
              delay: i * 0.15,
              ease: "easeInOut",
            }}
          />
        ))}
      {kind === "tick" && (
        // done: an auditor's tick, drawn once under the eyes
        <motion.path
          d={`M ${c.x - 15} ${c.y + 30} l 9 9 l 20 -19`}
          fill="none"
          stroke="#d6deff"
          strokeWidth={5}
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.35, delay: 0.3, ease: EASE_OUT }}
        />
      )}
      {kind === "pulse" && (
        // the visor lights once: Neo has a question for you
        <motion.rect
          x={0}
          y={0}
          width={384}
          height={384}
          fill="#b8c6ff"
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 0.5, 0] }}
          transition={{ duration: 0.8, delay: 0.15, ease: "easeOut" }}
        />
      )}
    </svg>
  )
}

/** The live eyes: shaped and placed per state, following the head, blinking. */

function Eyes({
  spec,
  state,
  active,
  gaze,
  look,
}: {
  spec: Spec
  state: NeoState
  active: boolean
  gaze?: NeoGaze | null
  look: LookAt
}) {
  const [blink, setBlink] = React.useState(false)
  const glow = `neo-eye-glow-${React.useId().replace(/:/g, "")}`
  const blinks = spec.blink === undefined ? [2500, 6000] : spec.blink
  const [lo, hi, shut = 90] = blinks ?? [0, 0]

  // Blink at the state's pace, sometimes twice.
  React.useEffect(() => {
    if (!active || !blinks) return
    let t: ReturnType<typeof setTimeout>
    const close = (then?: () => void) => {
      setBlink(true)
      t = setTimeout(() => {
        setBlink(false)
        then?.()
      }, shut)
    }
    const next = () => {
      t = setTimeout(
        () => {
          if (Math.random() < 0.2)
            close(() => (t = setTimeout(() => close(next), 140)))
          else close(next)
        },
        rand(lo, hi)
      )
    }
    next()
    return () => {
      clearTimeout(t)
      setBlink(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, state, lo, hi, shut])

  const steered = gaze && spec.eyes !== "happy"

  return (
    <svg
      viewBox="0 0 384 384"
      className="pointer-events-none absolute inset-0 size-full overflow-visible"
    >
      <defs>
        <filter id={glow} x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="4" result="b" />
          <feColorMatrix
            in="b"
            values="0 0 0 0 0.36  0 0 0 0 0.47  0 0 0 0 1  0 0 0 0.9 0"
          />
          <feMerge>
            <feMergeNode />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <motion.g
        filter={`url(#${glow})`}
        animate={
          steered ? { x: gaze.x * 8, y: gaze.y * 6 } : { x: look.x, y: look.y }
        }
        transition={
          steered || !look.t
            ? { type: "spring", stiffness: 180, damping: 20 }
            : look.t
        }
      >
        {EYES[spec.head].map((e, i) => {
          const b = bar(e, spec.eyes, i)
          const arc = isArc(spec.eyes, i)
          return (
            <motion.g
              key={i}
              initial={false}
              animate={{ x: e.x, y: e.y, rotate: e.r }}
              transition={SPRING}
            >
              <motion.g
                style={{ originX: 0.5, originY: 0.5 }}
                animate={{ scaleY: blink ? 0.12 : 1 }}
                transition={{ duration: blink ? 0.06 : 0.12, ease: "easeOut" }}
              >
                {/* the bar: open, wide, narrowed, lidded or low */}
                {/* Motion owns the rect's transform, so the slant sits on a plain g */}
                <g transform={`rotate(${b.r} 0 ${b.dy})`}>
                  <motion.rect
                    fill={spec.eyeColor ?? EYE}
                    initial={false}
                    animate={{
                      x: -b.w / 2,
                      y: -b.h / 2 + b.dy,
                      width: arc ? 0.01 : b.w,
                      height: arc ? 0.01 : b.h,
                      rx: Math.min(b.w, b.h) * 0.45,
                      opacity: arc ? 0 : 1,
                    }}
                    transition={{ duration: 0.2, ease: EASE_OUT }}
                  />
                </g>
                {/* happy: an arc ∩ */}
                <motion.path
                  d={`M ${-ARC.w / 2 + 3} ${ARC.h / 2 - 2} A ${ARC.w / 2 - 3} ${ARC.h - 4} 0 0 1 ${ARC.w / 2 - 3} ${ARC.h / 2 - 2}`}
                  fill="none"
                  stroke={spec.eyeColor ?? EYE}
                  strokeWidth={5.5}
                  strokeLinecap="round"
                  initial={false}
                  animate={{ pathLength: arc ? 1 : 0, opacity: arc ? 1 : 0 }}
                  transition={{
                    duration: 0.28,
                    delay: arc ? 0.1 : 0,
                    ease: EASE_OUT,
                  }}
                />
              </motion.g>
            </motion.g>
          )
        })}
      </motion.g>
    </svg>
  )
}

// Doodles: ink line work in the air beside Neo's head, the way the original
// character study draws a thought bubble or a sparkle. Each one draws itself
// in once; the ones for ongoing work keep a small loop. Drawn in an 80-unit
// box placed top right of the 384 canvas.
const INK = "#26336e"
const ACCENT = "#3651d8"
const ALERT = "#d64545"

type Loop = { animate: Record<string, number[]>; duration: number }
const LOOPS: Partial<Record<Doodle, Loop>> = {
  listen: { animate: { opacity: [1, 0.45, 1] }, duration: 1.4 },
  think: { animate: { y: [0, -3, 0] }, duration: 2.4 },
  magnifier: {
    animate: { x: [0, -6, 0, 4, 0], rotate: [0, -6, 0, 4, 0] },
    duration: 2.6,
  },
  compare: { animate: { x: [0, 2, 0, -2, 0] }, duration: 1.1 },
  pencil: { animate: { x: [0, 5, 10, 0], y: [0, -2, 0, 0] }, duration: 1.2 },
  plane: { animate: { x: [0, 8, 0], y: [0, -6, 0] }, duration: 1.8 },
  zz: { animate: { y: [0, -6, 0], opacity: [1, 0.5, 1] }, duration: 2.8 },
  return: { animate: { y: [0, 2, 0] }, duration: 1.6 },
}

function Doodles({ kind, active }: { kind?: Doodle; active: boolean }) {
  return (
    <svg
      viewBox="0 0 384 384"
      className="pointer-events-none absolute inset-0 size-full overflow-visible"
    >
      <AnimatePresence>
        {kind && (
          <motion.g
            key={kind}
            initial={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.12 } }}
            transform="translate(292 14)"
          >
            <LoopGroup kind={kind} active={active}>
              <DoodleArt kind={kind} active={active} />
            </LoopGroup>
          </motion.g>
        )}
      </AnimatePresence>
    </svg>
  )
}

function LoopGroup({
  kind,
  active,
  children,
}: {
  kind: Doodle
  active: boolean
  children: React.ReactNode
}) {
  const loop = LOOPS[kind]
  if (!loop || !active) return <g>{children}</g>
  return (
    <motion.g
      style={{ originX: 0.5, originY: 0.5, transformBox: "fill-box" }}
      animate={loop.animate}
      transition={{
        duration: loop.duration,
        repeat: Infinity,
        ease: "easeInOut",
        delay: 0.5,
      }}
    >
      {children}
    </motion.g>
  )
}

/** One stroke, drawn in. `i` staggers it after the ones before. */
function Ink({
  d,
  i = 0,
  color = INK,
  width = 5,
  fill,
}: {
  d: string
  i?: number
  color?: string
  width?: number
  fill?: string
}) {
  return (
    <motion.path
      d={d}
      fill={fill ?? "none"}
      stroke={color}
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
      initial={{ pathLength: 0, opacity: 0, fillOpacity: 0 }}
      animate={{ pathLength: 1, opacity: 1, fillOpacity: fill ? 1 : 0 }}
      transition={{
        pathLength: { duration: 0.32, delay: 0.08 + i * 0.07, ease: EASE_OUT },
        opacity: { duration: 0.05, delay: 0.08 + i * 0.07 },
        fillOpacity: { duration: 0.2, delay: 0.3 + i * 0.07 },
      }}
    />
  )
}

/** A dot, popped in. */
function Dot({
  x,
  y,
  r = 3,
  i = 0,
  color = INK,
}: {
  x: number
  y: number
  r?: number
  i?: number
  color?: string
}) {
  return (
    <motion.circle
      cx={x}
      cy={y}
      r={r}
      fill={color}
      style={{ originX: 0.5, originY: 0.5, transformBox: "fill-box" }}
      initial={{ scale: 0 }}
      animate={{ scale: 1 }}
      transition={{ duration: 0.2, delay: 0.12 + i * 0.07, ease: EASE_OUT }}
    />
  )
}

const BUBBLE =
  "M14 6 H62 Q74 6 74 18 V40 Q74 52 62 52 H30 L16 64 L19 52 H14 Q2 52 2 40 V18 Q2 6 14 6 Z"
const star = (x: number, y: number, r: number) =>
  `M${x} ${y - r} C${x + r * 0.12} ${y - r * 0.25} ${x + r * 0.25} ${y - r * 0.12} ${x + r} ${y} C${x + r * 0.25} ${y + r * 0.12} ${x + r * 0.12} ${y + r * 0.25} ${x} ${y + r} C${x - r * 0.12} ${y + r * 0.25} ${x - r * 0.25} ${y + r * 0.12} ${x - r} ${y} C${x - r * 0.25} ${y - r * 0.12} ${x - r * 0.12} ${y - r * 0.25} ${x} ${y - r} Z`

function DoodleArt({ kind, active }: { kind: Doodle; active: boolean }) {
  switch (kind) {
    case "hi": // greet: a speech bubble saying hi
      return (
        <>
          <Ink d={BUBBLE} />
          <Ink d="M22 18 V40 M22 30 Q30 23 36 30 V40" i={1} />
          <Ink d="M46 29 V40" i={2} />
          <Dot x={46} y={21} i={3} />
          <Ink d="M58 17 V32" i={3} />
          <Dot x={58} y={40} i={4} />
        </>
      )
    case "listen": // listening: sound arcs, ear to the box
      return (
        <>
          <Ink d="M10 26 Q20 40 10 54" />
          <Ink d="M24 16 Q40 40 24 64" i={1} />
          <Ink d="M38 6 Q60 40 38 74" i={2} />
        </>
      )
    case "caret": // typing: a bubble with your caret blinking in it
      return (
        <>
          <Ink d={BUBBLE} />
          <Ink d="M16 30 H28 M34 30 H44" i={1} width={4} color={ACCENT} />
          <motion.path
            d="M54 18 V42"
            stroke={INK}
            strokeWidth={5}
            strokeLinecap="round"
            initial={{ opacity: 0 }}
            animate={active ? { opacity: [0, 1, 1, 0, 0] } : { opacity: 1 }}
            transition={
              active
                ? {
                    duration: 1,
                    repeat: Infinity,
                    times: [0, 0.05, 0.5, 0.55, 1],
                    delay: 0.3,
                  }
                : { duration: 0.2 }
            }
          />
        </>
      )
    case "return": // draft: the return key, ready to send
      return (
        <>
          <Ink d="M16 8 H60 Q72 8 72 20 V56 Q72 68 60 68 H16 Q4 68 4 56 V20 Q4 8 16 8 Z" />
          <Ink d="M56 24 V44 H22" i={1} />
          <Ink d="M31 35 L22 44 L31 53" i={2} />
        </>
      )
    case "think": // thinking: a thought bubble with a calculator, from the study
      return (
        <>
          <Dot x={2} y={78} r={3.5} />
          <Dot x={12} y={66} r={5} i={1} />
          <Ink
            d="M22 34 Q14 18 30 12 Q38 0 52 6 Q66 2 72 16 Q84 22 76 36 Q80 50 64 52 Q54 62 40 54 Q24 58 22 46 Q12 42 22 34 Z"
            i={1}
          />
          <Ink
            d="M38 18 H60 Q63 18 63 21 V44 Q63 47 60 47 H38 Q35 47 35 44 V21 Q35 18 38 18 Z"
            i={2}
            width={4}
          />
          <Ink d="M40 24 H58" i={3} width={4} color={ACCENT} />
          {[0, 1, 2].map((c) =>
            [0, 1].map((r) => (
              <Dot key={`${c}${r}`} x={42 + c * 7} y={33 + r * 7} r={2} i={4} />
            ))
          )}
        </>
      )
    case "magnifier": // reading: a magnifying glass over the page
      return (
        <>
          <Ink d="M34 10 A20 20 0 1 1 33.9 10 Z" />
          <Ink d="M48 44 L66 62" i={1} width={8} />
          <Ink d="M24 22 Q28 16 36 16" i={2} width={3.5} color={ACCENT} />
        </>
      )
    case "compare": // checking: two pages, matched both ways
      return (
        <>
          <Ink d="M2 12 H26 V50 H2 Z" />
          <Ink d="M48 12 H72 V50 H48 Z" i={1} />
          <Ink
            d="M8 22 H20 M8 30 H20 M8 38 H16 M54 22 H66 M54 30 H66 M54 38 H62"
            i={2}
            width={3}
            color={ACCENT}
          />
          <Ink d="M30 24 H44 M40 20 L44 24 L40 28" i={3} width={4} />
          <Ink d="M44 40 H30 M34 36 L30 40 L34 44" i={4} width={4} />
        </>
      )
    case "pencil": // drafting: a pencil writing a line
      return (
        <>
          <Ink d="M20 56 L54 22 L64 32 L30 66 Z" />
          <Ink d="M20 56 L14 72 L30 66" i={1} />
          <Ink d="M48 28 L58 38" i={2} width={4} />
          <Ink d="M10 80 Q18 74 26 80 T42 80" i={3} width={4} color={ACCENT} />
        </>
      )
    case "plane": // syncing: a paper plane off to Tally
      return (
        <>
          <Ink d="M8 40 L74 10 L50 66 L38 46 Z" />
          <Ink d="M38 46 L74 10" i={1} />
          <motion.path
            d="M4 74 Q14 58 30 58"
            fill="none"
            stroke={ACCENT}
            strokeWidth={4}
            strokeLinecap="round"
            strokeDasharray="4 7"
            initial={{ opacity: 0 }}
            animate={
              active
                ? { opacity: 1, strokeDashoffset: [0, -22] }
                : { opacity: 1 }
            }
            transition={
              active
                ? {
                    opacity: { duration: 0.2 },
                    strokeDashoffset: {
                      duration: 0.8,
                      repeat: Infinity,
                      ease: "linear",
                    },
                  }
                : { duration: 0.2 }
            }
          />
        </>
      )
    case "ask": // needs you: a bubble with a person and a tick, from the study
      return (
        <>
          <Ink d={BUBBLE} />
          <Ink d="M24 16 A7 7 0 1 1 23.9 16 Z" i={1} width={4} />
          <Ink d="M12 44 Q24 30 36 44" i={2} width={4} />
          <Ink d="M44 30 L51 37 L64 22" i={3} color={ACCENT} />
        </>
      )
    case "zz": // paused: dozing
      return (
        <>
          <Ink d="M6 54 H20 L6 68 H20" width={4} />
          <Ink d="M28 28 H48 L28 48 H48" i={1} />
          <Ink d="M56 2 H72 L56 18 H72" i={2} width={4} />
        </>
      )
    case "sparkles": // done: sparkles, the study's finishing touch
      return (
        <>
          <Ink d={star(40, 34, 20)} fill={ACCENT} color={ACCENT} width={2} />
          <Ink
            d={star(70, 8, 8)}
            fill={ACCENT}
            color={ACCENT}
            width={2}
            i={1}
          />
          <Ink
            d={star(10, 62, 6)}
            fill={ACCENT}
            color={ACCENT}
            width={2}
            i={2}
          />
        </>
      )
    case "pie": // partial: a pie, half done
      return (
        <>
          <Ink d="M38 12 A26 26 0 1 1 37.9 12 Z" />
          <Ink
            d="M38 38 V12 A26 26 0 0 1 38 64 Z"
            i={1}
            fill={ACCENT}
            color={ACCENT}
            width={2}
          />
        </>
      )
    case "warn": // failed: a red warning sign
      return (
        <>
          <Ink d="M38 6 L72 64 H4 Z" color={ALERT} />
          <Ink d="M38 26 V44" i={1} color={ALERT} />
          <Dot x={38} y={54} r={3.5} i={2} color={ALERT} />
        </>
      )
    case "stop": // stopped: the stop square in a ring
      return (
        <>
          <Ink d="M38 8 A30 30 0 1 1 37.9 8 Z" />
          <Ink d="M28 28 H48 V48 H28 Z" i={1} fill={INK} width={3} />
        </>
      )
    case "undo": // undone: an arrow turning back
      return (
        <>
          <Ink d="M14 42 A24 24 0 1 0 30 18" />
          <Ink d="M30 6 L28 20 L42 24" i={1} />
        </>
      )
  }
}
