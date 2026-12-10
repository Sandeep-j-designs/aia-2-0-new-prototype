"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { differenceInCalendarDays, format } from "date-fns"
import { toast } from "sonner"

import { cn } from "@/lib/utils"
import { TODAY } from "@/lib/purchases/bills"
import { canBill } from "@/lib/purchase-orders/bill-from-order"
import type { LineLink } from "@/lib/purchase-orders/links"
import {
  canCancel,
  canShortClose,
  isLate,
  isTracked,
  orderLines,
  preClosed,
  progressOf,
  statusOf,
  vendorName,
  type PurchaseOrder,
} from "@/lib/purchase-orders/orders"
import { canReceive } from "@/lib/purchase-orders/receipt"
import { registerOrders } from "@/lib/purchase-orders/register"
import {
  exportRows,
  highlightIds,
  MAP_HIGHLIGHTS,
  pipelineTotals,
  toCsv,
  type MapHighlight,
} from "@/lib/purchase-orders/pipeline"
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
} from "@/lib/purchase-orders/table"
import {
  DownloadIcon,
  PlusIcon,
  SearchIcon,
  SlashIcon,
} from "@/components/icons"
import { Button } from "@/components/ui/button"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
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
import {
  CancelOrderDialog,
  DeleteOrdersDialog,
  HoldDialog,
  ShortCloseDialog,
} from "./order-dialogs"
import { useCan } from "@/components/rbac/role-provider"
import { findOption } from "@/lib/options"
import { items as itemMasters } from "@/lib/purchase-voucher/masters"
import {
  ListTabs,
  rowsEnter,
  useBriefLoading,
} from "@/components/purchases/list-tabs"
import { RecordLayout } from "@/components/record/record-panel"
import { buildMap, type MapShow } from "@/lib/purchase-orders/map"
import { PurchasesMapCanvas, type MapPick } from "./purchases-map"
import { MapTotals } from "./map-totals"
import { ReceiptRecordPanel } from "./receipt-view"
import { RecordPanel as BillRecordPanel } from "@/components/purchases/record-panel"
import { useBills } from "@/components/purchases/bills-provider"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ChevronDownIcon } from "@/components/icons"
import { OrderRecordPanel } from "./order-view"
import { useOrders } from "./orders-provider"
import { ORDER_STATUS, ProgressCell, StatusCell } from "./statuses"

