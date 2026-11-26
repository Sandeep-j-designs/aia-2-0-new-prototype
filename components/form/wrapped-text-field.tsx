"use client"

import * as React from "react"
import type { FieldValues } from "react-hook-form"

import { cn } from "@/lib/utils"
import { applyWrappedEdit, displayCaret, wrapText } from "@/lib/wrap-text"
import { Textarea } from "@/components/ui/textarea"
import { FormField, type FormFieldProps } from "./form-field"

type WrappedTextFieldProps<T extends FieldValues> = FormFieldProps<T, string> & {
  placeholder?: string
  /** The most characters the field takes; typing or pasting stops there. */
  maxLength: number
  /** A line breaks onto the next once it passes this many characters. */
  lineLength?: number
  /** Lets Enter start a new line; otherwise breaks become spaces. */
  multiline?: boolean
  /** Starting height in lines; the field grows with its text. */
  rows?: number
  /** "focus" shows the counter only while editing, for table cells. */
  counter?: "always" | "focus"
}

/**
 * A text field that wraps at a fixed character count and counts what's typed
 * against a limit. The wrapping is display-only: the value keeps the person's
 * own line breaks and nothing else.
 */
export function WrappedTextField<T extends FieldValues>({
  placeholder,
  maxLength,
  lineLength = 32,
  multiline = false,
  rows = 1,
  counter = "always",
  ...props
}: WrappedTextFieldProps<T>) {
  return (
    <FormField {...props}>
      {({ field, fieldState, id }) => (
        <WrappedTextarea
          id={id}
          name={field.name}
          inputRef={field.ref}
          value={field.value ?? ""}
          onChange={field.onChange}
          onBlur={field.onBlur}
          disabled={field.disabled}
          invalid={fieldState.invalid}
          placeholder={placeholder}
          maxLength={maxLength}
          lineLength={lineLength}
          multiline={multiline}
          rows={rows}
          counter={counter}
        />
      )}
    </FormField>
  )
}

function WrappedTextarea({
  id,
  name,
  inputRef,
  value,
  onChange,
  onBlur,
  disabled,
  invalid,
  placeholder,
  maxLength,
  lineLength,
  multiline,
  rows,
  counter,
}: {
  id: string
  name: string
  /** react-hook-form's ref callback, for focusing the field on error. */
  inputRef: (element: HTMLTextAreaElement | null) => void
  value: string
  onChange: (value: string) => void
  onBlur: () => void
  disabled?: boolean
  invalid: boolean
  placeholder?: string
  maxLength: number
  lineLength: number
  multiline: boolean
  rows: number
  counter: "always" | "focus"
}) {
  const ref = React.useRef<HTMLTextAreaElement | null>(null)
  const pendingCaret = React.useRef<number | null>(null)
  const [focused, setFocused] = React.useState(false)
  const wrapped = React.useMemo(
    () => wrapText(value, lineLength),
    [value, lineLength]
  )

  // Rewrapping replaces the textarea's text, so put the caret back after it.
  React.useLayoutEffect(() => {
    if (pendingCaret.current === null || !ref.current) return
    const caret = displayCaret(wrapped.map, pendingCaret.current)
    ref.current.setSelectionRange(caret, caret)
    pendingCaret.current = null
  }, [wrapped])

  const setRefs = (element: HTMLTextAreaElement | null) => {
    ref.current = element
    inputRef(element)
  }

  const counterId = `${id}-count`
  const showCounter = counter === "always" || focused
  const atLimit = value.length >= maxLength

  return (
    <div className="flex flex-col gap-1">
      <Textarea
        ref={setRefs}
        id={id}
        name={name}
        rows={rows}
        value={wrapped.text}
        placeholder={placeholder}
        disabled={disabled}
        aria-invalid={invalid}
        aria-describedby={counterId}
        // The control's height for a single line, growing a line at a time.
        className={cn(
          "resize-none",
          rows === 1 &&
            "min-h-control-large py-[calc((var(--spacing-control-large)-var(--text-body-medium--line-height))/2-1px)]"
        )}
        onKeyDown={(event) => {
          if (!multiline && event.key === "Enter") event.preventDefault()
        }}
        onChange={(event) => {
          const next = applyWrappedEdit({
            raw: value,
            before: wrapped.text,
            map: wrapped.map,
            after: event.target.value,
            maxLength,
            multiline,
          })
          pendingCaret.current = next.caret
          if (next.raw === value) {
            // Nothing stored changed (a blocked keystroke at the limit, or a
            // forced break deleted): restore the text the textarea dropped.
            event.target.value = wrapped.text
            const caret = displayCaret(wrapped.map, next.caret)
            event.target.setSelectionRange(caret, caret)
            pendingCaret.current = null
            return
          }
          onChange(next.raw)
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false)
          onBlur()
        }}
      />
      <span
        id={counterId}
        data-edit-only
        className={cn(
          "self-end text-body-small tabular-nums",
          atLimit ? "text-destructive" : "text-muted-foreground",
          !showCounter && "sr-only"
        )}
      >
        {value.length}/{maxLength}
      </span>
    </div>
  )
}
