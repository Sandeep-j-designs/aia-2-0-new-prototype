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
 * Three directions live here for the /dev/neo-avatar gallery:
 * A `mark` (the N comes alive), B `eyes` (eyes on the tile),
 * C `stamp` (a rubber stamp with a face).
 */
export type NeoAvatarState =
  | "idle"
  | "listening"
  | "thinking"
  | "working"
  | "needs-you"
  | "done"
  | "failed"

export type NeoAvatarVariant = "mark" | "eyes" | "stamp"

export type NeoAvatarProps = {
  state?: NeoAvatarState
  variant?: NeoAvatarVariant
  /** Rendered size in px. */
  size?: number
  /** Where to look, each axis −1…1 (left/up negative). Idle poses only. */
  lookAt?: { x: number; y: number }
  className?: string
  label?: string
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
}: NeoAvatarProps) {
  const Face = variant === "mark" ? Mark : variant === "stamp" ? Stamp : Eyes
  return (
    <span
      role="img"
      aria-label={label ?? `Neo, ${STATE_WORDS[state]}`}
      className={cn("relative inline-grid flex-none", className)}
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 32 32" width={size} height={size} overflow="visible">
        <Face state={state} lookAt={lookAt} />
      </svg>
      {state === "needs-you" && <Badge size={size} />}
    </span>
  )
}

export const STATE_WORDS: Record<NeoAvatarState, string> = {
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
  const d = Math.max(6, Math.round(size * 0.3))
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

type FaceProps = { state: NeoAvatarState; lookAt?: { x: number; y: number } }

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