/** Purchase Orders list: the Purchases list's frame and parts. */
export function OrdersPage() {
  const router = useRouter()
  const params = useSearchParams()
  const store = useOrders()

  const bills = useBills()
  // Two views of the same orders: the list, one row per order, and the
  // Map, every order joined to its receipt notes and bills (?view=map).
  const [view, setView] = React.useState<View>(
    params.get("view") === "map" ? "map" : "list"
  )
  const initialTab =
    view === "list" && ORDER_TABS.some((t) => t.value === params.get("tab"))
      ? (params.get("tab") as OrderTab)
      : "all"
  const [tab, setTab] = React.useState<OrderTab>(initialTab)
  const [highlight, setHighlight] = React.useState<MapHighlight>(() =>
    view === "map" && MAP_HIGHLIGHTS.some((t) => t.value === params.get("tab"))
      ? (params.get("tab") as MapHighlight)
      : "all"
  )
  const [show, setShow] = React.useState<MapShow>("attention")
  const [opened, setOpened] = React.useState<Set<string>>(() => new Set())
  const [unfolded, setUnfolded] = React.useState<Set<string>>(() => new Set())
  // Vendors opened or folded by hand; the rest follow Needs attention.
  const [vendorOpen, setVendorOpen] = React.useState<Map<string, boolean>>(
    () => new Map()
  )
  // A receipt note or bill picked on the map reads in the panel too. Other
  // lists link here with ?view=map&focus=grn:<id> or bill:<id>.
  const [mapPick, setMapPick] = React.useState<MapPick | null>(() => {
    const [kind, id] = (params.get("focus") ?? "").split(":")
    return (kind === "grn" || kind === "bill") && id ? { kind, id } : null
  })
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
  const [deleting, setDeleting] = React.useState<PurchaseOrder[] | null>(null)
  const [cancelling, setCancelling] = React.useState<PurchaseOrder | null>(null)
  const [closing, setClosing] = React.useState<PurchaseOrder | null>(null)
  const [holding, setHolding] = React.useState<PurchaseOrder | null>(null)
  const mayEdit = useCan("po.edit")
  const mayClose = useCan("po.close")
  const mayReceive = useCan("grn.edit")
  const mayBill = useCan("purchase.edit")
  const maySync = useCan("sync")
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
      .filter(inTab(tab, store.links))
      .filter((po) => matchesOrder(po, store.links, filters, query)),
    store.links,
    sort
  )
  const pages = Math.max(1, Math.ceil(rows.length / pageSize))
  const current = Math.min(page, pages - 1)
  const pageRows = rows.slice(current * pageSize, (current + 1) * pageSize)
  const filtered = query.trim() !== "" || filters !== NO_FILTERS
  const register = registerOrders(
    sortOrders(
      store.orders.filter((po) =>
        matchesOrder(po, store.links, filters, query)
      ),
      store.links,
      sort
    ),
    store.links,
    store.receipts
  )
  // The focused document's vendor opens, unless someone folded it by hand.
  const focusVendor =
    view !== "map"
      ? undefined
      : mapPick?.kind === "grn"
        ? store.getReceipt(mapPick.id)?.vendorId
        : mapPick?.kind === "bill"
          ? bills.get(mapPick.id)?.vendorId
          : openId
            ? store.get(openId)?.vendorId
            : undefined
  const map = buildMap({
    orders: register
      .map((group) => group.po)
      .concat(
        // Drafts aren't in the register, but the map shows them waiting.
        store.orders.filter(
          (po) =>
            po.state === "draft" &&
            matchesOrder(po, store.links, filters, query)
        )
      ),
    receipts: store.receipts,
    links: store.links,
    bills: bills.bills,
    show,
    opened,
    unfolded,
    vendorOpen: new Map([
      ...(focusVendor ? [[focusVendor, true] as const] : []),
      ...vendorOpen,
    ]),
  })
  const highlighted = highlightIds(
    highlight,
    register,
    store.links,
    bills.bills
  )
  // The totals follow the search and filters, like the map under them.
  const totals = pipelineTotals({
    register,
    receipts: store.receipts,
    links: store.links,
    bills: bills.bills,
  })
  const highlightCounts = Object.fromEntries(
    MAP_HIGHLIGHTS.map((t) => [
      t.value,
      totals.find((total) => total.key === t.value)?.count ??
        register.reduce(
          (sum, group) =>
            sum +
            group.lines.filter((line) =>
              line.tabs.includes(t.value as (typeof line.tabs)[number])
            ).length,
          0
        ),
    ])
  )
  const mapOrders = map.nodes.flatMap((node) =>
    node.kind === "po" ? [node.po] : []
  )
  const openOrder = openId ? store.get(openId) : undefined
  // Drafts open in their form; every other order reads in the panel, and so
  // does a draft for a role that can't edit it.
  const recordOrder =
    openOrder?.state !== "draft" || !mayEdit ? openOrder : undefined
  const selectedOrders = store.orders.filter((po) => selected.has(po.id))
  const allDrafts =
    selectedOrders.length > 0 &&
    selectedOrders.every((po) => po.state === "draft")
  const syncable = maySync
    ? selectedOrders.filter((po) => po.state !== "draft")
    : []

  function changeTab(next: OrderTab) {
    setTab(next)
    setOpenId(null)
    setExpanded(false)
    setPage(0)
    setSelected(new Set())
    scroller.current?.scrollTo({ top: 0, left: 0 })
    // Native history: no server round trip, so the rows change at once.
    window.history.replaceState(null, "", address("list", next, null))
  }

  function exportChain() {
    const rows = exportRows(register, store.links, store.receipts, bills.bills)
    // The byte-order mark makes Excel read ₹ and dashes as UTF-8.
    const blob = new Blob(["\ufeff" + toCsv(rows)], {
      type: "text/csv;charset=utf-8",
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `purchase-chain-${format(new Date(), "yyyy-MM-dd")}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast(`Exported ${rows.length - 1} order lines`, {
      description: "One row per PO line, with its receipt notes, bills and payments.",
      closeButton: true,
    })
  }

  function changeHighlight(next: MapHighlight) {
    setHighlight(next)
    window.history.replaceState(null, "", address("map", next, openId))
  }

  function pickOnMap(pick: MapPick, review?: boolean) {
    if (pick.kind === "po") {
      setMapPick(null)
      const po = store.get(pick.id)
      if (po) open(po)
      return
    }
    // A bill still in review opens on its review screen.
    if (review) {
      router.push(`/purchase-vouchers/${pick.id}?from=review`)
      return
    }
    setOpenId(null)
    setMapPick(pick)
  }

  function toggle(set: Set<string>, id: string) {
    const next = new Set(set)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  }

  function changeView(next: View) {
    setView(next)
    setMapPick(null)
    setSelected(new Set())
    setPage(0)
    scroller.current?.scrollTo({ top: 0, left: 0 })
    // The open order stays open: it's the same order in either view.
    window.history.replaceState(
      null,
      "",
      address(next, next === "list" ? tab : highlight, openId)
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

  function open(po: PurchaseOrder) {
    // A draft opens in its form; any other order beside the list.
    if (po.state === "draft" && mayEdit)
      router.push(`/purchase-orders/${po.id}`)
    else showRecord(po.id)
  }

  function showRecord(id: string | null) {
    showRecordIn(view, id)
  }

  function showRecordIn(where: View, id: string | null) {
    setOpenId(id)
    if (id) setMapPick(null)
    if (!id) setExpanded(false)
    window.history.replaceState(
      null,
      "",
      address(where, where === "list" ? tab : highlight, id)
    )
  }

  // A link to an order that isn't here: say so and drop it from the address.
  React.useEffect(() => {
    if (!openId || recordOrder) return
    if (!openOrder)
      toast("That order isn't in Purchase Orders any more", {
        description: "It may have been a draft that was deleted.",
      })
    showRecord(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId])

  async function sync(list: PurchaseOrder[]) {
    const sending = list.filter((po) => po.state !== "draft")
    if (!sending.length) return
    toast(
      `Syncing ${sending.length === 1 ? sending[0].poNo : `${sending.length} orders`} to Tally`
    )
    const failed = await store.sync(sending.map((po) => po.id))
    const done = sending.length - failed.length
    if (failed.length)
      toast.error(
        `${failed.length} order${failed.length > 1 ? "s" : ""} didn't sync`,
        {
          description: `${failed.map((po) => po.poNo).join(", ")}: ${failed[0].syncError ?? ""}`,
          closeButton: true,
        }
      )
    else
      toast.success(`${done} order${done > 1 ? "s" : ""} synced to Tally`, {
        description: "Posted as Purchase Orders. They don't touch your books.",
      })
  }

  function actionsFor(po: PurchaseOrder): RowAction[] {
    const status = statusOf(po, store.links)
    const duplicate = {
      label: "Duplicate",
      onSelect: () => router.push(`/purchase-orders/new?from=${po.id}`),
    }
    const syncAction =
      maySync &&
      po.state !== "draft" &&
      po.syncStatus !== "synced" &&
      po.syncStatus !== "syncing"
        ? [{ label: "Sync to Tally", onSelect: () => sync([po]) }]
        : []
    if (status === "draft")
      return mayEdit
        ? [
            { label: "Edit draft", onSelect: () => open(po) },
            duplicate,
            {
              label: "Delete",
              destructive: true,
              onSelect: () => setDeleting([po]),
            },
          ]
        : [{ label: "View draft", onSelect: () => open(po) }]
    return [
      { label: "View order", onSelect: () => open(po) },
      {
        label: "Show on map",
        onSelect: () => {
          changeView("map")
          showRecordIn("map", po.id)
        },
      },
      ...(mayReceive && canReceive(po, store.links)
        ? [
            {
              label: "Record receipt",
              onSelect: () => router.push(`/purchase-orders/${po.id}/receive`),
            },
          ]
        : []),
      ...(mayBill && canBill(po, store.links)
        ? [
            {
              label: "Create bill",
              onSelect: () => router.push(`/purchase-vouchers/new?po=${po.id}`),
            },
          ]
        : []),
      ...(mayEdit && po.state === "open"
        ? [
            {
              label: "Edit",
              onSelect: () => {
                showRecord(po.id)
                setEditRequest((n) => n + 1)
              },
            },
          ]
        : []),
      ...(mayEdit ? [duplicate] : []),
      ...syncAction,
      ...(mayClose && po.state === "open"
        ? [{ label: "Put on hold", onSelect: () => setHolding(po) }]
        : []),
      ...(mayClose && po.state === "on-hold"
        ? [
            {
              label: "Take off hold",
              onSelect: () => {
                store.resume(po.id)
                toast(`${po.poNo} is open again`, { closeButton: true })
              },
            },
          ]
        : []),
      ...(mayClose && canShortClose(po, store.links)
        ? [{ label: "Close short", onSelect: () => setClosing(po) }]
        : []),
      ...(mayClose && canCancel(po, store.links)
        ? [
            {
              label: "Cancel order",
              destructive: true,
              onSelect: () => setCancelling(po),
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
      } else if (mayEdit && (event.key === "n" || event.key === "N"))
        router.push("/purchase-orders/new")
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [router, mayEdit])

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
          ? "Orders you save as a draft wait here until you raise them."
          : "Raise a purchase order to agree price and quantity with a vendor before the goods come in."
      }
      action={
        mayEdit && (tab === "all" || tab === "draft") ? (
          <Button asChild>
            <Link href="/purchase-orders/new">
              <PlusIcon />
              Create purchase order
            </Link>
          </Button>
        ) : undefined
      }
    />
  )

  const shownIds = ORDER_COLUMNS.map((c) => c.id)
  const pickedReceipt =
    view === "map" && mapPick?.kind === "grn"
      ? store.getReceipt(mapPick.id)
      : undefined
  const pickedBill =
    view === "map" && mapPick?.kind === "bill"
      ? bills.get(mapPick.id)
      : undefined

  return (
    <>
      <RecordLayout
        open={Boolean(recordOrder || pickedReceipt || pickedBill)}
        panel={
          pickedReceipt ? (
            <ReceiptRecordPanel
              grn={pickedReceipt}
              rows={[pickedReceipt]}
              onOpen={(grn) => setMapPick({ kind: "grn", id: grn.id })}
              onClose={() => setMapPick(null)}
              expanded={expanded}
              onExpandedChange={setExpanded}
            />
          ) : pickedBill ? (
            <BillRecordPanel
              bill={pickedBill}
              rows={[pickedBill]}
              onOpen={(bill) => setMapPick({ kind: "bill", id: bill.id })}
              onClose={() => setMapPick(null)}
              onDelete={(bill) => {
                bills.remove([bill.id])
                // Its quantities go back to the orders it billed.
                store.unlinkBill(bill.id)
                toast(`Deleted ${bill.voucherNo}`, { closeButton: true })
                setMapPick(null)
              }}
              expanded={expanded}
              onExpandedChange={setExpanded}
            />
          ) : (
            recordOrder && (
              <OrderRecordPanel
                po={recordOrder}
                rows={view === "list" ? rows : mapOrders}
                onOpen={(po) => open(po)}
                onClose={() => showRecord(null)}
                expanded={expanded}
                onExpandedChange={setExpanded}
                editRequest={editRequest}
              />
            )
          )
        }
      >
        <div className="relative flex min-h-0 flex-1 flex-col">
          {/* The page scrolls as one: title, tabs and toolbar scroll away and
            the table header sticks at the top (tables standard). */}
          <div
            ref={scrollerRef}
            className={cn(
              "min-h-0 flex-1",
              view === "map"
                ? "flex flex-col overflow-hidden"
                : "overflow-auto overscroll-none"
            )}
          >
            {/* Pinned sideways, so a wide table slides under it alone. */}
            <div className="sticky left-0">
              <div className="flex shrink-0 flex-col gap-3 px-6 py-4">
                <div className="flex items-center justify-between gap-4">
                  <h1 className="min-w-0 truncate text-heading-medium text-foreground">
                    Purchase Orders
                  </h1>
                  <span className="flex shrink-0 items-center gap-3">
                    <ToggleGroup
                      type="single"
                      variant="outline"
                      size="sm"
                      spacing={0}
                      value={view}
                      onValueChange={(next) => next && changeView(next as View)}
                      aria-label="View"
                      className="shrink-0"
                    >
                      <ToggleGroupItem value="list">List</ToggleGroupItem>
                      <ToggleGroupItem value="map">Map</ToggleGroupItem>
                    </ToggleGroup>
                    {mayEdit && (
                      <Button asChild>
                        <Link href="/purchase-orders/new">
                          <PlusIcon />
                          Create purchase order
                        </Link>
                      </Button>
                    )}
                  </span>
                </div>

                {view === "map" && (
                  <MapTotals
                    totals={totals}
                    value={highlight}
                    onChange={changeHighlight}
                  />
                )}

                {view === "list" ? (
                  <ListTabs
                    label="Purchase orders"
                    tabs={ORDER_TABS}
                    value={tab}
                    counts={Object.fromEntries(
                      ORDER_TABS.map((t) => [
                        t.value,
                        store.orders.filter(inTab(t.value, store.links)).length,
                      ])
                    )}
                    onChange={changeTab}
                  />
                ) : null}

                <div
                  className={cn(
                    "flex min-w-0 items-center gap-3",
                    view === "map" && "flex-wrap gap-y-2"
                  )}
                >
                  <label className="flex h-8 w-[198px] shrink-0 items-center gap-2 rounded-md border border-input bg-(--aia-background-input) px-2 focus-within:border-ring focus-within:shadow-focus-field">
                    <SearchIcon className="size-4 shrink-0 text-icon" />
                    <input
                      ref={searchRef}
                      type="search"
                      placeholder="Search..."
                      aria-label="Search orders by PO no., vendor or quote ref"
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
                  {(view === "map"
                    ? (["vendor", "item", "poDate"] as const)
                    : (["vendor", "amount"] as const)
                  ).map((id) => (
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
                  {view === "map" && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="outline"
                          className="shrink-0 justify-between gap-1.5"
                        >
                          <span className="truncate">
                            {highlight === "all"
                              ? "Highlight"
                              : MAP_HIGHLIGHTS.find((t) => t.value === highlight)
                                  ?.label}
                          </span>
                          <ChevronDownIcon />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="w-64">
                        <DropdownMenuRadioGroup
                          value={highlight}
                          onValueChange={(next) =>
                            changeHighlight(next as MapHighlight)
                          }
                        >
                          {MAP_HIGHLIGHTS.map((t) => (
                            <DropdownMenuRadioItem
                              key={t.value}
                              value={t.value}
                            >
                              <span className="flex-1">{t.label}</span>
                              {t.value !== "all" && (
                                <span className="text-label tabular-nums">
                                  {highlightCounts[t.value]}
                                </span>
                              )}
                            </DropdownMenuRadioItem>
                          ))}
                        </DropdownMenuRadioGroup>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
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
                  {view === "map" && (
                    <Button
                      variant="outline"
                      type="button"
                      className="ml-auto shrink-0"
                      onClick={exportChain}
                    >
                      <DownloadIcon />
                      Export
                    </Button>
                  )}
                  {view === "map" && (
                    <ToggleGroup
                      type="single"
                      variant="outline"
                      size="sm"
                      spacing={0}
                      value={show}
                      onValueChange={(next) => {
                        if (!next) return
                        setShow(next as MapShow)
                        setUnfolded(new Set())
                        setVendorOpen(new Map())
                      }}
                      aria-label="Show"
                      className="shrink-0"
                    >
                      <ToggleGroupItem value="attention">
                        Needs attention
                      </ToggleGroupItem>
                      <ToggleGroupItem value="all">Everything</ToggleGroupItem>
                    </ToggleGroup>
                  )}
                </div>
              </div>
            </div>
            {view === "map" ? (
              <PurchasesMapCanvas
                map={map}
                links={store.links}
                focus={
                  mapPick ??
                  (recordOrder ? { kind: "po", id: recordOrder.id } : null)
                }
                highlight={highlighted}
                onPick={pickOnMap}
                onClear={() => {
                  setMapPick(null)
                  showRecord(null)
                }}
                onToggleLines={(id) => setOpened((set) => toggle(set, id))}
                onUnfold={(id) => setUnfolded((set) => toggle(set, id))}
                onToggleVendor={(id, open) =>
                  setVendorOpen((list) => new Map(list).set(id, open))
                }
              />
            ) : (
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
                      ids={pageRows.map((po) => po.id)}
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
                    {pageRows.map((po) => (
                      <OrderRow
                        key={po.id}
                        po={po}
                        selected={selected.has(po.id)}
                        onSelect={(on) => select([po.id], on)}
                        links={store.links}
                        active={po.id === recordOrder?.id}
                        onOpen={() => open(po)}
                        actions={actionsFor(po)}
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
            )}
          </div>
          {view === "list" && selectedOrders.length > 0 && (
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
                allDrafts && mayEdit
                  ? () => setDeleting(selectedOrders)
                  : undefined
              }
              onClearSelection={() => setSelected(new Set())}
            />
          )}
        </div>
        {view === "list" && (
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
        )}
      </RecordLayout>

      <DeleteOrdersDialog
        names={deleting?.map((po) => po.poNo) ?? null}
        onOpenChange={(on) => !on && setDeleting(null)}
        onConfirm={() => {
          if (!deleting) return
          store.remove(deleting.map((po) => po.id))
          select(
            deleting.map((po) => po.id),
            false
          )
          toast(
            deleting.length === 1
              ? `Deleted ${deleting[0].poNo}`
              : `Deleted ${deleting.length} drafts`,
            { closeButton: true }
          )
          setDeleting(null)
        }}
      />
      <ShortCloseDialog
        po={closing}
        remaining={
          closing
            ? orderLines(closing.order).flatMap((line, index) => {
                const n = preClosed(closing, store.links)[index]
                if (!n) return []
                const master = findOption(itemMasters, line.itemId)
                return [
                  `${n.toLocaleString("en-IN")} ${master?.unit ?? ""} ${master?.label.toLowerCase() ?? ""}`,
                ]
              })
            : []
        }
        onOpenChange={(on) => !on && setClosing(null)}
        onConfirm={(reason) => {
          if (!closing) return
          store.shortClose(closing.id, reason)
          toast(`${closing.poNo} closed short`, { closeButton: true })
          setClosing(null)
        }}
      />
      <HoldDialog
        po={holding}
        onOpenChange={(on) => !on && setHolding(null)}
        onConfirm={(reason) => {
          if (!holding) return
          store.hold(holding.id, reason)
          toast(`${holding.poNo} is on hold`, { closeButton: true })
          setHolding(null)
        }}
      />
      <CancelOrderDialog
        po={cancelling}
        onOpenChange={(on) => !on && setCancelling(null)}
        onConfirm={(reason) => {
          if (!cancelling) return
          store.cancel(cancelling.id, reason)
          toast(`${cancelling.poNo} cancelled`, {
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

type View = "list" | "map"

/** The page's address for a view, its tab and the open order. */
function address(view: View, tab: string, id: string | null) {
  const query = new URLSearchParams()
  if (view === "map") query.set("view", "map")
  if (tab !== "all") query.set("tab", tab)
  if (id) query.set("id", id)
  const text = query.toString()
  return text ? `/purchase-orders?${text}` : "/purchase-orders"
}

const EMPTY_TITLE: Record<OrderTab, string> = {
  all: "No purchase orders yet",
  draft: "No drafts",
  "awaiting-goods": "Nothing waiting to arrive",
  "awaiting-bill": "Nothing waiting for a bill",
  done: "No finished orders yet",
  closed: "No closed orders",
}

const date = (value?: Date) => (value ? format(value, "dd-MM-yyyy") : "—")

function OrderRow({
  po,
  links,
  selected,
  active,
  onSelect,
  onOpen,
  actions,
}: {
  po: PurchaseOrder
  links: LineLink[]
  selected: boolean
  /** Open in the record panel: lit, with the brand edge. */
  active: boolean
  onSelect: (on: boolean) => void
  onOpen: () => void
  actions: RowAction[]
}) {
  const status = statusOf(po, links)
  const tracked = isTracked(status)
  const received = progressOf(po, links, "received")
  const billed = progressOf(po, links, "billed")
  const late = isLate(po, links)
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
        label={`Select ${po.poNo}`}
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
          {po.poNo}
        </button>
      </td>
      <td className={cn(cell, "truncate")} title={vendorName(po.vendorId)}>
        {vendorName(po.vendorId) || (
          <span className="text-muted-foreground">—</span>
        )}
      </td>
      <td className={cn(cell, "truncate")}>
        {late ? (
          <span
            className="text-(--aia-text-danger)"
            title={`${differenceInCalendarDays(TODAY, po.expectedDate!)} days late`}
          >
            {date(po.expectedDate)}
          </span>
        ) : (
          <span className={secondary}>{date(po.expectedDate)}</span>
        )}
      </td>
      <td className={cn(cell, "truncate text-right tabular-nums")}>
        {po.amount ? (
          <Amount value={po.amount} />
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </td>
      <td className={cn(cell, "truncate")} title={ORDER_STATUS[status].label}>
        <StatusCell status={status} />
      </td>
      <td className={cn(cell, "truncate")}>
        <ProgressCell kind="received" {...received} muted={!tracked} />
      </td>
      <td className={cn(cell, "truncate")}>
        <ProgressCell kind="billed" {...billed} muted={!tracked} />
      </td>
      <td className={cn(cell, "truncate")}>
        {po.state === "draft" ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <SyncCell status={po.syncStatus} reason={po.syncError} />
        )}
      </td>
      <ActionsCell
        label={`Actions for ${po.poNo}`}
        actions={actions}
        className={background}
      />
    </tr>
  )
}

// The arrangement lasts for the browser session, as Purchases' does. Read
// through useSyncExternalStore so the server render (no storage) matches.
const WIDTHS_KEY = "purchase-orders.columns.v1"
const WIDTHS_CHANGED = "purchase-orders:columns"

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
