"use client"

import * as React from "react"
import {
  motion,
  useReducedMotion,
  type Transition,
  type TargetAndTransition,
} from "motion/react"

import { cn } from "@/lib/utils"

/**
 * Neo's avatar: one face for every state a run can be in. It moves only
 * when its state changes (plus a rare blink); thinking and working loop
 * while they last, because that is the "busy" signal the spinner used to
 * give. Reduced motion keeps the poses and drops every loop.
 *
 * Four directions live here for the /dev/neo-avatar gallery:
 * A `mark` (the N comes alive), B `eyes` (eyes on the tile),
 * C `stamp` (a rubber stamp with a face) and D `living`, the worked-out
 * one: the N's strokes are the face.
 */
export type NeoAvatarState =
  /** Neo isn't open: the plain mark. Only D draws it differently. */
  | "resting"
  | "idle"
  | "listening"
  | "thinking"
  | "working"
  | "needs-you"
  | "done"
  | "failed"

export type NeoAvatarVariant = "mark" | "eyes" | "stamp" | "living"

export type NeoAvatarProps = {
  state?: NeoAvatarState
  variant?: NeoAvatarVariant
  /** Rendered size in px. */
  size?: number
  /** Where to look, each axis −1…1 (left/up negative). Idle poses only. */
  lookAt?: { x: number; y: number }
  className?: string
  label?: string
  /** D only: hold "done" on the tick, or on the smile, instead of playing both. */
  doneAs?: "tick" | "smile"
}

/**
 * Pinned to the light-mode Foundations values, like the logo: Neo is the
 * same blue tile with white features in every theme, so dark mode doesn't
 * turn it pale blue with black eyes.
 */
const TILE = "#3654b5" // background-brand-bold (light)
const TILE_EDGE = "#162553" // background-brand-boldest (light)
const TILE_FAILED = "#bc0713" // background-danger-bold (light)
const INK = "#ffffff"
const BADGE = "#f4a552" // background-warning-bold (light)

const SPRING: Transition = { type: "spring", stiffness: 420, damping: 30 }
const SOFT: Transition = { type: "spring", stiffness: 220, damping: 24 }

export function NeoAvatar({
  state = "idle",
  variant = "eyes",
  size = 32,
  lookAt,
  className,
  label,
  doneAs,
}: NeoAvatarProps) {
  const Face =
    variant === "mark"
      ? Mark
      : variant === "stamp"
        ? Stamp
        : variant === "living"
          ? Living
          : Eyes
  return (
    <span
      role="img"
      aria-label={label ?? `Neo, ${STATE_WORDS[state]}`}
      className={cn("relative inline-grid flex-none", className)}
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 32 32" width={size} height={size} overflow="visible">
        <Face state={state} lookAt={lookAt} size={size} doneAs={doneAs} />
      </svg>
      {state === "needs-you" && <Badge size={size} />}
    </span>
  )
}

export const STATE_WORDS: Record<NeoAvatarState, string> = {
  resting: "at rest",
  idle: "ready",
  listening: "listening",
  thinking: "thinking",
  working: "working",
  "needs-you": "needs you",
  done: "done",
  failed: "something failed",
}

/** The "needs you" dot: amber, ringed in the page colour so it cuts out. */
function Badge({ size }: { size: number }) {
  const d = Math.min(16, Math.max(6, Math.round(size * 0.3)))
  return (
    <motion.span
      aria-hidden
      initial={{ scale: 0 }}
      animate={{ scale: 1 }}
      transition={SPRING}
      className="absolute rounded-full"
      style={{
        width: d,
        height: d,
        right: -d * 0.3,
        top: -d * 0.3,
        background: BADGE,
        boxShadow: `0 0 0 ${Math.max(1.5, size / 24)}px var(--background)`,
      }}
    />
  )
}

type FaceProps = {
  state: NeoAvatarState
  lookAt?: { x: number; y: number }
  size: number
  doneAs?: "tick" | "smile"
}

