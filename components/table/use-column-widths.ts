"use client"

import * as React from "react"

import {
  resizeAtBorder,
  sizeColumns,
  type SetWidths,
  type Sizes,
} from "@/lib/table/column-sizing"

/**
 * Column resizing for any module table (the table standard; the rules are
 * in lib/table/column-sizing.ts). The table owns where widths are stored:
 * it passes the widths set so far and gets the new ones in `onCommit`, once
 * per drag or key press.
 *
 * Put `scrollerRef` on the element that scrolls the table, and give each
 * header cell `handle(id, index)` as its resize props.
 */
export function useColumnWidths({
  shown,
  sizes,
  set,
  onCommit,
}: {
  /** The shown columns' ids, left to right. */
  shown: string[]
  sizes: Sizes
  /** Widths set by hand so far (stored by the table). */
  set: SetWidths
  onCommit: (widths: SetWidths) => void
}) {
  // While a drag is live the widths change every frame; they're kept here
  // and committed once, when the pointer comes up.
  const [live, setLive] = React.useState<SetWidths | null>(null)
  const [resizing, setResizing] = React.useState<string | null>(null)

  // The space the table has: measured on the scroller, since the sidebar
  // and the window both change it. null until the client has measured.
  const [available, setAvailable] = React.useState<number | null>(null)
  const scroller = React.useRef<HTMLElement | null>(null)
  const observer = React.useRef<ResizeObserver | null>(null)
  const scrollerRef = React.useCallback((element: HTMLElement | null) => {
    observer.current?.disconnect()
    scroller.current = element
    if (!element) return
    observer.current = new ResizeObserver(() =>
      setAvailable(element.clientWidth)
    )
    observer.current.observe(element)
    setAvailable(element.clientWidth)
  }, [])

  const current = live ?? set
  const widths = sizeColumns(shown, sizes, available, current)

  /** Moves one border: the column and its right-hand neighbour trade width. */
  const resizeTo = (id: string, value: number) =>
    onCommit({
      ...set,
      ...resizeAtBorder(shown, sizes, widths, id, value, available),
    })

  const cleanup = React.useRef<(() => void) | null>(null)
  React.useEffect(() => () => cleanup.current?.(), [])

  const startResize = (id: string, event: React.PointerEvent) => {
    if (event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    cleanup.current?.()
    const pointerId = event.pointerId
    // Every shown column is pinned where it is; the drag then moves one
    // border, so only this column and its right-hand neighbour change.
    const base = { ...widths }
    const frozen = { ...set, ...base }
    const startX = event.clientX
    const startScroll = scroller.current?.scrollLeft ?? 0
    let latest: SetWidths = frozen
    let frame = 0
    setResizing(id)
    setLive(frozen)

    const publish = () => {
      frame = 0
      setLive(latest)
    }
    const move = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return
      // 1px of pointer is 1px of border, scroll included.
      latest = {
        ...frozen,
        ...resizeAtBorder(
          shown,
          sizes,
          base,
          id,
          base[id] +
            e.clientX -
            startX +
            (scroller.current?.scrollLeft ?? 0) -
            startScroll,
          available
        ),
      }
      if (!frame) frame = requestAnimationFrame(publish)
    }
    const stop = () => {
      cancelAnimationFrame(frame)
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", up)
      window.removeEventListener("pointercancel", cancel)
      window.removeEventListener("keydown", key)
      window.removeEventListener("blur", cancel)
      document.body.style.removeProperty("cursor")
      document.body.style.removeProperty("user-select")
      cleanup.current = null
    }
    // Escape or leaving the window puts everything back as it was.
    const finish = (cancelled: boolean) => {
      stop()
      if (!cancelled) onCommit(latest)
      setLive(null)
      setResizing(null)
    }
    const up = (e: PointerEvent) => {
      if (e.pointerId === pointerId) finish(false)
    }
    const cancel = () => finish(true)
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return
      e.preventDefault()
      finish(true)
    }
    cleanup.current = stop
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", up)
    window.addEventListener("pointercancel", cancel)
    window.addEventListener("keydown", key)
    window.addEventListener("blur", cancel)
    document.body.style.cursor = "col-resize"
    document.body.style.userSelect = "none"
  }

  /** Back to its standard width (double-click or Enter on the handle). */
  const resetWidth = (id: string) => {
    const next = { ...set }
    delete next[id]
    onCommit(next)
  }

  return {
    widths,
    /** The widths set by hand, live during a drag. */
    set: current,
    scrollerRef,
    resizing,
    startResize,
    resizeTo,
    resetWidth,
    /** Every column back to fitting the screen. */
    resetWidths: () => onCommit({}),
    /** A header cell's resize handle. */
    handle: (id: string, index: number) => ({
      id,
      width: widths[id],
      size: sizes[id],
      last: index === shown.length - 1,
      active: resizing === id,
      onStart: (event: React.PointerEvent) => startResize(id, event),
      onSet: (value: number) => resizeTo(id, value),
      onReset: () => resetWidth(id),
    }),
  }
}

export type ColumnWidths = ReturnType<typeof useColumnWidths>
