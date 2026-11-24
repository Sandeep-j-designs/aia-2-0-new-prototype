"use client"

import * as React from "react"
import {
  addMonths,
  endOfMonth,
  endOfQuarter,
  endOfWeek,
  format,
  isSameDay,
  startOfDay,
  startOfMonth,
  startOfQuarter,
  startOfWeek,
  subDays,
  subMonths,
  subQuarters,
  subWeeks,
} from "date-fns"

import { cn } from "@/lib/utils"
import type { DateRange } from "@/lib/purchases/table"
import { TODAY } from "@/lib/purchases/bills"
import { formatDate } from "@/lib/format"
import { parseTyped } from "@/components/form/date-field"
import {
  CalendarIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from "@/components/icons"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Field, FieldLabel } from "@/components/ui/field"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

const fyStartOf = (date: Date) =>
  new Date(date.getMonth() >= 3 ? date.getFullYear() : date.getFullYear() - 1, 3, 1)

const today = startOfDay(TODAY)

const PRESETS: { value: string; label: string; range: () => DateRange }[] = [
  { value: "today", label: "Today", range: () => ({ from: today, to: today }) },
  {
    value: "yesterday",
    label: "Yesterday",
    range: () => ({ from: subDays(today, 1), to: subDays(today, 1) }),
  },
  {
    value: "this-week",
    label: "This week",
    range: () => ({ from: startOfWeek(today), to: endOfWeek(today) }),
  },
  {
    value: "last-week",
    label: "Last week",
    range: () => {
      const day = subWeeks(today, 1)
      return { from: startOfWeek(day), to: endOfWeek(day) }
    },
  },
  {
    value: "this-month",
    label: "This month",
    range: () => ({ from: startOfMonth(today), to: endOfMonth(today) }),
  },
  {
    value: "last-month",
    label: "Last month",
    range: () => {
      const day = subMonths(today, 1)
      return { from: startOfMonth(day), to: endOfMonth(day) }
    },
  },
  {
    value: "this-quarter",
    label: "This quarter",
    range: () => ({ from: startOfQuarter(today), to: endOfQuarter(today) }),
  },
  {
    value: "last-quarter",
    label: "Last quarter",
    range: () => {
      const day = subQuarters(today, 1)
      return { from: startOfQuarter(day), to: endOfQuarter(day) }
    },
  },
  {
    value: "this-fy",
    label: "This financial year",
    range: () => {
      const from = fyStartOf(today)
      return { from, to: endOfMonth(addMonths(from, 11)) }
    },
  },
  {
    value: "last-fy",
    label: "Last financial year",
    range: () => {
      const from = subMonths(fyStartOf(today), 12)
      return { from, to: endOfMonth(addMonths(from, 11)) }
    },
  },
]

function presetOf(range: DateRange | undefined) {
  if (!range) return "custom"
  const match = PRESETS.find((preset) => {
    const { from, to } = preset.range()
    return isSameDay(from, range.from) && isSameDay(to, range.to)
  })
  return match?.value ?? "custom"
}

// Books go back years; the month list covers the last five FYs.
const FIRST_MONTH = subMonths(fyStartOf(today), 48)

/**
 * "Show <date> for" a preset, or From / To typed or picked on two
 * month calendars side by side. `live` applies every pick; otherwise the
 * foot has Apply.
 */