/** The rounded tile every direction but the stamp stands on. */
function Tile({ state }: { state: NeoAvatarState }) {
  return (
    <motion.rect
      x={0}
      y={0}
      width={32}
      height={32}
      rx={9}
      initial={false}
      animate={{ fill: state === "failed" ? TILE_FAILED : TILE }}
      transition={{ duration: 0.2 }}
    />
  )
}

/** Blinks every few seconds while `on`; returns whether the eyes are shut. */
function useBlink(on: boolean) {
  const [shut, setShut] = React.useState(false)
  React.useEffect(() => {
    if (!on) return
    let t: number
    const next = () => {
      t = window.setTimeout(
        () => {
          setShut(true)
          t = window.setTimeout(() => {
            setShut(false)
            next()
          }, 120)
        },
        2800 + Math.random() * 3200
      )
    }
    next()
    return () => window.clearTimeout(t)
  }, [on])
  return on && shut
}

// ---------------------------------------------------------------------------
// B. Eyes

type EyePose = {
  x: number
  y: number
  w: number
  h: number
  /** Happy squint: arcs instead of pills. */
  arc?: boolean
}

const EYE_POSES: Record<NeoAvatarState, EyePose> = {
  resting: { x: 0, y: 0, w: 4, h: 9 },
  idle: { x: 0, y: 0, w: 4, h: 9 },
  listening: { x: 0, y: -1, w: 4.2, h: 10 },
  thinking: { x: 2.4, y: -3, w: 3.8, h: 7 },
  working: { x: 0, y: 3, w: 4, h: 5.5 },
  "needs-you": { x: 0, y: -0.5, w: 4.6, h: 10.5 },
  done: { x: 0, y: -1, w: 5, h: 3, arc: true },
  failed: { x: 0, y: 1.5, w: 5.4, h: 1.8 },
}

/** Loops that run while the state lasts. */
const EYE_LOOPS: Partial<Record<NeoAvatarState, TargetAndTransition>> = {
  thinking: {
    x: [2.4, -2.4, -2.4, 2.4, 2.4],
    transition: {
      duration: 3.2,
      times: [0, 0.2, 0.5, 0.7, 1],
      repeat: Infinity,
      ease: "easeInOut",
    },
  },
  working: {
    x: [-1.6, 1.6, -1.6],
    transition: { duration: 1.4, repeat: Infinity, ease: "easeInOut" },
  },
}

function Eyes({ state, lookAt }: FaceProps) {
  const reduce = useReducedMotion()
  const pose = EYE_POSES[state]
  const follows = state === "idle" || state === "needs-you" || state === "done"
  const blink = useBlink(!reduce && (state === "idle" || state === "listening"))
  const loop = reduce ? undefined : EYE_LOOPS[state]
  const dx = follows && lookAt ? lookAt.x * 3 : 0
  const dy = follows && lookAt ? lookAt.y * 2.5 : 0
  const h = blink ? 1.2 : pose.h

  return (
    <>
      <Tile state={state} />
      {/* The pair moves together; a loop rides on top of the pose. */}
      <motion.g
        initial={false}
        animate={
          loop ? { ...loop, y: pose.y } : { x: pose.x + dx, y: pose.y + dy }
        }
        transition={loop ? undefined : SOFT}
      >
        {/* A one-off hop when Neo starts needing you. */}
        <motion.g
          key={state === "needs-you" ? "hop" : "still"}
          initial={state === "needs-you" && !reduce ? { y: -2.5 } : false}
          animate={{ y: 0 }}
          transition={{ type: "spring", stiffness: 500, damping: 12 }}
        >
          {[12, 20].map((cx) => (
            <React.Fragment key={cx}>
              <motion.rect
                initial={false}
                animate={{
                  x: cx - pose.w / 2,
                  y: 16 - h / 2,
                  width: pose.w,
                  height: h,
                  rx: Math.min(pose.w, h) / 2,
                  opacity: pose.arc ? 0 : 1,
                }}
                transition={blink ? { duration: 0.06 } : SPRING}
                fill={INK}
              />
              <motion.path
                d={`M${cx - 2.6} 17.2 Q${cx} 13.4 ${cx + 2.6} 17.2`}
                stroke={INK}
                strokeWidth={2.4}
                strokeLinecap="round"
                fill="none"
                initial={false}
                animate={{
                  opacity: pose.arc ? 1 : 0,
                  pathLength: pose.arc ? 1 : 0,
                }}
                transition={{ duration: 0.22, ease: "easeOut" }}
              />
            </React.Fragment>
          ))}
        </motion.g>
      </motion.g>
    </>
  )
}

