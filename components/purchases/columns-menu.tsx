"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import {
  column,
  DEFAULT_LAYOUT,
  normaliseOrder,
  type ColumnId,
  type ColumnLayout,
  type Tab,
} from "@/lib/purchases/table"
import {
  Columns3Icon,
  GripVerticalIcon,
  LockIcon,
  PinIcon,
  PinOffIcon,
  SearchIcon,
  Undo2Icon,
  XIcon,
} from "@/components/icons"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"

/**
 * One duration and one curve for rows sliding aside and for the dragged row
 * settling into its slot, so the drop reads as the drag finishing.
 */
const SETTLE_MS = 200
const EASE = "cubic-bezier(0.2, 0, 0, 1)"
const ROW_HEIGHT = 32

type Drag = {
  id: ColumnId
  from: number
  to: number
  dy: number
  height: number
  settling: boolean
}

/**
 * The Voucher Desk's Columns panel, on Foundations tokens. It applies as you
 * go (the table behind is the preview): search, drag or arrow keys to
 * reorder, pin to send a column to the front, Reset Width and Reset Default.
 */
export function ColumnsMenu({
  tab,
  layout,
  onChange,
  onResetWidths,
  onResetDefault,
}: {
  tab: Tab
  layout: ColumnLayout
  onChange: (change: (layout: ColumnLayout) => ColumnLayout) => void
  onResetWidths: () => void
  onResetDefault: () => void
}) {
  const [open, setOpen] = React.useState(false)
  const [query, setQuery] = React.useState("")
  const [drag, setDrag] = React.useState<Drag | null>(null)
  const search = React.useRef<HTMLInputElement>(null)
  const list = React.useRef<HTMLDivElement>(null)
  const rows = React.useRef(new Map<ColumnId, HTMLElement>())
  const settle = React.useRef(0)
  React.useEffect(() => () => window.clearTimeout(settle.current), [])

  const { order, visible, pinned } = layout
  // On Needs review the Sync status slot holds Status, so it's offered there
  // under that name.
  const label = (id: ColumnId) =>
    id === "sync" && tab === "review" ? "Status" : column(id).label
  const locked = (id: ColumnId) =>
    column(id).locked || (id === "sync" && tab === "review")
  const filtering = query.trim().length > 0
  const matches = order.filter((id) =>
    label(id).toLowerCase().includes(query.trim().toLowerCase())
  )
  // Blue while the table isn't showing the standard set.
  const changed =
    visible.length !== DEFAULT_LAYOUT.visible.length ||
    DEFAULT_LAYOUT.visible.some((id) => !visible.includes(id))

  const toggle = (id: ColumnId, on: boolean) =>
    onChange((current) => {
      if (!on && current.visible.length === 1) return current
      return {
        ...current,
        visible: on
          ? [...current.visible, id]
          : current.visible.filter((v) => v !== id),
        pinned: on ? current.pinned : current.pinned.filter((p) => p !== id),
      }
    })

  // Pins stack left to right in the order they were made. Unpinning leaves
  // the column where it is: the first unpinned slot. A pinned column can't be
  // hidden, so pinning a hidden one shows it.
  const togglePin = (id: ColumnId) =>
    onChange((current) => {
      if (current.pinned.includes(id))
        return { ...current, pinned: current.pinned.filter((p) => p !== id) }
      const next = [...current.pinned, id]
      return {
        ...current,
        pinned: next,
        order: normaliseOrder(current.order, next),
        visible: current.visible.includes(id)
          ? current.visible
          : [...current.visible, id],
      }
    })

  /** Moves a column to slot `to`, never into the pinned block. */
  const move = (id: ColumnId, to: number) =>
    onChange((current) => {
      const from = current.order.indexOf(id)
      const target = Math.min(
        Math.max(to, current.pinned.length),
        current.order.length - 1
      )
      if (from < 0 || from === target || current.pinned.includes(id))
        return current
      const next = [...current.order]
      next.splice(target, 0, next.splice(from, 1)[0])
      return { ...current, order: next }
    })

  // Drag to reorder. The list holds still while the drag is expressed as
  // transforms; the order is written once, after the row has landed.
  const startDrag = (id: ColumnId, event: React.PointerEvent) => {
    event.preventDefault()
    const height = rows.current.get(id)?.offsetHeight ?? ROW_HEIGHT
    const from = order.indexOf(id)
    const startY = event.clientY
    const first = pinned.length
    const last = order.length - 1
    const startScroll = list.current?.scrollTop ?? 0
    let to = from
    let dy = 0
    setDrag({ id, from, to, dy, height, settling: false })
    const onMove = (e: PointerEvent) => {
      dy = e.clientY - startY + ((list.current?.scrollTop ?? 0) - startScroll)
      to = Math.min(Math.max(from + Math.round(dy / height), first), last)
      setDrag({ id, from, to, dy, height, settling: false })
    }
    const onUp = () => {
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", onUp)
      window.removeEventListener("pointercancel", onUp)
      document.body.style.removeProperty("cursor")
      document.body.style.removeProperty("user-select")
      if (to === from && Math.abs(dy) < 2) return setDrag(null)
      setDrag({
        id,
        from,
        to,
        dy: (to - from) * height,
        height,
        settling: true,
      })
      settle.current = window.setTimeout(() => {
        move(id, to)
        setDrag(null)
      }, SETTLE_MS)
    }
    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", onUp)
    window.addEventListener("pointercancel", onUp)
    document.body.style.setProperty("cursor", "grabbing")
    document.body.style.setProperty("user-select", "none")
  }

  const shift = (index: number, dragged: boolean) => {
    if (!drag) return 0
    if (dragged) return drag.dy
    if (drag.from < drag.to && index > drag.from && index <= drag.to)
      return -drag.height
    if (drag.from > drag.to && index >= drag.to && index < drag.from)
      return drag.height
    return 0
  }

  // Order changes without a drag (pin, arrow keys, Reset Default) animate the
  // same way: measure where each row was, start it there, let it ease home.
  const tops = React.useRef(new Map<ColumnId, number>())
  const layoutKey = `${order.join("|")}::${pinned.join("|")}`
  const lastKey = React.useRef(layoutKey)
  React.useLayoutEffect(() => {
    const reordered = lastKey.current !== layoutKey
    lastKey.current = layoutKey
    for (const [id, node] of rows.current) {
      const top = node.getBoundingClientRect().top
      const was = tops.current.get(id)
      if (
        reordered &&
        !drag &&
        was !== undefined &&
        Math.abs(was - top) > 0.5
      ) {
        node.style.transition = "none"
        node.style.transform = `translateY(${was - top}px)`
        requestAnimationFrame(() => {
          node.style.transition = `transform ${SETTLE_MS}ms ${EASE}`
          node.style.transform = "translateY(0px)"
        })
      }
      tops.current.set(id, top)
    }
    for (const id of [...tops.current.keys()])
      if (!rows.current.has(id)) tops.current.delete(id)
  })

  // While the panel is open, "/" goes to its search, as the toolbar promises.
  React.useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (e.key !== "/" || target.closest("input, textarea")) return
      e.preventDefault()
      search.current?.focus()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open])

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setQuery("")
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          type="button"
          aria-label="Customize columns"
          title="Customize columns"
          className={cn(
            // Narrowed beside the record panel: the icon alone (page-header).
            "@max-[50rem]/toolbar:w-control-medium @max-[50rem]/toolbar:px-0",
            changed &&
              "border-(--aia-border-selected) bg-selected text-(--aia-text-selected) hover:bg-(--aia-background-selected-hovered) hover:text-(--aia-text-selected)"
          )}
        >
          <Columns3Icon className="text-(--aia-icon)" />
          <span className="@max-[50rem]/toolbar:sr-only">Columns</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-[300px] gap-0 p-0"
        // The table is the preview: a drag that leaves the panel isn't a
        // dismissal.
        onPointerDownOutside={(e) => drag && e.preventDefault()}
      >
        <div className="flex items-center gap-2 border-b px-4 py-2">
          <SearchIcon className="size-4 shrink-0 text-icon" />
          <input
            ref={search}
            aria-label="Search columns"
            placeholder="Search…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-6 w-full min-w-0 bg-transparent text-body-medium outline-none placeholder:text-muted-foreground"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setQuery("")
                search.current?.focus()
              }}
              className="shrink-0 rounded-xs text-icon outline-none hover:text-foreground focus-visible:shadow-focus-ring"
            >
              <XIcon className="size-4" />
            </button>
          )}
        </div>

        {/* Every column, hidden ones included: the order belongs to the
            column, so unticking and ticking puts it back where it was. */}
        <div ref={list} className="max-h-80 overflow-y-auto px-2.5 py-1">
          {matches.length === 0 ? (
            <p className="px-3 py-8 text-center text-body-small text-label">
              No column matches “{query.trim()}”.
            </p>
          ) : (
            matches.map((id, index) => {
              const isPinned = pinned.includes(id)
              const isLocked = locked(id)
              const checked = visible.includes(id)
              const dragged = drag?.id === id
              return (
                <div
                  key={id}
                  ref={(node) => {
                    if (node) rows.current.set(id, node)
                    else rows.current.delete(id)
                  }}
                  style={{
                    transform: `translateY(${shift(index, dragged)}px)`,
                    // The dragged row follows the pointer exactly; easing it
                    // would only add lag. It eases once it's settling.
                    transition:
                      dragged && !drag?.settling
                        ? "none"
                        : `transform ${SETTLE_MS}ms ${EASE}`,
                    willChange: drag ? "transform" : undefined,
                  }}
                  className={cn(
                    "group/row relative flex h-8 items-center gap-2 rounded-md px-1",
                    dragged && "z-[1] bg-popover shadow-overlay"
                  )}
                >
                  {isPinned || filtering ? (
                    // Keeps every label on the same x.
                    <span className="size-5 shrink-0" />
                  ) : (
                    <button
                      type="button"
                      aria-label={`Reorder ${label(id)}`}
                      onPointerDown={(e) => startDrag(id, e)}
                      onKeyDown={(e) => {
                        if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return
                        e.preventDefault()
                        move(
                          id,
                          order.indexOf(id) + (e.key === "ArrowDown" ? 1 : -1)
                        )
                      }}
                      className="flex size-5 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-icon outline-none hover:text-foreground focus-visible:shadow-focus-ring active:cursor-grabbing"
                    >
                      <GripVerticalIcon className="size-3" />
                    </button>
                  )}
                  {isLocked ? (
                    // Always shown, so no choice to offer: a padlock, not a
                    // ticked box that won't untick.
                    <span
                      className="flex size-4 shrink-0 items-center justify-center text-icon"
                      title={`${label(id)} is always shown`}
                    >
                      <LockIcon className="size-3" />
                      <span className="sr-only">{label(id)} is locked</span>
                    </span>
                  ) : (
                    <Checkbox
                      id={`column-${id}`}
                      checked={checked}
                      disabled={checked && visible.length === 1}
                      onCheckedChange={(on) => toggle(id, on === true)}
                    />
                  )}
                  <label
                    htmlFor={isLocked ? undefined : `column-${id}`}
                    className={cn(
                      "min-w-0 flex-1 truncate text-body-medium",
                      !isLocked && "cursor-pointer"
                    )}
                  >
                    {label(id)}
                  </label>
                  <button
                    type="button"
                    onClick={() => togglePin(id)}
                    aria-label={
                      isPinned ? `Unpin ${label(id)}` : `Pin ${label(id)}`
                    }
                    aria-pressed={isPinned}
                    title={
                      isPinned
                        ? "Unpin: lets the column be reordered"
                        : "Pin: moves the column to the front"
                    }
                    className={cn(
                      "flex size-5 shrink-0 items-center justify-center rounded-md transition-opacity duration-(--aia-motion-duration-short) outline-none hover:bg-hover focus-visible:opacity-100 focus-visible:shadow-focus-ring",
                      isPinned
                        ? "text-(--aia-icon-brand)"
                        : "text-icon opacity-0 group-hover/row:opacity-100 hover:text-foreground"
                    )}
                  >
                    {isPinned ? (
                      <PinOffIcon className="size-3" />
                    ) : (
                      <PinIcon className="size-3" />
                    )}
                  </button>
                </div>
              )
            })
          )}
        </div>

        {/* Neutral, not red: a reset is an undo; red is for deletes. */}
        <div className="flex items-start gap-2.5 border-t px-4 pt-2 pb-3">
          {(
            [
              ["Reset Width", onResetWidths],
              ["Reset Default", onResetDefault],
            ] as const
          ).map(([text, onClick]) => (
            <button
              key={text}
              type="button"
              onClick={() => {
                onClick()
                setQuery("")
              }}
              className="flex flex-1 items-center justify-center gap-2 rounded-md p-1 text-label-medium whitespace-nowrap text-label outline-none hover:bg-hover hover:text-foreground focus-visible:shadow-focus-ring"
            >
              <Undo2Icon className="size-3" />
              {text}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}
