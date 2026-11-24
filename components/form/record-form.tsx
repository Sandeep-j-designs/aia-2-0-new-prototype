"use client"

import * as React from "react"

import { ReadingContext, RecordFormContext } from "./reading"

const FRAME =
  "input:not([type=checkbox]):not([type=radio]), textarea, [data-slot=select-trigger], [data-slot=combobox-trigger], [data-slot=popover-trigger], [data-slot=input-group], [data-slot=popover-anchor]"
const WAVE_MAX_MS = 480

/**
 * A form that can be read as well as edited (a record in a list's record
 * panel). Reading, its controls flatten to text (globals.css, data-reading)
 * and turn focus away; Edit draws the boxes back in as a wave.
 */
export const RecordForm = React.forwardRef<
  HTMLFormElement,
  React.ComponentProps<"form"> & {
    /** Inside the record panel: reading and the Edit wave apply. */
    embedded?: boolean
    reading?: boolean
  }
>(function RecordForm(
  { embedded = false, reading = false, onFocusCapture, children, ...props },
  ref
) {
  const formRef = React.useRef<HTMLFormElement>(null)
  React.useImperativeHandle(ref, () => formRef.current!)
  useRecordWave(formRef, reading, embedded)
  return (
    <RecordFormContext.Provider value={embedded}>
      <ReadingContext.Provider value={reading}>
        <form
          ref={formRef}
          data-record-form={embedded || undefined}
          data-reading={reading || undefined}
          // Reading, a field reached by Tab is turned away too, so nothing
          // can be typed into a record that isn't being edited. Disclosures
          // (Collapse, More details) stay reachable.
          onFocusCapture={(event) => {
            const target = event.target as HTMLElement
            if (
              reading &&
              target.matches(
                "input, textarea, [role=combobox], [data-slot=popover-trigger], [role=radio], [role=checkbox]"
              )
            )
              target.blur()
            onFocusCapture?.(event)
          }}
          {...props}
        >
          {children}
        </form>
      </ReadingContext.Provider>
    </RecordFormContext.Provider>
  )
})

/** Plays the Edit wave (in) or its fade back (out) when reading flips. */
export function useRecordWave(
  formRef: React.RefObject<HTMLFormElement | null>,
  reading: boolean,
  embedded: boolean
) {
  const wasReading = React.useRef(reading)
  React.useLayoutEffect(() => {
    const root = formRef.current
    if (!embedded || !root || wasReading.current === reading) return
    wasReading.current = reading
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    timeWave(root)
    // Set on the DOM, not through state: the wave starts in this frame.
    delete root.dataset.motion
    void root.offsetWidth
    root.dataset.motion = reading ? "out" : "in"
    const done = window.setTimeout(() => delete root.dataset.motion, 1400)
    return () => window.clearTimeout(done)
  }, [formRef, reading, embedded])
}

/**
 * Times the Edit wave: each field's delay follows its place on screen, down
 * then across, so the boxes sweep in reading order whatever the layout.
 * Marks each field's outermost bordered control as the frame that draws in.
 */
function timeWave(root: HTMLElement) {
  const view = root.querySelector("main")?.getBoundingClientRect()
  if (!view) return
  for (const field of root.querySelectorAll<HTMLElement>(
    "[data-slot=field]"
  )) {
    const box = field.getBoundingClientRect()
    const onScreen = box.bottom > view.top && box.top < view.bottom
    const delay = onScreen
      ? Math.min(
          ((box.top - view.top) + (box.left - view.left) * 0.4) * 0.75,
          WAVE_MAX_MS
        )
      : WAVE_MAX_MS
    field.style.setProperty("--record-delay", `${Math.max(0, Math.round(delay))}ms`)
    if (field.querySelector("[data-record-frame]")) continue
    const frame = Array.from(field.querySelectorAll<HTMLElement>(FRAME)).find(
      (el) => parseFloat(getComputedStyle(el).borderTopWidth) > 0
    )
    frame?.setAttribute("data-record-frame", "")
  }
}