// ---------------------------------------------------------------------------
// A. The mark comes alive

const N_PATH =
  "M9.3 22.5V11.4C9.3 10.2 10 9.9 10.8 10.8L21.2 21.2C22 22.1 22.7 21.8 22.7 20.6V9.5"
const CHECK_PATH = "M9.5 16.5L14 21L22.5 11.5"
const CROSS_PATH = "M11 11L21 21M21 11L11 21"

function Mark({ state }: FaceProps) {
  const reduce = useReducedMotion()
  const glyph = state === "done" ? "check" : state === "failed" ? "cross" : "n"
  const stroke = {
    stroke: INK,
    strokeWidth: 2.9,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    fill: "none",
  }

  // Thinking: a short dash travels along the N. Working: the N draws
  // itself over and over. Both fall back to the plain N.
  const nAnimate: TargetAndTransition =
    reduce || glyph !== "n"
      ? { pathLength: 1, pathOffset: 0, opacity: glyph === "n" ? 1 : 0 }
      : state === "thinking"
        ? {
            pathLength: 0.32,
            pathOffset: [0, 0.68, 0],
            opacity: 1,
            transition: {
              pathOffset: {
                duration: 2.2,
                repeat: Infinity,
                ease: "easeInOut",
              },
              pathLength: SOFT,
            },
          }
        : state === "working"
          ? {
              pathLength: [0, 1, 1],
              pathOffset: [0, 0, 1],
              opacity: 1,
              transition: {
                duration: 1.6,
                times: [0, 0.55, 1],
                repeat: Infinity,
                ease: "easeInOut",
              },
            }
          : { pathLength: 1, pathOffset: 0, opacity: 1 }

  return (
    <>
      <Tile state={state} />
      {/* Listening and needing you lift the glyph a touch. */}
      <motion.g
        initial={false}
        animate={{
          scale: state === "listening" || state === "needs-you" ? 1.08 : 1,
        }}
        style={{ transformOrigin: "16px 16px" }}
        transition={SPRING}
      >
        {/* A faint track under the travelling dash, so the N stays legible. */}
        <motion.path
          d={N_PATH}
          {...stroke}
          initial={false}
          animate={{
            opacity:
              glyph === "n" &&
              !reduce &&
              (state === "thinking" || state === "working")
                ? 0.32
                : 0,
          }}
        />
        <motion.path
          key={`n-${state}`}
          d={N_PATH}
          {...stroke}
          initial={false}
          animate={nAnimate}
        />
        <motion.path
          d={CHECK_PATH}
          {...stroke}
          initial={false}
          animate={{
            pathLength: glyph === "check" ? 1 : 0,
            opacity: glyph === "check" ? 1 : 0,
          }}
          transition={{ duration: 0.3, ease: "easeOut" }}
        />
        <motion.path
          d={CROSS_PATH}
          {...stroke}
          initial={false}
          animate={{
            pathLength: glyph === "cross" ? 1 : 0,
            opacity: glyph === "cross" ? 1 : 0,
          }}
          transition={{ duration: 0.25, ease: "easeOut" }}
        />
      </motion.g>
    </>
  )
}

