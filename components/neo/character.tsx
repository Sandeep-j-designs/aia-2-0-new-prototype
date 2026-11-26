"use client"

import * as React from "react"
import {
  motion,
  useReducedMotion,
  type TargetAndTransition,
  type Transition,
} from "motion/react"

import { cn } from "@/lib/utils"

/**
 * Neo, the character: a small bean-shaped book-keeper in brand blue with
 * round reading glasses, a tuft of hair that is the N, a pencil it keeps
 * for everything, and a cutting chai for when the desk is clear.
 *
 * Quirks, each tied to a job:
 * - The glasses do the expressing. They slide down its nose to read, it
 *   peers over them when a number looks off, and they sit on its forehead
 *   while it dozes.
 * - The pencil writes drafts, taps its chin while it thinks, ticks things
 *   off when it's done, and flips to the eraser to undo.
 * - Every flow gets its own prop: a paper to read, two papers to match, a
 *   carton to receive, a card to ask you, a paper plane to send to Tally,
 *   a watch when orders run late.
 *
 * Drawn on a 64-unit grid. At 28px and under it switches to a head-only
 * cut (tuft, glasses, mouth) so it still reads in the top bar and composer.
 */
export type NeoPose =
  | "resting"
  | "hello"
  | "idle"
  | "listening"
  | "thinking"
  | "reading"
  | "checking"
  | "drafting"
  | "receiving"
  | "matching"
  | "needs-you"
  | "syncing"
  | "done"
  | "late"
  | "undo"
  | "all-clear"
  | "failed"

// Pinned like the logo: the same in light and dark.
const BODY = "#3654b5" // background-brand-bold
const ARM = "#2a4495" // background-brand-bold-hovered
const NAVY = "#162553" // background-brand-boldest
const PAPER = "#ffffff"
const TINT = "#f1f5ff" // background-brand-subtlest
const AMBER = "#f4a552" // background-warning-bold
const CARTON = "#f7c99a"
const RED = "#bc0713" // background-danger-bold

type Pt = [number, number]
type PropKind =
  | "pencil"
  | "eraser"
  | "paper"
  | "flagged-paper"
  | "clipboard"
  | "carton"
  | "card"
  | "plane"
  | "chai"
type Prop = { kind: PropKind; at: Pt; r?: number; s?: number }

type Mouth = "smile" | "big" | "flat" | "hmm" | "frown" | "worried" | "o"
type EyeShape = "open" | "happy" | "closed"

type Pose = {
  /** Lean, degrees, about the feet. */
  tilt?: number
  pupils: Pt
  pupilR?: number
  eyes?: EyeShape
  /** Glasses: how far down the nose, and how crooked. */
  glasses?: { y?: number; r?: number }
  /** Brows: offset and turn each; hidden when absent. */
  brows?: { l: [number, number]; r: [number, number] }
  mouth: Mouth
  /** Hands. Shoulders are fixed. */
  l: Pt
  r: Pt
  props?: Prop[]
  badge?: "amber" | "red"
  /** Flows that use the pose, for the sheet. */
}

const REST_L: Pt = [13.5, 47]
const REST_R: Pt = [50.5, 47]

