"use client"

import * as React from "react"

import {
  columnsFor,
  DEFAULT_LAYOUT,
  readLayout,
  SIZES,
  type ColumnLayout,
  type Tab,
} from "@/lib/purchases/table"
import { useColumnWidths } from "@/components/table/use-column-widths"

// The arrangement lasts for the browser session, as the Voucher Desk's does:
// it survives moving between pages, not a new day. Only choices are stored;
// widths worked out from the window never are.
const KEY = "purchases.columns.v3"
const CHANGED = "purchases:columns"

function read() {
  try {
    return sessionStorage.getItem(KEY)
  } catch {
    return null
  }
}

function write(layout: ColumnLayout) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(layout))
  } catch {}
  window.dispatchEvent(new Event(CHANGED))
}

/**
 * The Purchases arrangement: which columns show, in what order, pinned
 * (the Columns menu), with widths from the shared table standard
 * (useColumnWidths). Order, visibility and widths are stored together.
 */
export function useColumnLayout(tab: Tab) {
  const saved = React.useSyncExternalStore(
    (notify) => {
      window.addEventListener(CHANGED, notify)
      return () => window.removeEventListener(CHANGED, notify)
    },
    read,
    () => null
  )
  const stored = React.useMemo(() => {
    try {
      return readLayout(JSON.parse(saved ?? "null"))
    } catch {
      return DEFAULT_LAYOUT
    }
  }, [saved])

  const update = React.useCallback(
    (change: (layout: ColumnLayout) => ColumnLayout) => write(change(stored)),
    [stored]
  )

  const columns = columnsFor(tab, stored)
  const sizing = useColumnWidths({
    shown: columns.map((c) => c.id),
    sizes: SIZES,
    set: stored.widths,
    onCommit: (widths) => write({ ...stored, widths }),
  })

  return {
    ...sizing,
    layout: { ...stored, widths: sizing.set },
    columns,
    update,
    resetDefault: () => write(DEFAULT_LAYOUT),
  }
}

export type ColumnSizing = ReturnType<typeof useColumnLayout>