// ---------------------------------------------------------------------------
// C. The stamp

function Stamp({ state, lookAt }: FaceProps) {
  const reduce = useReducedMotion()
  const fill = state === "failed" ? TILE_FAILED : TILE
  const blink = useBlink(!reduce && (state === "idle" || state === "listening"))
  const follows = state === "idle" || state === "needs-you"
  const pose = EYE_POSES[state]
  const eyeH = blink ? 1 : Math.min(pose.h * 0.62, 6)
  const eyeW = pose.w * 0.7
  const dx = follows && lookAt ? lookAt.x * 2 : pose.x * 0.6
  const dy = follows && lookAt ? lookAt.y * 1.2 : pose.y * 0.35

  // The body: working stamps down and up; thinking rocks; failed tips over.
  const body: TargetAndTransition = reduce
    ? { y: 0, rotate: state === "failed" ? 14 : 0 }
    : state === "working"
      ? {
          y: [0, 3.2, 0, 0],
          rotate: 0,
          transition: {
            y: {
              duration: 1.1,
              times: [0, 0.22, 0.5, 1],
              repeat: Infinity,
              ease: "easeInOut",
            },
            rotate: SPRING,
          },
        }
      : state === "thinking"
        ? {
            y: 0,
            rotate: [-6, 6, -6],
            transition: {
              rotate: { duration: 2.4, repeat: Infinity, ease: "easeInOut" },
              y: SPRING,
            },
          }
        : state === "done"
          ? {
              y: [0, 3.2, 0],
              rotate: 0,
              transition: { y: { duration: 0.45 }, rotate: SPRING },
            }
          : state === "failed"
            ? { y: 0, rotate: 14, transition: SPRING }
            : state === "needs-you"
              ? {
                  y: [0, -3, 0],
                  rotate: 0,
                  transition: {
                    y: { duration: 0.4, ease: "easeOut" },
                    rotate: SPRING,
                  },
                }
              : { y: 0, rotate: 0, transition: SPRING }

  return (
    <>
      {/* The pad it stamps on. */}
      <rect
        x={3}
        y={27.5}
        width={26}
        height={3}
        rx={1.5}
        fill="var(--aia-border)"
      />
      <motion.g
        initial={false}
        animate={body}
        style={{ transformOrigin: "16px 27px" }}
      >
        <circle cx={16} cy={5.5} r={4.2} fill={fill} />
        <rect x={13.6} y={8} width={4.8} height={5} fill={fill} />
        <rect x={5} y={12} width={22} height={11.5} rx={4} fill={fill} />
        <rect x={3.5} y={23} width={25} height={4} rx={1.6} fill={fill} />
        <rect
          x={3.5}
          y={23}
          width={25}
          height={1}
          fill={TILE_EDGE}
          opacity={0.5}
        />
        <motion.g initial={false} animate={{ x: dx, y: dy }} transition={SOFT}>
          {[12.4, 19.6].map((cx) =>
            pose.arc ? (
              <path
                key={cx}
                d={`M${cx - 2} 18.6 Q${cx} 15.8 ${cx + 2} 18.6`}
                stroke={INK}
                strokeWidth={2}
                strokeLinecap="round"
                fill="none"
              />
            ) : (
              <motion.rect
                key={cx}
                initial={false}
                animate={{
                  x: cx - eyeW / 2,
                  y: 17.7 - eyeH / 2,
                  width: eyeW,
                  height: eyeH,
                  rx: Math.min(eyeW, eyeH) / 2,
                }}
                transition={blink ? { duration: 0.06 } : SPRING}
                fill={INK}
              />
            )
          )}
        </motion.g>
      </motion.g>
    </>
  )
}

