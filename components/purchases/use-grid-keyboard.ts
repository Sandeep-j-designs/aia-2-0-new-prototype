"use client"

import * as React from "react"

export type GridCell = { row: number; col: number }

/**
 * Spreadsheet-style keyboard navigation for a list table, ported from the
 * Voucher Desk (AIA - Prototype, hooks/pages/inbox/use-grid-keyboard.ts).
 *
 * The table is one tab stop. Arrows move a cell cursor over the body; the
 * header isn't part of it (mouse only). Shift+arrows
 * select a range and Ctrl/⌘+C copies it as tab-separated text. Enter or Space
 * on a cell works its control (vendor picker, inline edit) or opens the bill.
 *
 * Page-level keys (`/`, `?`, Alt+T, Esc) work from anywhere. Typing
 * suppresses everything but Esc, so a `/` in the search box is a slash.
 */

const isTyping = (target: EventTarget | null) => {
  const element = target as HTMLElement | null
  if (!element) return false
  return (
    element.tagName === "INPUT" ||
    element.tagName === "TEXTAREA" ||
    element.tagName === "SELECT" ||
    element.isContentEditable
  )
}

/** Something else has the keyboard: a dialog, sheet, menu or open popover. */
const overlayOpen = () =>
  document.querySelector(
    "[role=dialog], [role=alertdialog], [role=menu], [role=listbox], [data-slot=popover-content]"
  ) !== null

/** The DOM id of one cell, for aria-activedescendant. */
export const gridCellId = (row: number, col: number) =>
  `purchases-grid-${row}-${col}`

const cellSelector = (row: number, col: number) =>
  `[data-grid-row="${row}"][data-grid-col="${col}"]`

/** A control in the cell that does something other than open the bill. */
const cellControl = (cell: Element | null) =>
  cell?.querySelector<HTMLElement>(
    '[role="combobox"], button'
  ) ?? null

/**
 * Works a cell's control the way a keypress would. Menus (the vendor picker)
 * open on a pointer press or a key, never on a bare click, so they get an
 * Enter on their focused trigger; everything else is clicked.
 */
const activate = (control: HTMLElement) => {
  if (control.hasAttribute("aria-haspopup")) {
    control.focus({ preventScroll: true })
    control.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })
    )
  } else control.click()
}

const NAV_KEYS = new Set([
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Home",
  "End",
  "PageUp",
  "PageDown",
])

const clamp = (value: number, max: number) =>
  Math.max(0, Math.min(value, Math.max(0, max)))