const POSES: Record<NeoPose, Pose> = {
  resting: {
    pupils: [0, 0],
    eyes: "closed",
    glasses: { y: -10 },
    mouth: "smile",
    l: [24, 49.5],
    r: [40, 49.5],
  },
  hello: {
    pupils: [0, 0],
    mouth: "big",
    l: REST_L,
    r: [56, 22],
  },
  idle: { pupils: [0, 0], mouth: "smile", l: REST_L, r: REST_R },
  listening: {
    tilt: -5,
    pupils: [-1.2, 1.4],
    mouth: "smile",
    l: REST_L,
    r: REST_R,
  },
  thinking: {
    pupils: [1.6, -2],
    mouth: "hmm",
    l: REST_L,
    r: [37, 41.5],
    props: [{ kind: "pencil", at: [38.5, 38], r: 160 }],
  },
  reading: {
    pupils: [0, 1.8],
    glasses: { y: 2.5 },
    mouth: "flat",
    l: [23.5, 48.5],
    r: [40.5, 48.5],
    props: [{ kind: "paper", at: [32, 48], s: 1.05 }],
  },
  checking: {
    pupils: [0.4, -2.2],
    glasses: { y: 6 },
    brows: { l: [-1.5, -10], r: [-3.5, 14] },
    mouth: "hmm",
    l: REST_L,
    r: [42.6, 50.5],
    props: [{ kind: "flagged-paper", at: [47.5, 45.5], r: 8 }],
  },
  drafting: {
    pupils: [-1, 1.8],
    mouth: "hmm",
    l: [20.4, 51],
    r: [36, 47],
    props: [
      { kind: "clipboard", at: [27, 48], r: -8 },
      { kind: "pencil", at: [37, 44], r: 25 },
    ],
  },
  receiving: {
    pupils: [0, 1.6],
    mouth: "smile",
    l: [21.5, 48],
    r: [42.5, 48],
    props: [{ kind: "carton", at: [32, 48] }],
  },
  matching: {
    pupils: [-2, 0.8],
    mouth: "flat",
    l: [19.6, 47.5],
    r: [44.4, 47.5],
    props: [
      { kind: "paper", at: [14.5, 44], r: -10, s: 0.8 },
      { kind: "paper", at: [49.5, 44], r: 10, s: 0.8 },
    ],
  },
  "needs-you": {
    pupils: [0, 0],
    pupilR: 2.7,
    mouth: "o",
    l: REST_L,
    r: [55, 20],
    props: [{ kind: "card", at: [56, 14], r: 8 }],
    badge: "amber",
  },
  syncing: {
    pupils: [2, -1.2],
    mouth: "smile",
    l: REST_L,
    r: [53, 31],
  },
  done: {
    pupils: [0, 0],
    eyes: "happy",
    mouth: "big",
    l: REST_L,
    r: [52.5, 25],
    props: [{ kind: "pencil", at: [53.5, 21], r: 20 }],
  },
  late: {
    pupils: [-1.6, 2],
    brows: { l: [-1, 12], r: [-1, -12] },
    mouth: "worried",
    l: [29, 42],
    r: REST_R,
  },
  undo: {
    pupils: [0, 2],
    mouth: "o",
    l: [21.2, 51.5],
    r: [38, 47],
    props: [
      { kind: "paper", at: [27, 49], r: -6, s: 0.9 },
      { kind: "eraser", at: [38.5, 43.5], r: 200 },
    ],
  },
  "all-clear": {
    tilt: -6,
    pupils: [0, 0],
    eyes: "happy",
    mouth: "smile",
    l: REST_L,
    r: [39, 42.5],
    props: [{ kind: "chai", at: [40.5, 39], s: 1.25 }],
  },
  failed: {
    pupils: [0, 0.6],
    pupilR: 1.8,
    glasses: { y: 1.5, r: 9 },
    brows: { l: [0, 14], r: [0, -14] },
    mouth: "frown",
    l: REST_L,
    r: [44, 13],
    badge: "red",
  },
}

/** Each pose's loop, while it lasts: offsets for the right hand rig. */
type Loop = {
  hand?: { x?: number[]; y?: number[]; t: Transition }
  pupils?: { x?: number[]; y?: number[]; t: Transition }
  body?: TargetAndTransition
}
const forever = (duration: number, extra: Partial<Transition> = {}) =>
  ({ duration, repeat: Infinity, ease: "easeInOut", ...extra }) as Transition

