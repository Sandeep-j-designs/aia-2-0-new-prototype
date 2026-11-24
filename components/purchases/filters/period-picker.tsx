"use client"

import * as React from "react"
import {
  addMonths,
  endOfMonth,
  format,
  isSameMonth,
  startOfMonth,
} from "date-fns"

import { cn } from "@/lib/utils"
import type { DateRange } from "@/lib/purchases/table"
import { TODAY } from "@/lib/purchases/bills"
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"

type Mode = "month" | "quarter" | "fy" | "custom"

/** The year an Indian financial year starts in: Apr 2026 – Mar 2027 → 2026. */
const fyOf = (date: Date) =>
  date.getMonth() >= 3 ? date.getFullYear() : date.getFullYear() - 1
const fyStart = (year: number) => new Date(year, 3, 1)
const fyLabel = (year: number) => `FY ${year}-${String(year + 1).slice(2)}`

/** "Oct 2026", "Apr – Jun 2026", "4 Sep – 18 Oct 2026". */
export function describeRange(range: DateRange) {
  const { from, to } = range
  const wholeMonths =
    from.getDate() === 1 && to.getDate() === endOfMonth(to).getDate()
  if (wholeMonths) {
    if (isSameMonth(from, to)) return format(from, "MMM yyyy")
    if (from.getMonth() === 3 && to.getMonth() === 2 && to.getFullYear() === from.getFullYear() + 1)
      return fyLabel(from.getFullYear())
    return from.getFullYear() === to.getFullYear()
      ? `${format(from, "MMM")} – ${format(to, "MMM yyyy")}`
      : `${format(from, "MMM yyyy")} – ${format(to, "MMM yyyy")}`
  }
  return `${format(from, "d MMM")} – ${format(to, "d MMM yyyy")}`
}

/**
 * Month | Quarter | FY | Custom, the way accountants think about periods
 * (see the Date filter decision, 27 Oct). Months run Apr → Mar under the FY.
 * `live` applies every pick; otherwise the foot has Apply.
 */
export function PeriodPicker({
  value,
  onChange,
  live = false,
  future = false,
  onDone,
}: {
  value?: DateRange
  onChange: (range: DateRange | undefined) => void
  live?: boolean
  /** Due dates run ahead of today; other dates can't. */
  future?: boolean
  /** Called after Apply, so a popover can close. */
  onDone?: () => void
}) {
  const [draft, setDraft] = React.useState<DateRange | undefined>(value)
  const [mode, setMode] = React.useState<Mode>("month")
  const [year, setYear] = React.useState(fyOf(value?.from ?? TODAY))
  // A first month click waits here for the second, which makes a range.
  const [anchor, setAnchor] = React.useState<Date | null>(null)
  const current = live ? value : draft

  function pick(range: DateRange | undefined) {
    if (live) onChange(range)
    else setDraft(range)
  }

  function pickMonth(month: Date) {
    if (!anchor) {
      setAnchor(month)
      pick({ from: startOfMonth(month), to: endOfMonth(month) })
      return
    }
    const [a, b] = anchor <= month ? [anchor, month] : [month, anchor]
    setAnchor(null)
    pick({ from: startOfMonth(a), to: endOfMonth(b) })
  }

  const covers = (from: Date, to: Date) =>
    current !== undefined && current.from <= from && current.to >= to

  return (
    <div className="flex w-80 flex-col gap-3">
      <Tabs value={mode} onValueChange={(next) => setMode(next as Mode)}>
        <TabsList className="w-full">
          <TabsTrigger value="month">Month</TabsTrigger>
          <TabsTrigger value="quarter">Quarter</TabsTrigger>
          <TabsTrigger value="fy">FY</TabsTrigger>
          <TabsTrigger value="custom">Custom</TabsTrigger>
        </TabsList>
      </Tabs>

      {(mode === "month" || mode === "quarter") && (
        <div className="flex items-center justify-between">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Previous financial year"
            onClick={() => setYear(year - 1)}
          >
            <ChevronLeftIcon />
          </Button>
          <span className="text-label-medium">{fyLabel(year)}</span>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Next financial year"
            disabled={!future && year >= fyOf(TODAY)}
            onClick={() => setYear(year + 1)}
          >
            <ChevronRightIcon />
          </Button>
        </div>
      )}

      {mode === "month" && (
        <div className="grid grid-cols-4 gap-1">
          {Array.from({ length: 12 }, (_, i) => {
            const month = addMonths(fyStart(year), i)
            const on = covers(startOfMonth(month), endOfMonth(month))
            return (
              <PeriodCell
                key={i}
                selected={on}
                pending={anchor !== null && isSameMonth(anchor, month)}
                disabled={!future && month > TODAY}
                onClick={() => pickMonth(month)}
                className="justify-center"
              >
                {format(month, "MMM")}
              </PeriodCell>
            )
          })}
        </div>
      )}

      {mode === "quarter" && (
        <div className="grid grid-cols-2 gap-1">
          {[0, 1, 2, 3].map((q) => {
            const from = addMonths(fyStart(year), q * 3)
            const to = endOfMonth(addMonths(from, 2))
            return (
              <PeriodCell
                key={q}
                selected={covers(from, to)}
                disabled={!future && from > TODAY}
                onClick={() => pick({ from, to })}
              >
                <span>Q{q + 1}</span>
                <span className="text-body-small text-muted-foreground">
                  {format(from, "MMM")} – {format(to, "MMM")}
                </span>
              </PeriodCell>
            )
          })}
        </div>
      )}

      {mode === "fy" && (
        <div className="flex flex-col gap-1">
          {[0, 1, 2, 3, 4].map((back) => {
            const start = fyOf(TODAY) - back
            const from = fyStart(start)
            const to = endOfMonth(addMonths(from, 11))
            return (
              <PeriodCell
                key={start}
                selected={covers(from, to)}
                onClick={() => pick({ from, to })}
              >
                {fyLabel(start)}
                {back === 0 && (
                  <span className="text-body-small text-muted-foreground">
                    Current
                  </span>
                )}
              </PeriodCell>
            )
          })}
        </div>
      )}

      {mode === "custom" && (
        <Calendar
          mode="range"
          defaultMonth={current?.from ?? TODAY}
          selected={current}
          onSelect={(range) =>
            pick(
              range?.from
                ? { from: range.from, to: range.to ?? range.from }
                : undefined
            )
          }
          disabled={future ? undefined : { after: TODAY }}
          className="self-center p-0"
        />
      )}

      <div className="flex items-center gap-2 border-t pt-3">
        <span className="mr-auto truncate text-body-small text-label">
          {current ? describeRange(current) : "Any date"}
        </span>
        <Button
          variant="ghost"
          size="sm"
          disabled={!current}
          onClick={() => {
            setAnchor(null)
            pick(undefined)
          }}
        >
          Clear
        </Button>
        {!live && (
          <Button
            size="sm"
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

function PeriodCell({
  selected,
  pending,
  className,
  ...props
}: React.ComponentProps<"button"> & { selected: boolean; pending?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn(
        "flex h-control-medium items-center justify-between gap-2 rounded-md px-3 text-body-medium outline-none hover:bg-hover focus-visible:shadow-focus-ring disabled:pointer-events-none disabled:text-muted-foreground",
        selected &&
          "bg-selected text-(--aia-text-selected) hover:bg-(--aia-background-selected-hovered)",
        pending && "shadow-[inset_0_0_0_1px_var(--aia-border-selected)]",
        className
      )}
      {...props}
    />
  )
}