export function useGridKeyboard({
  gridRef,
  rowCount,
  colCount,
  onOpenShortcuts,
  onFocusSearch,
  onActivateRow,
  onEscape,
  pageJump = 10,
}: {
  /** The focusable scroller that holds the table. */
  gridRef: React.RefObject<HTMLElement | null>
  rowCount: number
  colCount: number
  onOpenShortcuts: () => void
  onFocusSearch: () => void
  onActivateRow: (row: number) => void
  /** Esc, after the cursor is cleared. */
  onEscape?: () => void
  pageJump?: number
}) {
  const [cursor, setCursor] = React.useState<GridCell | null>(null)
  // Where a Shift+arrow range started; null means just a cursor.
  const [anchor, setAnchor] = React.useState<GridCell | null>(null)

  // The window listener binds once; callbacks change every render.
  const handlers = React.useRef({
    onOpenShortcuts,
    onFocusSearch,
    onActivateRow,
    onEscape,
  })
  React.useEffect(() => {
    handlers.current = {
      onOpenShortcuts,
      onFocusSearch,
      onActivateRow,
      onEscape,
    }
  })

  /** Alt+T resumes where the cursor was; Esc is what forgets it. */
  const enterGrid = React.useCallback(() => {
    setCursor((prev) => prev ?? { row: 0, col: 0 })
    setAnchor(null)
    gridRef.current?.focus({ preventScroll: true })
  }, [gridRef])

  const exitGrid = React.useCallback(() => {
    setCursor(null)
    setAnchor(null)
  }, [])

  // A shorter page, a filter or a new sort can strand the cursor past the
  // last row; pull it back rather than highlight nothing.
  const [bounds, setBounds] = React.useState({ rowCount, colCount })
  if (bounds.rowCount !== rowCount || bounds.colCount !== colCount) {
    setBounds({ rowCount, colCount })
    if (cursor) {
      if (rowCount === 0 || colCount === 0) setCursor(null)
      else
        setCursor({
          row: clamp(cursor.row, rowCount - 1),
          col: clamp(cursor.col, colCount - 1),
        })
    }
  }

  React.useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (overlayOpen()) return
        // Esc in a cell's inline edit cancels the edit, not the cursor.
        if (isTyping(event.target) && gridRef.current?.contains(event.target as Node))
          return
        if (isTyping(event.target)) (event.target as HTMLElement).blur()
        exitGrid()
        handlers.current.onEscape?.()
        return
      }
      if (isTyping(event.target) || overlayOpen()) return
      if (event.key === "?" || (event.shiftKey && event.key === "/")) {
        event.preventDefault()
        handlers.current.onOpenShortcuts()
        return
      }
      if (event.key === "/") {
        event.preventDefault()
        handlers.current.onFocusSearch()
        return
      }
      // `code`, not `key`: on a Mac Option+T arrives as "†".
      if (event.altKey && event.code === "KeyT") {
        event.preventDefault()
        enterGrid()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [enterGrid, exitGrid, gridRef])

  const copyRange = React.useCallback(async () => {
    const grid = gridRef.current
    if (!grid || !cursor) return
    const from = anchor ?? cursor
    const lines: string[] = []
    for (let row = Math.min(from.row, cursor.row); row <= Math.max(from.row, cursor.row); row++) {
      const cells: string[] = []
      for (let col = Math.min(from.col, cursor.col); col <= Math.max(from.col, cursor.col); col++) {
        const cell = grid.querySelector<HTMLElement>(cellSelector(row, col))
        // What's on screen, formatting included: ₹ amounts keep their grouping.
        cells.push((cell?.innerText ?? "").replace(/\s+/g, " ").trim())
      }
      lines.push(cells.join("\t"))
    }
    try {
      await navigator.clipboard.writeText(lines.join("\n"))
    } catch {}
  }, [anchor, cursor, gridRef])

  const onGridKeyDown = React.useCallback(
    (event: React.KeyboardEvent) => {
      // Keys typed into an inline edit, or inside a picker's popover (portalled
      // out of the grid but still bubbling through React), stay there.
      if (isTyping(event.target)) return
      if (!event.currentTarget.contains(event.target as Node)) return
      if (rowCount === 0 || colCount === 0) return
      // Focus left on a control inside a cell (the vendor picker after its
      // menu closes): Enter and Space are the control's own; movement keys
      // hand focus back to the grid and carry on.
      if (event.target !== event.currentTarget) {
        if (!NAV_KEYS.has(event.key)) return
        ;(event.currentTarget as HTMLElement).focus({ preventScroll: true })
      }

      const move = (next: GridCell, extend: boolean) => {
        event.preventDefault()
        setAnchor((prev) => (extend ? (prev ?? cursor) : null))
        setCursor(next)
      }

      // No cursor yet: the first arrow seats it on the first cell.
      if (!cursor) {
        if (event.key.startsWith("Arrow")) {
          event.preventDefault()
          setCursor({ row: 0, col: 0 })
        }
        return
      }

      const lastRow = rowCount - 1
      const lastCol = colCount - 1
      const ctrl = event.ctrlKey || event.metaKey

      switch (event.key) {
        case "ArrowUp":
          return move(
            { ...cursor, row: clamp(cursor.row - 1, lastRow) },
            event.shiftKey
          )
        case "ArrowDown":
          return move(
            { ...cursor, row: clamp(cursor.row + 1, lastRow) },
            event.shiftKey
          )
        case "ArrowLeft":
          return move({ ...cursor, col: clamp(cursor.col - 1, lastCol) }, event.shiftKey)
        case "ArrowRight":
          return move({ ...cursor, col: clamp(cursor.col + 1, lastCol) }, event.shiftKey)
        case "Home":
          return move(ctrl ? { row: 0, col: 0 } : { ...cursor, col: 0 }, event.shiftKey)
        case "End":
          return move(
            ctrl ? { row: lastRow, col: lastCol } : { ...cursor, col: lastCol },
            event.shiftKey
          )
        case "PageUp":
          return move({ ...cursor, row: clamp(cursor.row - pageJump, lastRow) }, event.shiftKey)
        case "PageDown":
          return move({ ...cursor, row: clamp(cursor.row + pageJump, lastRow) }, event.shiftKey)
        case "c":
        case "C":
          if (!ctrl) return
          event.preventDefault()
          void copyRange()
          return
        case "F2":
        case "Enter":
        case " ": {
          event.preventDefault()
          const control = cellControl(
            gridRef.current?.querySelector(cellSelector(cursor.row, cursor.col)) ?? null
          )
          if (control) activate(control)
          // F2 only ever edits; it never opens the bill.
          else if (event.key !== "F2") handlers.current.onActivateRow(cursor.row)
          return
        }
      }
    },
    [colCount, copyRange, cursor, gridRef, pageJump, rowCount]
  )

  // Keep the cursor on screen. The scroller's scroll-padding keeps it clear
  // of the sticky header and pinned columns.
  React.useEffect(() => {
    if (!cursor) return
    gridRef.current
      ?.querySelector(cellSelector(cursor.row, cursor.col))
      ?.scrollIntoView({ block: "nearest", inline: "nearest" })
  }, [cursor, gridRef])

  const range = React.useMemo(() => {
    if (!cursor || !anchor) return null
    return {
      top: Math.min(anchor.row, cursor.row),
      bottom: Math.max(anchor.row, cursor.row),
      left: Math.min(anchor.col, cursor.col),
      right: Math.max(anchor.col, cursor.col),
    }
  }, [anchor, cursor])

  const isCursor = React.useCallback(
    (row: number, col: number) => cursor?.row === row && cursor?.col === col,
    [cursor]
  )
  const isSelected = React.useCallback(
    (row: number, col: number) =>
      !!range &&
      row >= range.top &&
      row <= range.bottom &&
      col >= range.left &&
      col <= range.right,
    [range]
  )

  return {
    cursor,
    activeDescendant: cursor ? gridCellId(cursor.row, cursor.col) : undefined,
    isCursor,
    isSelected,
    onGridKeyDown,
    enterGrid,
    exitGrid,
    setCursor,
    /** Puts focus back on the grid after a cell's control had it. */
    refocus: () => gridRef.current?.focus({ preventScroll: true }),
  }
}

export type GridKeyboard = ReturnType<typeof useGridKeyboard>

/** Props for one cell: id, coordinates and the cursor/range look. */
export function gridCellProps(grid: GridKeyboard | undefined, row: number, col: number) {
  if (!grid) return {}
  return {
    id: gridCellId(row, col),
    "data-grid-row": row,
    "data-grid-col": col,
    "aria-selected": grid.isSelected(row, col),
    "data-grid-cursor": grid.isCursor(row, col) || undefined,
    "data-grid-range": grid.isSelected(row, col) || undefined,
  }
}