export function DateRangePicker({
  label,
  value,
  onChange,
  live = false,
  future = false,
  onDone,
}: {
  /** "bill date", as in "Show bill date for". */
  label: string
  value?: DateRange
  onChange: (range: DateRange | undefined) => void
  live?: boolean
  future?: boolean
  onDone?: () => void
}) {
  const [draft, setDraft] = React.useState<DateRange | undefined>(value)
  const current = live ? value : draft
  // From and To are filled one at a time, so they live apart until both exist.
  const [from, setFrom] = React.useState<Date | undefined>(current?.from)
  const [to, setTo] = React.useState<Date | undefined>(current?.to)
  const [preset, setPreset] = React.useState(() => presetOf(current))

  const lastMonth = future ? addMonths(startOfMonth(today), 24) : startOfMonth(today)
  const [fromMonth, setFromMonth] = React.useState(() =>
    startOfMonth(from ?? subMonths(today, 1))
  )
  const [toMonth, setToMonth] = React.useState(() => startOfMonth(to ?? today))

  function commit(nextFrom: Date | undefined, nextTo: Date | undefined) {
    // A From after To swaps them, so the range always reads forwards.
    if (nextFrom && nextTo && nextFrom > nextTo) [nextFrom, nextTo] = [nextTo, nextFrom]
    setFrom(nextFrom)
    setTo(nextTo)
    const range = nextFrom && nextTo ? { from: nextFrom, to: nextTo } : undefined
    if (range || (!nextFrom && !nextTo)) {
      if (live) onChange(range)
      else setDraft(range)
    }
  }

  function choosePreset(next: string) {
    setPreset(next)
    const found = PRESETS.find((p) => p.value === next)
    if (!found) return
    const range = found.range()
    commit(range.from, range.to)
    setFromMonth(startOfMonth(range.from))
    setToMonth(startOfMonth(range.to))
  }

  function pickFrom(date: Date | undefined) {
    setPreset("custom")
    commit(date, to)
  }

  function pickTo(date: Date | undefined) {
    setPreset("custom")
    commit(from, date)
  }

  const range = from && to ? { from, to } : undefined
  const disabled = future ? undefined : { after: today }

  return (
    <div className="flex w-[35rem] flex-col gap-4">
      <Field className="gap-2">
        <FieldLabel htmlFor="date-range-preset">Show {label} for</FieldLabel>
        <Select value={preset} onValueChange={choosePreset}>
          <SelectTrigger id="date-range-preset" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PRESETS.map((p) => (
              <SelectItem key={p.value} value={p.value}>
                {p.label}
              </SelectItem>
            ))}
            <SelectItem value="custom">Custom</SelectItem>
          </SelectContent>
        </Select>
      </Field>

      <div className="grid grid-cols-2 gap-6">
        <DateColumn
          id="date-range-from"
          title="From"
          value={from}
          range={range}
          month={fromMonth}
          onMonthChange={setFromMonth}
          lastMonth={lastMonth}
          disabled={disabled}
          onPick={(date) => {
            pickFrom(date)
            if (date) setFromMonth(startOfMonth(date))
          }}
        />
        <DateColumn
          id="date-range-to"
          title="To"
          value={to}
          range={range}
          month={toMonth}
          onMonthChange={setToMonth}
          lastMonth={lastMonth}
          disabled={disabled}
          onPick={(date) => {
            pickTo(date)
            if (date) setToMonth(startOfMonth(date))
          }}
        />
      </div>

      <div className="flex items-center gap-2 border-t pt-3">
        <span className="mr-auto truncate text-body-small text-label">
          {range
            ? `${format(range.from, "d MMM yyyy")} – ${format(range.to, "d MMM yyyy")}`
            : "Any date"}
        </span>
        <Button
          variant="ghost"
          size="sm"
          disabled={!from && !to}
          onClick={() => {
            setPreset("custom")
            commit(undefined, undefined)
          }}
        >
          Clear
        </Button>
        {!live && (
          <Button
            size="sm"
            disabled={Boolean(from) !== Boolean(to)}
            onClick={() => {
              onChange(draft)
              onDone?.()
            }}
          >
            Apply
          </Button>
        )}
      </div>
    </div>
  )
}

