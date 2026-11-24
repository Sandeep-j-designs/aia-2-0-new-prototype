"use client"

import * as React from "react"
import { isValid, parse } from "date-fns"
import { CalendarIcon, XIcon } from "@/components/icons"
import type { FieldValues } from "react-hook-form"

import { formatDate } from "@/lib/format"
import { Calendar } from "@/components/ui/calendar"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { FormField, type FormFieldProps, type RenderProps } from "./form-field"

type DateFieldProps<T extends FieldValues> = FormFieldProps<
  T,
  Date | undefined
> & {
  placeholder?: string
}

// Books go back years; the month/year dropdowns cover this span.
const START_MONTH = new Date(new Date().getFullYear() - 10, 0)
const END_MONTH = new Date(new Date().getFullYear() + 2, 11)

/**
 * Reads 12/11/2026, 12-11-2026, 12.11.26 and so on as day-first. While
 * typing (`complete`), only a four-digit year counts, so "12/11/20" on its
 * way to 2026 isn't taken as 2020.
 */
export function parseTyped(text: string, complete = false) {
  const clean = text.trim().replace(/[-.\s]/g, "/")
  if (!/^\d{1,2}\/\d{1,2}\/(\d{2}|\d{4})$/.test(clean)) return undefined
  const patterns = complete ? ["d/M/yyyy"] : ["d/M/yyyy", "d/M/yy"]
  for (const pattern of patterns) {
    const date = parse(clean, pattern, new Date())
    if (isValid(date) && date.getFullYear() > 1900) return date
  }
  return undefined
}

/**
 * shadcn's "date picker with input": type the date, or open the calendar
 * from the icon. The calendar opens below the whole field, at its width.
 */
export function DateField<T extends FieldValues>({
  placeholder = "DD/MM/YYYY",
  ...props
}: DateFieldProps<T>) {
  return (
    <FormField {...props}>
      {(render) => (
        <DateInput
          placeholder={placeholder}
          label={props.label}
          clearable={!props.required}
          {...render}
        />
      )}
    </FormField>
  )
}

function DateInput<T extends FieldValues>({
  field,
  fieldState,
  id,
  placeholder,
  label,
  clearable,
}: RenderProps<T, Date | undefined> & {
  placeholder: string
  label: string
  /** False on mandatory dates: no ×. */
  clearable: boolean
}) {
  const value = field.value as Date | undefined
  const [open, setOpen] = React.useState(false)
  const [text, setText] = React.useState(value ? formatDate(value) : "")
  const [month, setMonth] = React.useState<Date | undefined>(value)
  const inputRef = React.useRef<HTMLInputElement | null>(null)

  // Picks from the calendar (or a form reset) rewrite the text, but never
  // under the cursor while someone is typing.
  React.useEffect(() => {
    if (document.activeElement === inputRef.current) return
    setText(value ? formatDate(value) : "")
  }, [value])

  function commit(next: Date | undefined) {
    field.onChange(next)
    setMonth(next)
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <InputGroup>
          <InputGroupInput
            id={id}
            ref={(node) => {
              inputRef.current = node
              field.ref(node)
            }}
            value={text}
            placeholder={placeholder}
            inputMode="numeric"
            aria-invalid={fieldState.invalid}
            onChange={(event) => {
              setText(event.target.value)
              const date = parseTyped(event.target.value, true)
              if (date) commit(date)
            }}
            onBlur={() => {
              const date = text.trim() ? parseTyped(text) : undefined
              if (!text.trim()) commit(undefined)
              else if (date) commit(date)
              // Unreadable text goes back to the last good date.
              const shown = text.trim() ? (date ?? value) : undefined
              setText(shown ? formatDate(shown) : "")
              field.onBlur()
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault()
                setOpen(true)
              }
            }}
          />
          <InputGroupAddon align="inline-end">
            {value && clearable && (
              <InputGroupButton
                size="icon-xs"
                aria-label={`Clear ${label}`}
                onClick={() => {
                  commit(undefined)
                  setText("")
                  inputRef.current?.focus()
                }}
              >
                <XIcon />
              </InputGroupButton>
            )}
            <PopoverTrigger asChild>
              <InputGroupButton size="icon-xs" aria-label="Open calendar">
                <CalendarIcon />
              </InputGroupButton>
            </PopoverTrigger>
          </InputGroupAddon>
        </InputGroup>
      </PopoverAnchor>
      <PopoverContent
        align="start"
        className="w-(--radix-popover-trigger-width) min-w-64 p-0"
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <Calendar
          mode="single"
          selected={value}
          month={month}
          onMonthChange={setMonth}
          captionLayout="dropdown"
          startMonth={START_MONTH}
          endMonth={END_MONTH}
          className="w-full [--cell-size:--spacing(9)]"
          classNames={{ root: "w-full" }}
          onSelect={(date) => {
            commit(date)
            setText(date ? formatDate(date) : "")
            setOpen(false)
            inputRef.current?.focus()
          }}
        />
      </PopoverContent>
    </Popover>
  )
}