// ---------------------------------------------------------------------------
// D. Living N: the worked-out direction.
//
// The idea: the N's two stems *are* Neo's eyes. At rest Neo is the logo.
// When it's opened, the diagonal retracts and the stems shorten into eyes:
// the mark wakes up. Every expression is built from those same strokes, so
// the face never stops being the brand:
//
//   resting  → the N
//   idle     → two eyes, blinking now and then, looking where things happen
//   thinking → glance up, one eye narrower: weighing something
//   working  → eyes down, reading along a line that sweeps under them,
//              the way an accountant runs a finger down a ledger
//   needs-you→ eyes wide at you, a double blink, the amber dot
//   done     → the two strokes swing into a tick (an auditor's tick mark),
//              then settle into a smile
//   failed   → the strokes lie flat and droop; the tile turns red; one shake
//
// Built on a 32-unit grid with a squircle tile. Below 20px it switches to a
// small-size cut: heavier strokes, wider set, no reading line or highlight.

/** One stroke of the N: a centred line, moved, turned and resized. */
type Stroke = {
  /** Centre. */
  x: number
  y: number
  /** Length between the round caps. */
  l: number
  /** Thickness. */
  w: number
  /** Degrees, clockwise. */
  r: number
  o?: number
}

type LivingPose = {
  left: Stroke
  right: Stroke
  diagonal: boolean
  /** Happy squint arcs over the eyes. */
  smile?: boolean
}

const N_W = 3.6
const POSE_N: LivingPose = {
  left: { x: 10, y: 16, l: 13, w: N_W, r: 0 },
  right: { x: 22, y: 16, l: 13, w: N_W, r: 0 },
  diagonal: true,
}
const eyes = (l: number, w = 4.6, dy = 0, gap = 4): LivingPose => ({
  left: { x: 16 - gap, y: 16 + dy, l, w, r: 0 },
  right: { x: 16 + gap, y: 16 + dy, l, w, r: 0 },
  diagonal: false,
})
/** The tick: the left stroke is the short arm, the right the long one. */
const POSE_TICK: LivingPose = {
  left: { x: 11.75, y: 19.25, l: 6.4, w: N_W, r: -45 },
  right: { x: 18.5, y: 16.25, l: 13.8, w: N_W, r: 40.6 },
  diagonal: false,
}

const LIVING_POSES: Record<Exclude<NeoAvatarState, "done">, LivingPose> = {
  resting: POSE_N,
  idle: eyes(4.8),
  listening: eyes(5.6, 4.6, -0.6),
  thinking: {
    left: { x: 14.2, y: 13.4, l: 3.4, w: 4.4, r: 0 },
    right: { x: 22.2, y: 13.4, l: 4.8, w: 4.4, r: 0 },
    diagonal: false,
  },
  working: eyes(3.2, 4.6, 2.4),
  "needs-you": eyes(6, 5, -0.4),
  failed: {
    left: { x: 12, y: 17.6, l: 3.6, w: 3.2, r: 78 },
    right: { x: 20, y: 17.6, l: 3.6, w: 3.2, r: 102 },
    diagonal: false,
  },
}

const SQUIRCLE =
  "M0 16C0 3.2 3.2 0 16 0C28.8 0 32 3.2 32 16C32 28.8 28.8 32 16 32C3.2 32 0 28.8 0 16Z"

/**
 * Strokes turn about their own centre, which sits at (0, 0) of their group.
 * Motion writes its own transform-origin, so set it through originX/Y.
 */
const ORIGIN = { transformBox: "view-box", originX: 0, originY: 0 } as const

const MORPH: Transition = { type: "spring", stiffness: 340, damping: 26 }
const TICK: Transition = { type: "spring", stiffness: 260, damping: 19 }

