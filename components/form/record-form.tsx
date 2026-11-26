"use client"

import * as React from "react"

import { ReadingContext, RecordFormContext } from "./reading"

const FIELD =
  "main :is(input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not(:disabled):not([readonly]), textarea:not(:disabled), [data-slot=select-trigger], [data-slot=combobox-trigger])"

/**
 * A form that can be read as well as edited (a record in a list's record
 * panel). Reading, its controls flatten to text (globals.css, data-reading)
 * and turn focus away; Edit fades the boxes back in, all at once.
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
  useEditFocus(formRef, reading, embedded)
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

/**
 * On Edit, once the boxes have drawn in, the cursor lands in the first
 * field: the one brand moment of the switch.
 */
export function useEditFocus(
  formRef: React.RefObject<HTMLFormElement | null>,
  reading: boolean,
  embedded: boolean
) {
  const wasReading = React.useRef(reading)
  React.useEffect(() => {
    const root = formRef.current
    if (!embedded || !root || wasReading.current === reading) return
    wasReading.current = reading
    if (reading) return
    const timer = window.setTimeout(() => {
      root
        .querySelector<HTMLElement>(FIELD)
        ?.focus({ preventScroll: true })
    }, 180)
    return () => window.clearTimeout(timer)
  }, [formRef, reading, embedded])
}
