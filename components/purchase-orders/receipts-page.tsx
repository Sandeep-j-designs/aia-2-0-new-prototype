"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { format } from "date-fns"
import { toast } from "sonner"

import { cn } from "@/lib/utils"
import type { LineLink } from "@/lib/purchase-orders/links"
import { vendorName } from "@/lib/purchase-orders/orders"
import {
  receiptOrders,
  receiptStatus,
  type ReceiptNote,
} from "@/lib/purchase-orders/receipt-notes"
import {
  godownName,
  inReceiptTab,
  matchesReceipt,
  nextReceiptSort,
  NO_FILTERS,
  RECEIPT_COLUMNS,
  RECEIPT_SIZES,
  RECEIPT_TABS,
  sortReceipts,
  type Filters,
  type ReceiptSort,
  type ReceiptTab,
} from "@/lib/purchase-orders/receipt-table"
import { PlusIcon, SearchIcon, SlashIcon } from "@/components/icons"
import { useCan } from "@/components/rbac/role-provider"
import { Button } from "@/components/ui/button"
import { BulkActionBar } from "@/components/purchases/bulk-action-bar"
import { EmptyState, Pager } from "@/components/purchases/list-parts"
import { FilterChip } from "@/components/purchases/page-header"
import { SyncCell } from "@/components/purchases/statuses"
import {
  ActionsCell,
  ActionsHeader,
  cell,
  HeaderCell,
  rowBackground,
  SelectAllCell,
  SelectCell,
  secondary,
  SkeletonRows,
  type RowAction,
} from "@/components/purchases/table-parts"
import {
  ACTIONS_WIDTH,
  SELECT_WIDTH,
  tableWidth,
  type SetWidths,
} from "@/lib/table/column-sizing"
import { useColumnWidths } from "@/components/table/use-column-widths"
import {
  ListTabs,
  rowsEnter,
  useBriefLoading,
} from "@/components/purchases/list-tabs"
import { RecordLayout } from "@/components/record/record-panel"
import { ReceiptRecordPanel } from "./receipt-view"
import { useOrders } from "./orders-provider"
import { ReceiptStatusCell } from "./statuses"

/**
 * Receipt Notes: every GRN, across orders (P2P PRD: one receipt note can
 * cover several POs). The Purchase Orders list's frame and parts. Record
 * receipt here counts against any of a vendor's open orders; from an order,
 * it counts against that one. Uploading a challan comes next.
 */