const LOOPS: Partial<Record<NeoPose, Loop>> = {
  resting: {
    body: { scaleY: [1, 1.018, 1], transition: forever(3.6) },
  },
  hello: {
    hand: {
      x: [0, 2.2, -0.6, 2.2, 0],
      y: [0, -1.5, 0, -1.5, 0],
      t: { duration: 1.1, ease: "easeInOut", repeat: 1, repeatDelay: 0.4 },
    },
  },
  thinking: {
    hand: { y: [0, -1.2, 0, 0], t: forever(1.4, { times: [0, 0.15, 0.3, 1] }) },
  },
  reading: {
    pupils: { x: [-1.8, 1.8, -1.8], t: forever(1.8) },
  },
  drafting: {
    hand: {
      x: [-1.4, 1.2, -0.8, 1.4, -1.4],
      y: [0, 0.6, 0, 0.6, 0],
      t: forever(0.9),
    },
    pupils: { x: [-1.6, -0.4, -1.6], t: forever(0.9) },
  },
  receiving: {
    body: { y: [0, -1.4, 0], transition: forever(1.3) },
  },
  matching: {
    pupils: {
      x: [-2.2, -2.2, 2.2, 2.2, -2.2],
      t: forever(2, { times: [0, 0.2, 0.5, 0.7, 1] }),
    },
  },
  late: {
    pupils: {
      y: [2, 2, -0.5, 2],
      t: forever(2.6, { times: [0, 0.6, 0.75, 1] }),
    },
  },
  undo: {
    hand: { x: [-2.4, 2.4, -2.4], t: forever(0.45) },
  },
  "all-clear": {
    hand: {
      y: [0, -1.4, -1.4, 0, 0],
      t: forever(4, { times: [0, 0.15, 0.35, 0.5, 1] }),
    },
  },
  failed: {
    hand: { y: [0, 1.2, 0], t: forever(0.32) },
  },
}

const SHOULDER_L: Pt = [17, 37]
const SHOULDER_R: Pt = [47, 37]
const EYE_L: Pt = [25.5, 28]
const EYE_R: Pt = [38.5, 28]

const MOUTH: Record<Exclude<Mouth, "o" | "big">, string> & {
  big: string
} = {
  smile: "M28 38.6 Q32 41.8 36 38.6",
  big: "M27.6 38.2 Q32 45 36.4 38.2",
  flat: "M29 39.6 Q32 39.6 35 39.6",
  hmm: "M29 40.2 Q33 40.2 35.6 38.6",
  frown: "M28.6 41.2 Q32 38.2 35.4 41.2",
  worried: "M29 40.6 Q32 39 35 40.6",
}

const SPRING: Transition = { type: "spring", stiffness: 300, damping: 24 }
const QUICK: Transition = { type: "spring", stiffness: 520, damping: 30 }

export type NeoCharacterProps = {
  pose?: NeoPose
  size?: number
  /** Idle-ish poses look here; each axis −1…1. */
  lookAt?: { x: number; y: number }
  className?: string
  label?: string
}