/** A blink now and then, one on every change of state, two to call you. */
function useLivingBlink(state: NeoAvatarState, reduce: boolean | null) {
  const [shut, setShut] = React.useState(false)
  const timers = React.useRef<number[]>([])
  const blink = React.useCallback((times = 1) => {
    for (let i = 0; i < times; i++) {
      timers.current.push(
        window.setTimeout(() => setShut(true), i * 260),
        window.setTimeout(() => setShut(false), i * 260 + 90)
      )
    }
  }, [])
  const awake =
    state === "idle" || state === "listening" || state === "needs-you"
  React.useEffect(() => {
    if (reduce) return
    const list = timers.current
    if (awake || state === "thinking" || state === "working")
      blink(state === "needs-you" ? 2 : 1)
    if (!awake) return
    let t: number
    const next = () => {
      t = window.setTimeout(
        () => {
          blink(Math.random() < 0.18 ? 2 : 1)
          next()
        },
        3200 + Math.random() * 3600
      )
    }
    next()
    return () => {
      window.clearTimeout(t)
      list.forEach(window.clearTimeout)
      list.length = 0
    }
  }, [state, awake, reduce, blink])
  return shut
}

function Living({ state, lookAt, size, doneAs }: FaceProps) {
  const reduce = useReducedMotion()
  const small = size <= 20
  const shut = useLivingBlink(state, reduce)

  // Done plays tick → smile, unless told to hold one.
  // Each change of state is a new episode; the smile belongs to one.
  const [prev, setPrev] = React.useState(state)
  const [episode, setEpisode] = React.useState(0)
  if (prev !== state) {
    setPrev(state)
    setEpisode((e) => e + 1)
  }
  const [smiledIn, setSmiledIn] = React.useState(-1)
  React.useEffect(() => {
    if (state !== "done" || doneAs || reduce) return
    const t = window.setTimeout(() => setSmiledIn(episode), 1100)
    return () => window.clearTimeout(t)
  }, [state, doneAs, reduce, episode])
  const smiling = smiledIn === episode
  const doneSmile = doneAs ? doneAs === "smile" : smiling

  let pose: LivingPose =
    state === "done"
      ? doneSmile
        ? { ...eyes(4.8), smile: true }
        : POSE_TICK
      : LIVING_POSES[state]

  // Small cut: heavier, set wider apart, so the face survives 16px.
  if (small && !pose.diagonal && state !== "done" && state !== "failed") {
    const widen = (s: Stroke, dir: number): Stroke => ({
      ...s,
      x: s.x + dir * 0.6,
      w: s.w * 1.18,
    })
    pose = { ...pose, left: widen(pose.left, -1), right: widen(pose.right, 1) }
  }

  // Gaze, with a little perspective: the eye on the near side grows.
  const follows =
    state === "idle" ||
    state === "listening" ||
    state === "needs-you" ||
    (state === "done" && doneSmile)
  const gx = follows && lookAt ? lookAt.x : 0
  const gy = follows && lookAt ? lookAt.y : 0
  const near = (s: Stroke, side: number): Stroke => ({
    ...s,
    l: s.l * (1 + side * gx * 0.14),
  })
  const left = near(pose.left, -1)
  const right = near(pose.right, 1)

  // Loops: thinking drifts its gaze; working reads along a line.
  const reading = state === "working" && !reduce
  const READ: Transition = {
    duration: 1.5,
    repeat: Infinity,
    ease: "easeInOut",
  }
  const face: TargetAndTransition = reduce
    ? { x: gx * 2.6, y: gy * 2 }
    : state === "thinking"
      ? {
          x: [0, -3.4, -3.4, 0, 0],
          y: 0,
          transition: {
            x: {
              duration: 3.6,
              times: [0, 0.25, 0.5, 0.75, 1],
              repeat: Infinity,
              ease: "easeInOut",
            },
          },
        }
      : reading
        ? { x: [-1.8, 1.8, -1.8], y: 0, transition: { x: READ } }
        : state === "failed"
          ? {
              x: [0, -1.6, 1.6, -1, 0],
              y: 0,
              transition: { x: { duration: 0.42, ease: "easeOut" } },
            }
          : { x: gx * 2.6, y: gy * 2, transition: SOFT }

  const strokeTransition = state === "done" ? TICK : MORPH
  const line = (s: Stroke, key: string) => (
    <motion.g
      key={key}
      style={ORIGIN}
      initial={false}
      animate={{ x: s.x, y: s.y, rotate: s.r }}
      transition={strokeTransition}
    >
      <motion.g
        style={ORIGIN}
        initial={false}
        animate={{ scaleY: shut && !pose.diagonal ? 0.1 : 1 }}
        transition={{ duration: shut ? 0.06 : 0.11, ease: "easeOut" }}
      >
        <motion.line
          x1={0}
          x2={0}
          stroke={INK}
          strokeLinecap="round"
          initial={false}
          animate={{
            y1: -s.l / 2,
            y2: s.l / 2,
            strokeWidth: s.w,
            opacity: pose.smile ? 0 : 1,
          }}
          transition={strokeTransition}
        />
      </motion.g>
    </motion.g>
  )

  return (
    <>
      <motion.path
        d={SQUIRCLE}
        initial={false}
        animate={{ fill: state === "failed" ? TILE_FAILED : TILE }}
        transition={{ duration: 0.25 }}
      />
      {/* A hairline of light along the top edge: the tile reads as an
          object, not a flat sticker. Large sizes only. */}
      {size >= 40 && (
        <motion.path
          d="M7 1.25C10 0.85 22 0.85 25 1.25"
          stroke={INK}
          strokeOpacity={0.14}
          strokeWidth={0.7}
          strokeLinecap="round"
          fill="none"
          initial={false}
          animate={{ x: -gx * 0.6 }}
          transition={SOFT}
        />
      )}

      <motion.g initial={false} animate={face}>
        {/* The hop when Neo starts needing you. */}
        <motion.g
          key={state === "needs-you" ? "hop" : "still"}
          initial={state === "needs-you" && !reduce ? { y: -2.4 } : false}
          animate={{ y: 0 }}
          transition={{ type: "spring", stiffness: 520, damping: 13 }}
        >
          {line(left, "l")}
          {line(right, "r")}
          {/* The happy squint after the tick. */}
          {[left.x, right.x].map((cx, i) => (
            <motion.path
              key={i}
              d={`M${cx - 2.7} 17.4 Q${cx} 13.3 ${cx + 2.7} 17.4`}
              stroke={INK}
              strokeWidth={small ? 2.9 : 2.5}
              strokeLinecap="round"
              fill="none"
              initial={false}
              animate={{
                opacity: pose.smile ? 1 : 0,
                pathLength: pose.smile ? 1 : 0,
              }}
              transition={{ duration: 0.24, ease: "easeOut" }}
            />
          ))}
        </motion.g>
      </motion.g>

      {/* The N's diagonal: drawn at rest, retracted when Neo wakes. */}
      <motion.path
        d="M10 9.5L22 22.5"
        stroke={INK}
        strokeWidth={N_W}
        strokeLinecap="round"
        fill="none"
        initial={false}
        animate={{
          pathLength: pose.diagonal ? 1 : 0,
          opacity: pose.diagonal ? 1 : 0,
        }}
        transition={{ duration: 0.24, ease: [0.4, 0, 0.2, 1] }}
      />

      {/* Working: the line being read, sweeping under the eyes. */}
      {!small && (
        <motion.line
          x1={-3}
          x2={3}
          y1={24.4}
          y2={24.4}
          stroke={INK}
          strokeWidth={1.5}
          strokeLinecap="round"
          initial={false}
          animate={
            reading
              ? {
                  x: [12.2, 19.8, 12.2],
                  opacity: 0.6,
                  transition: { x: READ, opacity: { duration: 0.2 } },
                }
              : { x: 16, opacity: 0, transition: { duration: 0.15 } }
          }
        />
      )}
    </>
  )
}