export function ReceiptsPage() {
  const params = useSearchParams()
  const router = useRouter()
  const store = useOrders()
  const links = store.links
  const mayReceive = useCan("grn.edit")
  const maySync = useCan("sync")

  const initialTab = RECEIPT_TABS.some((t) => t.value === params.get("tab"))
    ? (params.get("tab") as ReceiptTab)
    : "all"
  const [tab, setTab] = React.useState<ReceiptTab>(initialTab)
  // The receipt note open in the record panel beside the list, from ?id=.
  const [openId, setOpenId] = React.useState<string | null>(params.get("id"))
  const [expanded, setExpanded] = React.useState(false)
  const [query, setQuery] = React.useState("")
  const [filters, setFilters] = React.useState<Filters>(NO_FILTERS)
  const [sort, setSort] = React.useState<ReceiptSort>(null)
  const [page, setPage] = React.useState(0)
  const [pageSize, setPageSize] = React.useState(20)
  const [selected, setSelected] = React.useState<Set<string>>(() => new Set())
  const searchRef = React.useRef<HTMLInputElement>(null)
  const scroller = React.useRef<HTMLDivElement | null>(null)
  const savedWidths = React.useSyncExternalStore(
    (notify) => {
      window.addEventListener(WIDTHS_CHANGED, notify)
      return () => window.removeEventListener(WIDTHS_CHANGED, notify)
    },
    readWidths,
    () => null
  )
  const setWidths = React.useMemo(() => parseWidths(savedWidths), [savedWidths])
  const sizing = useColumnWidths({
    shown: RECEIPT_COLUMNS.map((c) => c.id),
    sizes: RECEIPT_SIZES,
    set: setWidths,
    onCommit: writeWidths,
  })
  const { scrollerRef: measure } = sizing
  const scrollerRef = React.useCallback(
    (element: HTMLDivElement | null) => {
      scroller.current = element
      measure(element)
    },
    [measure]
  )
  const loading = useBriefLoading(tab)

  const rows = sortReceipts(
    store.receipts
      .filter(inReceiptTab(tab, links))
      .filter((grn) => matchesReceipt(grn, links, filters, query)),
    links,
    sort
  )
  const pages = Math.max(1, Math.ceil(rows.length / pageSize))
  const current = Math.min(page, pages - 1)
  const pageRows = rows.slice(current * pageSize, (current + 1) * pageSize)
  const filtered = query.trim() !== "" || filters !== NO_FILTERS
  const recordReceipt = openId ? store.getReceipt(openId) : undefined
  const selectedReceipts = store.receipts.filter((grn) => selected.has(grn.id))
  const syncable = maySync
    ? selectedReceipts.filter(
        (grn) => grn.syncStatus !== "synced" && grn.syncStatus !== "syncing"
      )
    : []

  function changeTab(next: ReceiptTab) {
    setTab(next)
    setOpenId(null)
    setExpanded(false)
    setPage(0)
    setSelected(new Set())
    scroller.current?.scrollTo({ top: 0, left: 0 })
    window.history.replaceState(
      null,
      "",
      next === "all" ? "/receipt-notes" : `/receipt-notes?tab=${next}`
    )
  }

  function select(ids: string[], on: boolean) {
    setSelected((list) => {
      const next = new Set(list)
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)))
      return next
    })
  }

  function resetFilters() {
    setFilters(NO_FILTERS)
    setQuery("")
    setPage(0)
  }

  const open = (grn: ReceiptNote) => showRecord(grn.id)

  function showRecord(id: string | null) {
    setOpenId(id)
    if (!id) setExpanded(false)
    const base = tab === "all" ? "/receipt-notes" : `/receipt-notes?tab=${tab}`
    window.history.replaceState(
      null,
      "",
      id ? `${base}${tab === "all" ? "?" : "&"}id=${id}` : base
    )
  }

  // A link to a receipt note that isn't here: say so and drop it.
  React.useEffect(() => {
    if (!openId || recordReceipt) return
    toast("That receipt note isn't in Receipt Notes", {
      description: "Receipt Notes lists every goods receipt recorded so far.",
    })
    showRecord(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId])

  async function sync(list: ReceiptNote[]) {
    if (!list.length) return
    toast(
      `Syncing ${list.length === 1 ? list[0].grnNo : `${list.length} receipt notes`} to Tally`
    )
    const failed = await store.syncReceipts(list.map((grn) => grn.id))
    const done = list.length - failed.length
    if (failed.length)
      toast.error(
        `${failed.length} receipt note${failed.length > 1 ? "s" : ""} didn't sync`,
        {
          description: `${failed.map((grn) => grn.grnNo).join(", ")}: ${failed[0].syncError ?? ""}`,
          closeButton: true,
        }
      )
    else
      toast.success(
        `${done} receipt note${done > 1 ? "s" : ""} synced to Tally`,
        { description: "Posted as Receipt Notes against their orders." }
      )
  }

  function actionsFor(grn: ReceiptNote): RowAction[] {
    return [
      { label: "View receipt note", onSelect: () => open(grn) },
      {
        label: "Show on map",
        onSelect: () =>
          router.push(`/purchase-orders?view=map&focus=grn:${grn.id}`),
      },
      ...(maySync && grn.syncStatus !== "synced" && grn.syncStatus !== "syncing"
        ? [{ label: "Sync to Tally", onSelect: () => sync([grn]) }]
        : []),
    ]
  }

  React.useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement
      if (
        target.closest("input, textarea, select, [contenteditable]") ||
        document.querySelector(
          "[role=dialog], [role=alertdialog], [role=menu]"
        ) ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      )
        return
      if (event.key === "/") {
        event.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  const empty = filtered ? (
    <EmptyState
      title="No receipt notes match"
      description="Try a different search or fewer filters."
      action={
        <Button variant="outline" onClick={resetFilters}>
          Reset filters
        </Button>
      }
    />
  ) : (
    <EmptyState
      title={EMPTY_TITLE[tab]}
      description="When goods arrive, record a receipt here or from the purchase order."
      action={
        <Button asChild variant="outline">
          <Link href="/purchase-orders?tab=awaiting-goods">
            Orders waiting for goods
          </Link>
        </Button>
      }
    />
  )

  const shownIds = RECEIPT_COLUMNS.map((c) => c.id)

  return (
    <>
      <RecordLayout
        open={Boolean(recordReceipt)}
        panel={
          recordReceipt && (
            <ReceiptRecordPanel
              grn={recordReceipt}
              rows={rows}
              onOpen={open}
              onClose={() => showRecord(null)}
              expanded={expanded}
              onExpandedChange={setExpanded}
              mapHref={`/purchase-orders?view=map&focus=grn:${recordReceipt.id}`}
            />
          )
        }
      >
        <div className="relative flex min-h-0 flex-1 flex-col">
          <div
            ref={scrollerRef}
            className="min-h-0 flex-1 overflow-auto overscroll-none"
          >
            <div className="sticky left-0">
              <div className="flex shrink-0 flex-col gap-3 px-6 py-4">
                <div className="flex h-9 items-center justify-between">
                  <h1 className="text-heading-medium text-foreground">
                    Receipt Notes
                  </h1>
                  {mayReceive && (
                    <Button asChild>
                      <Link href="/receipt-notes/new">
                        <PlusIcon />
                        Record receipt
                      </Link>
                    </Button>
                  )}
                </div>

                <ListTabs
                  label="Receipt notes"
                  tabs={RECEIPT_TABS}
                  value={tab}
                  counts={Object.fromEntries(
                    RECEIPT_TABS.map((t) => [
                      t.value,
                      store.receipts.filter(inReceiptTab(t.value, links))
                        .length,
                    ])
                  )}
                  onChange={changeTab}
                />

                <div className="flex min-w-0 items-center gap-3">
                  <label className="flex h-8 w-[198px] shrink-0 items-center gap-2 rounded-md border border-input bg-(--aia-background-input) px-2 focus-within:border-ring focus-within:shadow-focus-field">
                    <SearchIcon className="size-4 shrink-0 text-icon" />
                    <input
                      ref={searchRef}
                      type="search"
                      placeholder="Search..."
                      aria-label="Search receipt notes by no., vendor, PO no. or challan no."
                      value={query}
                      onChange={(event) => {
                        setQuery(event.target.value)
                        setPage(0)
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Escape") {
                          setQuery("")
                          event.currentTarget.blur()
                        }
                      }}
                      className="min-w-0 flex-1 bg-transparent text-body-medium outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
                    />
                    <kbd className="flex size-5 items-center justify-center rounded-sm bg-(--aia-background-neutral)">
                      <SlashIcon className="size-3 text-icon" />
                    </kbd>
                  </label>
                  <span aria-hidden className="h-6 w-px shrink-0 bg-border" />
                  <FilterChip
                    id="vendor"
                    filters={filters}
                    onChange={(next) => {
                      setFilters(next)
                      setPage(0)
                    }}
                  />
                  {filtered && (
                    <Button
                      variant="ghost"
                      type="button"
                      className="px-2"
                      onClick={resetFilters}
                    >
                      Reset filters
                    </Button>
                  )}
                </div>
              </div>
            </div>
            <table
              className="table-fixed border-separate border-spacing-0 bg-background"
              style={{ width: tableWidth(shownIds, sizing.widths) }}
            >
              <colgroup>
                <col style={{ width: SELECT_WIDTH }} />
                {RECEIPT_COLUMNS.map((column) => (
                  <col
                    key={column.id}
                    style={{ width: sizing.widths[column.id] }}
                  />
                ))}
                <col style={{ width: ACTIONS_WIDTH }} />
              </colgroup>
              <thead className="sticky top-0 z-(--aia-layer-sticky)">
                <tr className="h-row-header bg-table-header">
                  <SelectAllCell
                    ids={pageRows.map((grn) => grn.id)}
                    selected={selected}
                    onChange={select}
                  />
                  {RECEIPT_COLUMNS.map((column, index) => (
                    <HeaderCell
                      key={column.id}
                      label={column.label}
                      resize={sizing.handle(column.id, index)}
                      align={column.align}
                      sortId={column.id}
                      sort={sort}
                      onSort={
                        column.sortable
                          ? () => {
                              setSort(nextReceiptSort(sort, column.id))
                              setPage(0)
                            }
                          : undefined
                      }
                      filter={column.filter}
                      filters={filters}
                      onFiltersChange={(next) => {
                        setFilters(next)
                        setPage(0)
                      }}
                    />
                  ))}
                  <ActionsHeader />
                </tr>
              </thead>
              {loading ? (
                <tbody>
                  <SkeletonRows
                    columns={RECEIPT_COLUMNS.length}
                    align={RECEIPT_COLUMNS.map((column) => column.align)}
                  />
                </tbody>
              ) : (
                <tbody className={rowsEnter}>
                  {pageRows.map((grn) => (
                    <ReceiptRow
                      key={grn.id}
                      grn={grn}
                      links={links}
                      selected={selected.has(grn.id)}
                      onSelect={(on) => select([grn.id], on)}
                      active={grn.id === recordReceipt?.id}
                      onOpen={() => open(grn)}
                      actions={actionsFor(grn)}
                    />
                  ))}
                  {pageRows.length === 0 && (
                    <tr>
                      <td colSpan={RECEIPT_COLUMNS.length + 2} className="h-80">
                        {empty}
                      </td>
                    </tr>
                  )}
                </tbody>
              )}
            </table>
          </div>
          {selectedReceipts.length > 0 && (
            <BulkActionBar
              label="Selected receipt notes"
              selectedCount={selectedReceipts.length}
              actions={
                syncable.length > 0
                  ? [
                      {
                        label: "Sync to Tally",
                        onClick: () => sync(syncable),
                        variant: "primary" as const,
                      },
                    ]
                  : []
              }
              onClearSelection={() => setSelected(new Set())}
            />
          )}
        </div>
        <Pager
          page={current}
          pages={pages}
          pageSize={pageSize}
          total={rows.length}
          onPage={setPage}
          onPageSize={(size) => {
            setPageSize(size)
            setPage(0)
          }}
        />
      </RecordLayout>
    </>
  )
}

