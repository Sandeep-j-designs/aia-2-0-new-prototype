"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { differenceInCalendarDays, format } from "date-fns"
import { toast } from "sonner"

import { cn } from "@/lib/utils"
import { TODAY } from "@/lib/purchases/bills"
import {
  canCancel,
  isLate,
  progressOf,
  statusOf,
  customerName,
  type SalesOrder,
} from "@/lib/sales-orders/orders"
import {
  inTab,
  matchesOrder,
  nextOrderSort,
  NO_FILTERS,
  ORDER_COLUMNS,
  ORDER_SIZES,
  ORDER_TABS,
  sortOrders,
  type Filters,
  type OrderSort,
  type OrderTab,
} from "@/lib/sales-orders/table"
import { PlusIcon, SearchIcon, SlashIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { BulkActionBar } from "@/components/purchases/bulk-action-bar"
import { EmptyState, Pager } from "@/components/purchases/list-parts"
import { FilterChip } from "@/components/purchases/page-header"
import { SyncCell } from "@/components/purchases/statuses"
import {
  ActionsCell,
  ActionsHeader,
  Amount,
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
import { CancelOrderDialog, DeleteOrdersDialog } from "./order-dialogs"
import {
  ListTabs,
  rowsEnter,
  useBriefLoading,
} from "@/components/purchases/list-tabs"
import { RecordLayout } from "@/components/record/record-panel"
import { OrderRecordPanel } from "./order-view"
import { useSalesOrders } from "./orders-provider"
import { ProgressCell, StatusCell } from "./statuses"

/** Sales Orders list: the Purchases list's frame and parts. */
export function OrdersPage() {
  const router = useRouter()
  const params = useSearchParams()
  const store = useSalesOrders()

  const initialTab = ORDER_TABS.some((t) => t.value === params.get("tab"))
    ? (params.get("tab") as OrderTab)
    : "all"
  const [tab, setTab] = React.useState<OrderTab>(initialTab)
  // The order open in the record panel beside the list, from ?id=.
  const [openId, setOpenId] = React.useState<string | null>(params.get("id"))
  const [expanded, setExpanded] = React.useState(false)
  // Bumped by a row's Edit (or ?edit=1): the panel opens editing.
  const [editRequest, setEditRequest] = React.useState(() =>
    params.get("edit") === "1" ? 1 : 0
  )
  const [query, setQuery] = React.useState("")
  const [filters, setFilters] = React.useState<Filters>(NO_FILTERS)
  const [sort, setSort] = React.useState<OrderSort>(null)
  const [page, setPage] = React.useState(0)
  const [pageSize, setPageSize] = React.useState(20)
  const [selected, setSelected] = React.useState<Set<string>>(() => new Set())
  const [deleting, setDeleting] = React.useState<SalesOrder[] | null>(null)
  const [cancelling, setCancelling] = React.useState<SalesOrder | null>(null)
  const searchRef = React.useRef<HTMLInputElement>(null)
  const scroller = React.useRef<HTMLDivElement | null>(null)
  // Column widths: the shared table standard, kept for the browser session.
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
    shown: ORDER_COLUMNS.map((c) => c.id),
    sizes: ORDER_SIZES,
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
  // Skeleton rows for a moment after a tab switch (Mercury's pattern).
  const loading = useBriefLoading(tab)

  const rows = sortOrders(
    store.orders
      .filter(inTab(tab))
      .filter((so) => matchesOrder(so, filters, query)),
    sort
  )
  const pages = Math.max(1, Math.ceil(rows.length / pageSize))
  const current = Math.min(page, pages - 1)
  const pageRows = rows.slice(current * pageSize, (current + 1) * pageSize)
  const filtered = query.trim() !== "" || filters !== NO_FILTERS
  const openOrder = openId ? store.get(openId) : undefined
  // Drafts open in their form; every other order reads in the panel.
  const recordOrder = openOrder?.state !== "draft" ? openOrder : undefined
  const selectedOrders = store.orders.filter((so) => selected.has(so.id))
  const allDrafts =
    selectedOrders.length > 0 &&
    selectedOrders.every((so) => so.state === "draft")
  const syncable = selectedOrders.filter((so) => so.state !== "draft")

  function changeTab(next: OrderTab) {
    setTab(next)
    setOpenId(null)
    setExpanded(false)
    setPage(0)
    setSelected(new Set())
    scroller.current?.scrollTo({ top: 0, left: 0 })
    // Native history: no server round trip, so the rows change at once.
    window.history.replaceState(
      null,
      "",
      next === "all" ? "/sales-orders" : `/sales-orders?tab=${next}`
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

  function open(so: SalesOrder) {
    // A draft opens in its form; any other order beside the list.
    if (so.state === "draft") router.push(`/sales-orders/${so.id}`)
    else showRecord(so.id)
  }

  function showRecord(id: string | null) {
    setOpenId(id)
    if (!id) setExpanded(false)
    const base = tab === "all" ? "/sales-orders" : `/sales-orders?tab=${tab}`
    window.history.replaceState(
      null,
      "",
      id ? `${base}${tab === "all" ? "?" : "&"}id=${id}` : base
    )
  }

  // A link to an order that isn't here: say so and drop it from the address.
  React.useEffect(() => {
    if (!openId || recordOrder) return
    if (!openOrder)
      toast("That order isn't in Sales Orders any more", {
        description: "It may have been a draft that was deleted.",
      })
    showRecord(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId])

  async function sync(list: SalesOrder[]) {
    const sending = list.filter((so) => so.state !== "draft")
    if (!sending.length) return
    toast(
      `Syncing ${sending.length === 1 ? sending[0].soNo : `${sending.length} orders`} to Tally`
    )
    const failed = await store.sync(sending.map((so) => so.id))
    const done = sending.length - failed.length
    if (failed.length)
      toast.error(
        `${failed.length} order${failed.length > 1 ? "s" : ""} didn't sync`,
        {
          description: `${failed.map((so) => so.soNo).join(", ")}: ${failed[0].syncError ?? ""}`,
          closeButton: true,
        }
      )
    else
      toast.success(`${done} order${done > 1 ? "s" : ""} synced to Tally`, {
        description: "Posted as Sales Orders. They don't touch your books.",
      })
  }

  function actionsFor(so: SalesOrder): RowAction[] {
    const status = statusOf(so)
    const duplicate = {
      label: "Duplicate",
      onSelect: () => router.push(`/sales-orders/new?from=${so.id}`),
    }
    const syncAction =
      so.state !== "draft" &&
      so.syncStatus !== "synced" &&
      so.syncStatus !== "syncing"
        ? [{ label: "Sync to Tally", onSelect: () => sync([so]) }]
        : []
    if (status === "draft")
      return [
        { label: "Edit draft", onSelect: () => open(so) },
        duplicate,
        {
          label: "Delete",
          destructive: true,
          onSelect: () => setDeleting([so]),
        },
      ]
    return [
      { label: "View order", onSelect: () => open(so) },
      ...(status === "open"
        ? [
            {
              label: "Edit",
              onSelect: () => {
                showRecord(so.id)
                setEditRequest((n) => n + 1)
              },
            },
          ]
        : []),
      duplicate,
      ...syncAction,
      ...(canCancel(so)
        ? [
            {
              label: "Cancel order",
              destructive: true,
              onSelect: () => setCancelling(so),
            },
          ]
        : []),
    ]
  }

  // "/" searches and "N" starts an order; never while typing or in a dialog.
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
      } else if (event.key === "n" || event.key === "N")
        router.push("/sales-orders/new")
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [router])

  const empty = filtered ? (
    <EmptyState
      title="No orders match"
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
      description={
        tab === "draft"
          ? "Orders you save as a draft wait here until you confirm them."
          : "Record a sales order when a customer confirms price and quantity, before the goods go out."
      }
      action={
        tab === "all" || tab === "draft" ? (
          <Button asChild>
            <Link href="/sales-orders/new">
              <PlusIcon />
              Create sales order
            </Link>
          </Button>
        ) : undefined
      }
    />
  )

  const shownIds = ORDER_COLUMNS.map((c) => c.id)

  return (
    <>
      <RecordLayout
        open={Boolean(recordOrder)}
        panel={
          recordOrder && (
            <OrderRecordPanel
              so={recordOrder}
              rows={rows}
              onOpen={(so) => open(so)}
              onClose={() => showRecord(null)}
              expanded={expanded}
              onExpandedChange={setExpanded}
              editRequest={editRequest}
            />
          )
        }
      >
        <div className="relative flex min-h-0 flex-1 flex-col">
          {/* The page scrolls as one: title, tabs and toolbar scroll away and
            the table header sticks at the top (tables standard). */}
          <div
            ref={scrollerRef}
            className="min-h-0 flex-1 overflow-auto overscroll-none"
          >
            {/* Pinned sideways, so a wide table slides under it alone. */}
            <div className="sticky left-0">
              <div className="flex shrink-0 flex-col gap-3 px-6 py-4">
                <div className="flex items-center justify-between">
                  <h1 className="text-heading-medium text-foreground">
                    Sales Orders
                  </h1>
                  <Button asChild>
                    <Link href="/sales-orders/new">
                      <PlusIcon />
                      Create sales order
                    </Link>
                  </Button>
                </div>

                <ListTabs
                  label="Purchase orders"
                  tabs={ORDER_TABS}
                  value={tab}
                  counts={Object.fromEntries(
                    ORDER_TABS.map((t) => [
                      t.value,
                      store.orders.filter(inTab(t.value)).length,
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
                      aria-label="Search orders by SO no., customer or customer PO no."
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
                  {(["customer", "amount"] as const).map((id) => (
                    <FilterChip
                      key={id}
                      id={id}
                      filters={filters}
                      onChange={(next) => {
                        setFilters(next)
                        setPage(0)
                      }}
                    />
                  ))}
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
                {ORDER_COLUMNS.map((column) => (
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
                    ids={pageRows.map((so) => so.id)}
                    selected={selected}
                    onChange={select}
                  />
                  {ORDER_COLUMNS.map((column, index) => (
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
                              setSort(nextOrderSort(sort, column.id))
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
                    columns={ORDER_COLUMNS.length}
                    align={ORDER_COLUMNS.map((column) => column.align)}
                  />
                </tbody>
              ) : (
                <tbody className={rowsEnter}>
                  {pageRows.map((so) => (
                    <OrderRow
                      key={so.id}
                      so={so}
                      selected={selected.has(so.id)}
                      onSelect={(on) => select([so.id], on)}
                      active={so.id === recordOrder?.id}
                      onOpen={() => open(so)}
                      actions={actionsFor(so)}
                    />
                  ))}
                  {pageRows.length === 0 && (
                    <tr>
                      <td colSpan={ORDER_COLUMNS.length + 2} className="h-80">
                        {empty}
                      </td>
                    </tr>
                  )}
                </tbody>
              )}
            </table>
          </div>
          {selectedOrders.length > 0 && (
            <BulkActionBar
              label="Selected orders"
              selectedCount={selectedOrders.length}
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
              deleteLabel={`Delete ${selectedOrders.length} selected`}
              // Only drafts can go; a sent order is cancelled instead.
              onDelete={
                allDrafts ? () => setDeleting(selectedOrders) : undefined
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

      <DeleteOrdersDialog
        names={deleting?.map((so) => so.soNo) ?? null}
        onOpenChange={(on) => !on && setDeleting(null)}
        onConfirm={() => {
          if (!deleting) return
          store.remove(deleting.map((so) => so.id))
          select(
            deleting.map((so) => so.id),
            false
          )
          toast(
            deleting.length === 1
              ? `Deleted ${deleting[0].soNo}`
              : `Deleted ${deleting.length} drafts`,
            { closeButton: true }
          )
          setDeleting(null)
        }}
      />
      <CancelOrderDialog
        so={cancelling}
        onOpenChange={(on) => !on && setCancelling(null)}
        onConfirm={(reason) => {
          if (!cancelling) return
          store.cancel(cancelling.id, reason)
          toast(`${cancelling.soNo} cancelled`, {
            description:
              cancelling.syncStatus === "synced"
                ? "Sync it to Tally again to cancel it there too."
                : undefined,
            closeButton: true,
          })
          setCancelling(null)
        }}
      />
    </>
  )
}

const EMPTY_TITLE: Record<OrderTab, string> = {
  all: "No sales orders yet",
  draft: "No drafts",
  open: "No open orders",
  closed: "No closed orders",
  cancelled: "No cancelled orders",
}

const date = (value?: Date) => (value ? format(value, "dd-MM-yyyy") : "—")

function OrderRow({
  so,
  selected,
  active,
  onSelect,
  onOpen,
  actions,
}: {
  so: SalesOrder
  selected: boolean
  /** Open in the record panel: lit, with the brand edge. */
  active: boolean
  onSelect: (on: boolean) => void
  onOpen: () => void
  actions: RowAction[]
}) {
  const status = statusOf(so)
  const tracked = status === "open" || status === "closed"
  const dispatched = progressOf(so, "dispatched")
  const invoiced = progressOf(so, "invoiced")
  const late = isLate(so)
  const background = rowBackground({
    selected: selected || active,
    openable: true,
  })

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
        label={`Select ${so.soNo}`}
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
          {so.soNo}
        </button>
      </td>
      <td className={cn(cell, "truncate")} title={customerName(so.customerId)}>
        {customerName(so.customerId) || (
          <span className="text-muted-foreground">—</span>
        )}
      </td>
      <td className={cn(cell, "truncate")}>
        {late ? (
          <span
            className="text-(--aia-text-danger)"
            title={`${differenceInCalendarDays(TODAY, so.expectedDate!)} days late`}
          >
            {date(so.expectedDate)}
          </span>
        ) : (
          <span className={secondary}>{date(so.expectedDate)}</span>
        )}
      </td>
      <td className={cn(cell, "truncate text-right tabular-nums")}>
        {so.amount ? (
          <Amount value={so.amount} />
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </td>
      <td className={cn(cell, "truncate")}>
        <StatusCell status={status} />
      </td>
      <td className={cn(cell, "truncate")}>
        <ProgressCell kind="dispatched" {...dispatched} muted={!tracked} />
      </td>
      <td className={cn(cell, "truncate")}>
        <ProgressCell kind="invoiced" {...invoiced} muted={!tracked} />
      </td>
      <td className={cn(cell, "truncate")}>
        {so.state === "draft" ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <SyncCell status={so.syncStatus} reason={so.syncError} />
        )}
      </td>
      <ActionsCell
        label={`Actions for ${so.soNo}`}
        actions={actions}
        className={background}
      />
    </tr>
  )
}

// The arrangement lasts for the browser session, as Purchases' does. Read
// through useSyncExternalStore so the server render (no storage) matches.
const WIDTHS_KEY = "sales-orders.columns.v1"
const WIDTHS_CHANGED = "sales-orders:columns"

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