export function NeoCharacter({
  pose = "idle",
  size = 96,
  lookAt,
  className,
  label,
}: NeoCharacterProps) {
  const reduce = useReducedMotion()
  const head = size <= 28
  const p = POSES[pose]
  const loop = reduce ? undefined : LOOPS[pose]
  const blink = useBlink(
    !reduce && (p.eyes ?? "open") === "open" && pose !== "failed",
    pose
  )

  const follows =
    pose === "idle" ||
    pose === "listening" ||
    pose === "hello" ||
    pose === "needs-you"
  const gx = follows && lookAt ? lookAt.x * 1.8 : 0
  const gy = follows && lookAt ? lookAt.y * 1.6 : 0
  const pupil = (base: number, axis: "x" | "y") => {
    const k = loop?.pupils?.[axis]
    const g = axis === "x" ? gx : gy
    return k ? k.map((v) => v) : [base + g]
  }

  const offs = (axis: "x" | "y") => loop?.hand?.[axis] ?? [0]
  const handT = loop?.hand?.t ?? SPRING
  const handAt = (pt: Pt, axis: 0 | 1) =>
    offs(axis === 0 ? "x" : "y").map((o) => pt[axis] + o)

  const eyes = p.eyes ?? "open"
  const glasses = p.glasses ?? {}

  return (
    <span
      role="img"
      aria-label={label ?? `Neo, ${POSE_WORDS[pose].toLowerCase()}`}
      className={cn("relative inline-grid flex-none", className)}
      style={{ width: size, height: size }}
    >
      <svg
        viewBox={head ? "12 3 40 40" : "0 0 64 64"}
        width={size}
        height={size}
        overflow="visible"
      >
        {!head && (
          <ellipse
            cx={32}
            cy={58.6}
            rx={13}
            ry={1.6}
            fill={NAVY}
            opacity={0.12}
          />
        )}
        <motion.g
          initial={false}
          animate={{
            rotate: p.tilt ?? 0,
            ...(loop?.body ?? { y: 0, scaleY: 1 }),
          }}
          transition={loop?.body ? undefined : SPRING}
          style={{ transformBox: "view-box", originX: "32px", originY: "58px" }}
        >
          {!head && (
            <>
              <ellipse cx={26} cy={56.6} rx={4.6} ry={2.2} fill={NAVY} />
              <ellipse cx={38} cy={56.6} rx={4.6} ry={2.2} fill={NAVY} />
            </>
          )}
          {/* The bean. */}
          <path
            d="M32 11C46 11 50 16.5 50 30V44C50 53 45 56 32 56C19 56 14 53 14 44V30C14 16.5 18 11 32 11Z"
            fill={BODY}
          />
          {/* The tuft: an N. */}
          <path
            d="M28.4 12.6V7.2L35.6 11.8V5.8"
            stroke={NAVY}
            strokeWidth={2.3}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />

          {/* Eyes. */}
          <motion.g
            initial={false}
            animate={{ scaleY: blink ? 0.1 : 1 }}
            transition={{ duration: blink ? 0.06 : 0.1 }}
            style={{
              transformBox: "view-box",
              originX: "32px",
              originY: "28px",
            }}
          >
            {[EYE_L, EYE_R].map(([cx, cy], i) => (
              <g key={i}>
                <motion.circle
                  cx={cx}
                  cy={cy}
                  r={5.2}
                  fill={PAPER}
                  initial={false}
                  animate={{ opacity: eyes === "open" ? 1 : 0 }}
                  transition={{ duration: 0.12 }}
                />
                <motion.circle
                  cx={cx}
                  cy={cy}
                  fill={NAVY}
                  initial={false}
                  animate={{
                    x: pupil(p.pupils[0], "x"),
                    y: pupil(p.pupils[1], "y"),
                    r: p.pupilR ?? 2.3,
                    opacity: eyes === "open" ? 1 : 0,
                  }}
                  transition={loop?.pupils?.t ?? QUICK}
                />
                <motion.path
                  d={
                    eyes === "closed"
                      ? `M${cx - 3.8} ${cy} Q${cx} ${cy + 3} ${cx + 3.8} ${cy}`
                      : `M${cx - 3.8} ${cy + 1} Q${cx} ${cy - 3.4} ${cx + 3.8} ${cy + 1}`
                  }
                  stroke={NAVY}
                  strokeWidth={2}
                  strokeLinecap="round"
                  fill="none"
                  initial={false}
                  animate={{ opacity: eyes === "open" ? 0 : 1 }}
                  transition={{ duration: 0.14 }}
                />
              </g>
            ))}
          </motion.g>

          {/* Brows, only for the poses that raise them. */}
          {[
            { at: EYE_L, b: p.brows?.l },
            { at: EYE_R, b: p.brows?.r },
          ].map(({ at, b }, i) => (
            <motion.line
              key={i}
              x1={at[0] - 3}
              x2={at[0] + 3}
              y1={19.6}
              y2={19.6}
              stroke={NAVY}
              strokeWidth={1.8}
              strokeLinecap="round"
              initial={false}
              animate={{
                y: b?.[0] ?? 0,
                rotate: b?.[1] ?? 0,
                opacity: b ? 1 : 0,
              }}
              transition={SPRING}
              style={{
                transformBox: "view-box",
                originX: `${at[0]}px`,
                originY: "19.6px",
              }}
            />
          ))}

          {/* The glasses: frames, bridge, the arms back to its ears. */}
          <motion.g
            initial={false}
            animate={{ y: glasses.y ?? 0, rotate: glasses.r ?? 0 }}
            transition={SPRING}
            style={{
              transformBox: "view-box",
              originX: "32px",
              originY: "28px",
            }}
          >
            {[EYE_L, EYE_R].map(([cx, cy], i) => (
              <circle
                key={i}
                cx={cx}
                cy={cy}
                r={6.5}
                stroke={NAVY}
                strokeWidth={1.8}
                fill="none"
              />
            ))}
            <path
              d="M31.4 27.2Q32 25.6 32.6 27.2"
              stroke={NAVY}
              strokeWidth={1.8}
              fill="none"
              strokeLinecap="round"
            />
            <path
              d="M19 27.2L14.6 26M45 27.2L49.4 26"
              stroke={NAVY}
              strokeWidth={1.6}
              strokeLinecap="round"
            />
          </motion.g>

          {/* Mouth: a curve that morphs, an open smile, or a little "o". */}
          <motion.path
            stroke={NAVY}
            strokeWidth={1.9}
            strokeLinecap="round"
            fill="none"
            initial={false}
            animate={{
              d:
                p.mouth === "o" || p.mouth === "big"
                  ? MOUTH.flat
                  : MOUTH[p.mouth],
              opacity:
                p.mouth === "o" || p.mouth === "big" || pose === "all-clear"
                  ? 0
                  : 1,
              y: (glasses.y ?? 0) > 4 ? 2 : 0,
            }}
            transition={SPRING}
          />
          <motion.path
            d={`${MOUTH.big}Z`}
            fill={NAVY}
            initial={false}
            animate={{ opacity: p.mouth === "big" ? 1 : 0 }}
            transition={{ duration: 0.12 }}
          />
          <motion.ellipse
            cx={32}
            cy={40}
            rx={1.7}
            ry={2.1}
            fill={NAVY}
            initial={false}
            animate={{ opacity: p.mouth === "o" ? 1 : 0 }}
            transition={{ duration: 0.12 }}
          />

          {!head && (
            <>
              {/* Arms, then what they hold, then the hands on top. */}
              {(
                [
                  [SHOULDER_L, p.l, false],
                  [SHOULDER_R, p.r, true],
                ] as const
              ).map(([s, h, right], i) => (
                <motion.line
                  key={i}
                  x1={s[0]}
                  y1={s[1]}
                  stroke={ARM}
                  strokeWidth={4.4}
                  strokeLinecap="round"
                  initial={false}
                  animate={{
                    x2: right ? handAt(h, 0) : h[0],
                    y2: right ? handAt(h, 1) : h[1],
                  }}
                  transition={right ? handT : SPRING}
                />
              ))}

              {p.props?.map((prop, i) => {
                // A prop near the right hand rides its loop.
                const onRight = prop.at[0] > 32 && prop.kind !== "paper"
                return (
                  <motion.g
                    key={`${pose}-${i}`}
                    initial={{
                      opacity: 0,
                      scale: 0.6,
                      x: prop.at[0],
                      y: prop.at[1],
                      rotate: prop.r ?? 0,
                    }}
                    animate={{
                      opacity: 1,
                      scale: prop.s ?? 1,
                      x: onRight
                        ? offs("x").map((o) => prop.at[0] + o)
                        : prop.at[0],
                      y: onRight
                        ? offs("y").map((o) => prop.at[1] + o)
                        : prop.at[1],
                      rotate: prop.r ?? 0,
                    }}
                    transition={{
                      opacity: { duration: 0.15 },
                      scale: QUICK,
                      ...(onRight && loop?.hand
                        ? { x: handT, y: handT }
                        : { x: SPRING, y: SPRING }),
                    }}
                    style={{ transformBox: "view-box", originX: 0, originY: 0 }}
                  >
                    <PropArt kind={prop.kind} reduce={!!reduce} />
                  </motion.g>
                )
              })}

              {(
                [
                  [p.l, false],
                  [p.r, true],
                ] as const
              ).map(([h, right], i) => (
                <motion.circle
                  key={i}
                  r={2.7}
                  fill={ARM}
                  initial={false}
                  animate={{
                    cx: right ? handAt(h, 0) : h[0],
                    cy: right ? handAt(h, 1) : h[1],
                  }}
                  transition={right ? handT : SPRING}
                />
              ))}

              {/* Late: a watch on the raised wrist. */}
              <motion.g
                initial={false}
                animate={{ opacity: pose === "late" ? 1 : 0 }}
                transition={{ duration: 0.15 }}
              >
                <circle
                  cx={27}
                  cy={42.6}
                  r={3}
                  fill={PAPER}
                  stroke={NAVY}
                  strokeWidth={1}
                />
                <motion.line
                  x1={27}
                  y1={42.6}
                  x2={27}
                  y2={40.6}
                  stroke={NAVY}
                  strokeWidth={0.9}
                  strokeLinecap="round"
                  animate={
                    pose === "late" && !reduce ? { rotate: 360 } : { rotate: 0 }
                  }
                  transition={
                    pose === "late"
                      ? { duration: 2.6, repeat: Infinity, ease: "linear" }
                      : { duration: 0 }
                  }
                  style={{
                    transformBox: "view-box",
                    originX: "27px",
                    originY: "42.6px",
                  }}
                />
              </motion.g>

              {/* Syncing: a paper plane off to Tally, again and again. */}
              {pose === "syncing" && (
                <motion.g
                  initial={{ x: 54, y: 29, opacity: 0, rotate: -20 }}
                  animate={
                    reduce
                      ? { x: 60, y: 22, opacity: 1, rotate: -20 }
                      : {
                          x: [54, 66, 76],
                          y: [29, 19, 10],
                          opacity: [0, 1, 0],
                          rotate: -20,
                        }
                  }
                  transition={
                    reduce
                      ? undefined
                      : forever(1.6, { ease: "easeOut", repeatDelay: 0.3 })
                  }
                  style={{ transformBox: "view-box", originX: 0, originY: 0 }}
                >
                  <PropArt kind="plane" reduce={!!reduce} />
                </motion.g>
              )}

              {/* Done: the tick it draws in the air. */}
              <motion.path
                d="M55.5 12.5L58.2 15.4L63 9"
                stroke={AMBER}
                strokeWidth={2.4}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
                initial={false}
                animate={{
                  pathLength: pose === "done" ? 1 : 0,
                  opacity: pose === "done" ? 1 : 0,
                }}
                transition={{ duration: 0.4, delay: pose === "done" ? 0.2 : 0 }}
              />
            </>
          )}
        </motion.g>

        {p.badge && (head || pose !== "needs-you") && (
          <motion.circle
            key={p.badge}
            cx={head ? 47.5 : 51}
            cy={head ? 8.5 : 10}
            r={head ? 4.2 : 4.4}
            fill={p.badge === "amber" ? AMBER : RED}
            stroke="var(--background)"
            strokeWidth={head ? 1.6 : 1.4}
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={QUICK}
            style={{ transformBox: "fill-box", originX: 0.5, originY: 0.5 }}
          />
        )}
      </svg>
    </span>
  )
}