/** One side of the range: a typeable date over its own month calendar. */
function DateColumn({
  id,
  title,
  value,
  range,
  month,
  onMonthChange,
  lastMonth,
  disabled,
  onPick,
}: {
  id: string
  title: string
  value?: Date
  range?: DateRange
  month: Date
  onMonthChange: (month: Date) => void
  lastMonth: Date
  disabled?: { after: Date }
  onPick: (date: Date | undefined) => void
}) {
  const [text, setText] = React.useState(value ? formatDate(value) : "")
  const inputRef = React.useRef<HTMLInputElement>(null)

  // Calendar and preset picks rewrite the text, never under the cursor.
  React.useEffect(() => {
    if (document.activeElement === inputRef.current) return
    setText(value ? formatDate(value) : "")
  }, [value])

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <FieldLabel htmlFor={id}>{title}</FieldLabel>
      <InputGroup>
        <InputGroupInput
          id={id}
          ref={inputRef}
          value={text}
          placeholder="dd/mm/yyyy"
          inputMode="numeric"
          onChange={(event) => {
            setText(event.target.value)
            const date = parseTyped(event.target.value, true)
            if (date) onPick(date)
          }}
          onBlur={() => {
            const date = text.trim() ? parseTyped(text) : undefined
            if (!text.trim()) onPick(undefined)
            else if (date) onPick(date)
            const shown = text.trim() ? (date ?? value) : undefined
            setText(shown ? formatDate(shown) : "")
          }}
        />
        <InputGroupAddon align="inline-end">
          <CalendarIcon className="text-icon" />
        </InputGroupAddon>
      </InputGroup>

      <div className="flex h-9 items-center gap-1 rounded-md border border-input p-1 [&>button]:h-full">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Previous month"
          disabled={month <= FIRST_MONTH}
          onClick={() => onMonthChange(subMonths(month, 1))}
        >
          <ChevronLeftIcon />
        </Button>
        <MonthPicker
          label={`${title} month`}
          month={month}
          first={FIRST_MONTH}
          last={lastMonth}
          onPick={onMonthChange}
        />
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Next month"
          disabled={month >= lastMonth}
          onClick={() => onMonthChange(addMonths(month, 1))}
        >
          <ChevronRightIcon />
        </Button>
      </div>

      <Calendar
        mode="single"
        month={month}
        onMonthChange={onMonthChange}
        selected={value}
        onSelect={(date) => onPick(date ?? value)}
        disabled={disabled}
        modifiers={range ? { inRange: range } : undefined}
        modifiersClassNames={{ inRange: "bg-muted !rounded-none first:!rounded-l-md last:!rounded-r-md" }}
        hideNavigation
        showOutsideDays={false}
        formatters={{ formatWeekdayName: (day) => format(day, "EEEEEE") }}
        components={{ MonthCaption: () => <></> }}
        className="w-full p-0 [--cell-size:--spacing(9)]"
        classNames={{
          root: "w-full",
          month: "flex w-full flex-col gap-2",
          weekday:
            "flex-1 text-body-small text-(--aia-text-brand) select-none",
          week: "mt-1 flex w-full",
        }}
      />
    </div>
  )
}

/** The month title opens a year with its twelve months; one click jumps. */
function MonthPicker({
  label,
  month,
  first,
  last,
  onPick,
}: {
  label: string
  month: Date
  first: Date
  last: Date
  onPick: (month: Date) => void
}) {
  const [open, setOpen] = React.useState(false)
  const [year, setYear] = React.useState(month.getFullYear())
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) setYear(month.getFullYear())
        setOpen(next)
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={label}
          className="flex h-full flex-1 items-center justify-center gap-2 rounded-sm text-label-medium outline-none hover:bg-hover focus-visible:shadow-focus-ring"
        >
          {format(month, "MMMM yyyy")}
          <ChevronDownIcon className="size-4 text-icon" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="center" className="w-64 p-3">
        <div className="mb-2 flex items-center justify-between">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Previous year"
            disabled={year <= first.getFullYear()}
            onClick={() => setYear(year - 1)}
          >
            <ChevronLeftIcon />
          </Button>
          <span className="text-label-medium">{year}</span>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Next year"
            disabled={year >= last.getFullYear()}
            onClick={() => setYear(year + 1)}
          >
            <ChevronRightIcon />
          </Button>
        </div>
        <div className="grid grid-cols-3 gap-1">
          {Array.from({ length: 12 }, (_, i) => {
            const option = new Date(year, i, 1)
            const selected =
              option.getFullYear() === month.getFullYear() &&
              option.getMonth() === month.getMonth()
            return (
              <button
                key={i}
                type="button"
                aria-pressed={selected}
                disabled={option < first || option > last}
                onClick={() => {
                  onPick(option)
                  setOpen(false)
                }}
                className={cn(
                  "h-control-medium rounded-md text-body-medium outline-none hover:bg-hover focus-visible:shadow-focus-ring disabled:pointer-events-none disabled:text-muted-foreground",
                  selected &&
                    "bg-selected text-(--aia-text-selected) hover:bg-(--aia-background-selected-hovered)"
                )}
              >
                {format(option, "MMM")}
              </button>
            )
          })}
        </div>
      </PopoverContent>
    </Popover>
  )
}