const EMPTY_TITLE: Record<ReceiptTab, string> = {
  all: "No receipt notes yet",
  "awaiting-bill": "Nothing waiting for a bill",
  billed: "No billed receipt notes",
}

const date = (value?: Date) => (value ? format(value, "dd-MM-yyyy") : "—")

function ReceiptRow({
  grn,
  links,
  selected,
  active,
  onSelect,
  onOpen,
  actions,
}: {
  grn: ReceiptNote
  links: LineLink[]
  selected: boolean
  /** Open in the record panel: lit, with the brand edge. */
  active: boolean
  onSelect: (on: boolean) => void
  onOpen: () => void
  actions: RowAction[]
}) {
  const background = rowBackground({
    selected: selected || active,
    openable: true,
  })
  const orders = receiptOrders(grn, links)

  return (
    <tr
      aria-current={active || undefined}
      className={cn(
        "group/row h-row cursor-pointer text-body-medium",
        background
      )}
      onClick={onOpen}
    >
      <SelectCell
        label={`Select ${grn.grnNo}`}
        checked={selected}
        onChange={onSelect}
        // The open row's brand edge, as All bills marks it.
        className={cn(
          background,
          active && "shadow-[inset_3px_0_0_var(--color-primary)]"
        )}
      />
      <td className={cn(cell, "truncate")}>
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation()
            onOpen()
          }}
          className="rounded-sm text-(--aia-link) outline-none hover:underline focus-visible:shadow-focus-ring"
        >
          {grn.grnNo}
        </button>
      </td>
      <td className={cn(cell, "truncate")} title={vendorName(grn.vendorId)}>
        {vendorName(grn.vendorId)}
      </td>
      <td className={cn(cell, "truncate", secondary)}>{date(grn.date)}</td>
      <td
        className={cn(cell, "truncate", secondary)}
        title={orders.map((o) => o.no).join(", ")}
      >
        {orders.length ? (
          orders.map((o) => o.no).join(", ")
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </td>
      <td className={cn(cell, "truncate", secondary)}>
        {godownName(grn.godownId) || "—"}
      </td>
      <td className={cn(cell, "truncate")}>
        <ReceiptStatusCell status={receiptStatus(grn, links)} />
      </td>
      <td className={cn(cell, "truncate")}>
        <SyncCell status={grn.syncStatus} reason={grn.syncError} />
      </td>
      <ActionsCell
        label={`Actions for ${grn.grnNo}`}
        actions={actions}
        className={background}
      />
    </tr>
  )
}

const WIDTHS_KEY = "receipt-notes.columns.v1"
const WIDTHS_CHANGED = "receipt-notes:columns"

function readWidths() {
  try {
    return sessionStorage.getItem(WIDTHS_KEY)
  } catch {
    return null
  }
}

function parseWidths(saved: string | null): SetWidths {
  try {
    const value = JSON.parse(saved ?? "{}")
    return value && typeof value === "object" ? value : {}
  } catch {
    return {}
  }
}

function writeWidths(widths: SetWidths) {
  try {
    sessionStorage.setItem(WIDTHS_KEY, JSON.stringify(widths))
  } catch {}
  window.dispatchEvent(new Event(WIDTHS_CHANGED))
}
