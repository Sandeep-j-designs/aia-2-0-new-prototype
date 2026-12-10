"use client"

import * as React from "react"
import { motion, useAnimate, useReducedMotion } from "motion/react"

import { NeoMark, type NeoGaze, type NeoState } from "../neo-mark"

/**
 * The home's Neo: peeking over the prompt box's top-right corner, hidden from
 * the hips down behind it. Each moment has its own state: it rises in and
 * greets you, listens (wide eyes, leaning in) when the box has focus, reads
 * along the line while you type, waits on Send when a draft sits unsent,
 * and ducks down for a peek now and then when nothing happens. Clicking it
 * greets you again.
 *
 * Render it inside the box's wrapper, before the box: the box (z-10, opaque)
 * covers everything below the hip line.
 */

/** Hip line in the renders, as a share of the image height. */
const HIP = 0.78
const IDLE_PEEK = [12000, 18000] as const

const clamp = (v: number) => Math.max(-1, Math.min(1, v))
const rand = (a: number, b: number) => a + Math.random() * (b - a)

export function NeoPeek({
  box,
  draft,
}: {
  /** The wrapper around the prompt box; focus and typing are read from it. */
  box: React.RefObject<HTMLElement | null>
  draft: string
}) {
  const reduced = useReducedMotion()
  const me = React.useRef<HTMLButtonElement>(null)
  const [body, animate] = useAnimate<HTMLSpanElement>()

  const [hello, setHello] = React.useState(true)
  const [focused, setFocused] = React.useState(false)
  const [typing, setTyping] = React.useState(false)
  const [pointer, setPointer] = React.useState<NeoGaze | null>(null)

  // Hello: arrive with the happy face, then settle.
  React.useEffect(() => {
    const t = setTimeout(() => setHello(false), reduced ? 0 : 2000)
    return () => clearTimeout(t)
  }, [reduced])

  // The greet state carries the hop and the wave.
  const sayHello = React.useCallback(() => {
    setHello(true)
    setTimeout(() => setHello(false), 1200)
  }, [])

  // Focus and keystrokes inside the box.
  React.useEffect(() => {
    const el = box.current
    if (!el) return
    let quiet: ReturnType<typeof setTimeout>
    let last = 0
    const onFocusIn = () => setFocused(true)
    const onFocusOut = (e: FocusEvent) => {
      if (!el.contains(e.relatedTarget as Node | null)) setFocused(false)
    }
    const onInput = () => {
      setTyping(true)
      clearTimeout(quiet)
      quiet = setTimeout(() => setTyping(false), 1100)
      // a nod per keystroke, throttled so fast typing doesn't jitter
      const now = performance.now()
      if (reduced || now - last < 140 || !body.current) return
      last = now
      animate(
        body.current,
        { y: [0, -3, 0] },
        { duration: 0.2, ease: "easeOut" }
      )
    }
    el.addEventListener("focusin", onFocusIn)
    el.addEventListener("focusout", onFocusOut)
    el.addEventListener("input", onInput)
    if (el.contains(document.activeElement)) onFocusIn()
    return () => {
      clearTimeout(quiet)
      el.removeEventListener("focusin", onFocusIn)
      el.removeEventListener("focusout", onFocusOut)
      el.removeEventListener("input", onInput)
    }
  }, [animate, body, box, reduced])

  // The eyes follow the pointer while it moves, then let go.
  React.useEffect(() => {
    if (reduced) return
    let frame = 0
    let idle: ReturnType<typeof setTimeout>
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const r = me.current?.getBoundingClientRect()
        if (!r) return
        // from the visor's centre
        const cx = r.left + r.width * 0.55
        const cy = r.top + r.height * 0.38
        setPointer({
          x: clamp((e.clientX - cx) / 320),
          y: clamp((e.clientY - cy) / 220),
        })
      })
      clearTimeout(idle)
      idle = setTimeout(() => setPointer(null), 2500)
    }
    window.addEventListener("pointermove", onMove)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(idle)
      window.removeEventListener("pointermove", onMove)
    }
  }, [reduced])

  // Left alone, Neo ducks behind the box now and then and pops back up.
  const busy = typing || !!pointer || hello
  React.useEffect(() => {
    if (reduced || busy) return
    const t = setTimeout(
      () => {
        if (!body.current || document.hidden) return
        animate(
          body.current,
          { y: [0, 46, 46, 0] },
          {
            duration: 1.5,
            times: [0, 0.22, 0.6, 1],
            ease: ["easeIn", "linear", [0.34, 1.56, 0.64, 1]],
          }
        )
      },
      rand(...IDLE_PEEK)
    )
    return () => clearTimeout(t)
  }, [animate, body, busy, reduced])

  const state: NeoState = hello
    ? "greet"
    : typing
      ? "typing"
      : draft.trim()
        ? "draft"
        : focused
          ? "listening"
          : "idle"

  // Typing: the eyes follow the caret along the line and snap back at the
  // next one. A waiting draft: eyes down on Send. Otherwise the pointer, or
  // Neo's own glances.
  const line = (draft.length % 48) / 48
  const gaze: NeoGaze | null = typing
    ? { x: -1 + line * 0.9, y: 1 }
    : state === "draft"
      ? { x: 0.3, y: 1 }
      : (pointer ?? (focused ? { x: -0.6, y: 0.8 } : null))

  return (
    <motion.button
      ref={me}
      type="button"
      tabIndex={-1}
      aria-hidden
      onClick={sayHello}
      // top = −HIP × size, so the box's top edge cuts Neo at the hip
      className="absolute -top-[100px] right-0 z-0 size-32 cursor-pointer outline-none [@media(max-height:700px)]:-top-[81px] [@media(max-height:700px)]:size-26"
      // rises from behind the box
      initial={reduced ? false : { y: "70%" }}
      animate={{ y: 0 }}
      transition={{ type: "spring", stiffness: 240, damping: 17, delay: 0.35 }}
    >
      <motion.span
        ref={body}
        className="absolute inset-0"
        style={{ originX: 0.55, originY: HIP }}
        // leans in toward the box while it has focus
        animate={{ rotate: focused && !hello ? -5 : 0 }}
        transition={{ type: "spring", stiffness: 200, damping: 18 }}
      >
        <NeoMark state={state} gaze={gaze} className="size-full" />
      </motion.span>
    </motion.button>
  )
}