/** Blinks now and then while `on`, and once whenever the pose changes. */
function useBlink(on: boolean, pose: NeoPose) {
  const [shut, setShut] = React.useState(false)
  React.useEffect(() => {
    if (!on) return
    const timers: number[] = []
    const blink = (at: number) => {
      timers.push(
        window.setTimeout(() => setShut(true), at),
        window.setTimeout(() => setShut(false), at + 90)
      )
    }
    blink(40)
    let t: number
    const next = () => {
      t = window.setTimeout(
        () => {
          blink(0)
          if (Math.random() < 0.2) blink(240)
          next()
        },
        3000 + Math.random() * 3500
      )
    }
    next()
    return () => {
      window.clearTimeout(t)
      timers.forEach(window.clearTimeout)
    }
  }, [on, pose])
  return on && shut
}

/** A hairline so white props hold their shape on a white page. */
const EDGE = { stroke: NAVY, strokeOpacity: 0.3, strokeWidth: 0.6 } as const

/** The props, drawn about their own centre. */
function PropArt({
  kind,
  reduce,
}: {
  kind: PropKind | "plane"
  reduce: boolean
}) {
  switch (kind) {
    case "pencil":
    case "eraser":
      // Points down (+y) by default; the eraser pose turns it round.
      return (
        <g>
          <rect x={-1.4} y={-8} width={2.8} height={12} rx={0.6} fill={AMBER} />
          <rect
            x={-1.4}
            y={-10.4}
            width={2.8}
            height={2.6}
            rx={0.8}
            fill={TINT}
          />
          <rect
            x={-1.4}
            y={-8.3}
            width={2.8}
            height={0.8}
            fill={NAVY}
            opacity={0.55}
          />
          <path d="M-1.4 4L1.4 4L0 7.4Z" fill="#f6dcbc" />
          <path d="M-0.5 6L0.5 6L0 7.4Z" fill={NAVY} />
        </g>
      )
    case "paper":
      return (
        <g>
          <rect
            x={-7}
            y={-8.5}
            width={14}
            height={17}
            rx={1.4}
            fill={PAPER}
            {...EDGE}
          />
          {[-4.6, -1.6, 1.4, 4.4].map((y, i) => (
            <line
              key={y}
              x1={-4.4}
              x2={i === 3 ? 1 : 4.4}
              y1={y}
              y2={y}
              stroke={NAVY}
              strokeOpacity={0.3}
              strokeWidth={1}
              strokeLinecap="round"
            />
          ))}
        </g>
      )
    case "flagged-paper":
      return (
        <g>
          <rect
            x={-6}
            y={-7.5}
            width={12}
            height={15}
            rx={1.3}
            fill={PAPER}
            {...EDGE}
          />
          {[-4.2, -1.4, 1.4, 4.2].map((y) => (
            <line
              key={y}
              x1={-3.8}
              x2={3.8}
              y1={y}
              y2={y}
              stroke={NAVY}
              strokeOpacity={0.3}
              strokeWidth={0.9}
              strokeLinecap="round"
            />
          ))}
          <circle
            cx={2.6}
            cy={1.4}
            r={2.4}
            fill="none"
            stroke={AMBER}
            strokeWidth={1.2}
          />
        </g>
      )
    case "clipboard":
      return (
        <g>
          <rect x={-7.5} y={-9.5} width={15} height={19} rx={1.8} fill={NAVY} />
          <rect x={-6} y={-7} width={12} height={15} rx={0.8} fill={PAPER} />
          <rect x={-3} y={-10.6} width={6} height={2.8} rx={1} fill={TINT} />
          {[-3.6, -0.8, 2, 4.8].map((y, i) => (
            <line
              key={y}
              x1={-4}
              x2={i === 3 ? 0 : 4}
              y1={y}
              y2={y}
              stroke={NAVY}
              strokeOpacity={0.3}
              strokeWidth={0.9}
              strokeLinecap="round"
            />
          ))}
        </g>
      )
    case "carton":
      return (
        <g>
          <rect x={-10} y={-7} width={20} height={14} rx={1.4} fill={CARTON} />
          <rect
            x={-10}
            y={-7}
            width={20}
            height={3.4}
            rx={1.2}
            fill={NAVY}
            opacity={0.12}
          />
          <line
            x1={0}
            x2={0}
            y1={-7}
            y2={-3.6}
            stroke={NAVY}
            strokeOpacity={0.3}
            strokeWidth={1}
          />
          {/* Tally marks: what's been counted. */}
          <path
            d="M-5 -0.8V3.8M-3 -0.8V3.8M-1 -0.8V3.8M1 -0.8V3.8M-6 2.8L2 0"
            stroke={NAVY}
            strokeOpacity={0.7}
            strokeWidth={0.9}
            strokeLinecap="round"
          />
        </g>
      )
    case "card":
      return (
        <g>
          <rect
            x={-6.5}
            y={-5}
            width={13}
            height={10}
            rx={1.6}
            fill={PAPER}
            {...EDGE}
          />
          <rect
            x={-4.4}
            y={-2.8}
            width={2.4}
            height={2.4}
            rx={0.6}
            fill={AMBER}
          />
          <line
            x1={-0.8}
            x2={4.4}
            y1={-1.6}
            y2={-1.6}
            stroke={NAVY}
            strokeOpacity={0.4}
            strokeWidth={0.9}
            strokeLinecap="round"
          />
          <rect
            x={-4.4}
            y={0.8}
            width={2.4}
            height={2.4}
            rx={0.6}
            fill="none"
            stroke={NAVY}
            strokeOpacity={0.4}
            strokeWidth={0.7}
          />
          <line
            x1={-0.8}
            x2={3.4}
            y1={2}
            y2={2}
            stroke={NAVY}
            strokeOpacity={0.4}
            strokeWidth={0.9}
            strokeLinecap="round"
          />
        </g>
      )
    case "plane":
      return (
        <g>
          <path
            d="M-5.5 0.6L6 -3.6L-0.6 4.6Z"
            fill={PAPER}
            {...EDGE}
            strokeLinejoin="round"
          />
          <path
            d="M-0.6 4.6L0.4 0.2L6 -3.6"
            stroke={NAVY}
            strokeOpacity={0.35}
            strokeWidth={0.7}
            fill="none"
            strokeLinejoin="round"
          />
        </g>
      )
    case "chai":
      // A cutting chai: small glass, tea two-thirds up, steam.
      return (
        <g>
          <path d="M-3.4 -4.6H3.4L2.5 4.6H-2.5Z" fill={PAPER} opacity={0.75} />
          <path d="M-3 -1.4H3L2.5 4.6H-2.5Z" fill={AMBER} />
          {[-1.2, 1.2].map((x, i) => (
            <motion.path
              key={x}
              d={`M${x} -6.4q-1 -1.6 0 -3.2`}
              stroke={PAPER}
              strokeWidth={0.9}
              strokeLinecap="round"
              fill="none"
              animate={
                reduce
                  ? { opacity: 0.7 }
                  : { opacity: [0, 0.8, 0], y: [0.6, -1, -2.2] }
              }
              transition={
                reduce
                  ? undefined
                  : { duration: 2.2, repeat: Infinity, delay: i * 0.9 }
              }
            />
          ))}
        </g>
      )
  }
}

export const POSE_WORDS: Record<NeoPose, string> = {
  resting: "At rest",
  hello: "Hello",
  idle: "Ready",
  listening: "Listening",
  thinking: "Thinking",
  reading: "Reading",
  checking: "Checking",
  drafting: "Drafting",
  receiving: "Receiving",
  matching: "Matching",
  "needs-you": "Needs you",
  syncing: "Sending to Tally",
  done: "Done",
  late: "Running late",
  undo: "Undoing",
  "all-clear": "All clear",
  failed: "Something failed",
}
