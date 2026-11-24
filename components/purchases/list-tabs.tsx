"use client"

import * as React from "react"
import { motion, useReducedMotion } from "motion/react"

import { cn } from "@/lib/utils"

/** The sidebar guide's spring, so the two glide alike. */
const SPRING = {
  type: "spring",
  stiffness: 520,
  damping: 40,
  mass: 0.6,
} as const

/**
 * A module list's tabs: the underline glides to the chosen tab, and the
 * arrow keys, Home and End move between them (WAI-ARIA tabs, automatic
 * activation). The chosen tab shows at once (optimistic) and the page
 * re-renders its table in a transition, so the underline never waits on
 * the rows.
 */
export function ListTabs<T extends string>({
  tabs,
  value,
  counts,
  onChange,
  label,
}: {
  tabs: { value: T; label: string }[]
  value: T
  counts?: Partial<Record<T, number>>
  onChange: (value: T) => void
  label: string
}) {
  const reduce = useReducedMotion()
  const [shown, setShown] = React.useOptimistic(value)
  const choose = (next: T) =>
    React.startTransition(() => {
      setShown(next)
      onChange(next)
    })
  const id = React.useId()
  const refs = React.useRef<(HTMLButtonElement | null)[]>([])

  function onKeyDown(event: React.KeyboardEvent, index: number) {
    const last = tabs.length - 1
    const next =
      event.key === "ArrowRight"
        ? index === last
          ? 0
          : index + 1
        : event.key === "ArrowLeft"
          ? index === 0
            ? last
            : index - 1
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : null
    if (next === null) return
    event.preventDefault()
    refs.current[next]?.focus()
    choose(tabs[next].value)
  }

  return (
    <div
      role="tablist"
      aria-label={label}
      // Too many tabs for a narrowed list (record panel open) scroll
      // sideways rather than wrap; the rule is a shadow so the scroll box
      // doesn't clip the underline sitting on it.
      className="flex items-end gap-6 overflow-x-auto shadow-[inset_0_-1px_0_var(--border)] [scrollbar-width:none]"
    >
      {tabs.map((item, index) => {
        const active = item.value === shown
        const count = counts?.[item.value]
        return (
          <button
            key={item.value}
            ref={(element) => {
              refs.current[index] = element
            }}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => choose(item.value)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cn(
              "relative flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap text-label-medium transition-colors duration-(--aia-motion-duration-short) outline-none focus-visible:shadow-focus-ring",
              active ? "text-foreground" : "text-label hover:text-foreground"
            )}
          >
            {item.label}
            {count !== undefined && (
              <span className="rounded-sm bg-(--aia-background-neutral) px-1.5 text-label-small tabular-nums">
                {count}
              </span>
            )}
            {active && (
              <motion.span
                aria-hidden
                layoutId={`${id}-underline`}
                className="absolute inset-x-0 bottom-0 h-0.5 bg-(--aia-border-selected)"
                transition={reduce ? { duration: 0 } : SPRING}
              />
            )}
          </button>
        )
      })}
    </div>
  )
}

/**
 * True for a moment after `key` changes (never on first render), so a tab
 * can show skeleton rows before its own. Worked out during render, so the
 * skeleton is on screen in the same frame as the click.
 */
export function useBriefLoading(key: string, ms = 400) {
  const [settled, setSettled] = React.useState(key)
  React.useEffect(() => {
    if (settled === key) return
    const timer = window.setTimeout(() => setSettled(key), ms)
    return () => window.clearTimeout(timer)
  }, [key, settled, ms])
  return settled !== key
}

/** The real rows settling in after the skeleton: opacity and a 4px rise. */
export const rowsEnter =
  "animate-in fade-in slide-in-from-bottom-1 duration-(--aia-motion-duration-medium) ease-(--aia-motion-easing-enter) motion-reduce:animate-none"
