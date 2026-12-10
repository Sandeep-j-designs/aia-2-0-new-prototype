"use client"

import * as React from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { toast } from "sonner"


import {
  branches,
  purchaseLedgers,
  vendors,
  voucherTypes,
} from "@/lib/purchase-voucher/masters"
import type { PurchaseVoucher } from "@/lib/purchase-voucher/schema"
import {
  inAllBills,
  inNeedsReview,
  inUploads,
  type BillFile,
  type PurchaseBill,
} from "@/lib/purchases/bills"
import {
  matches,
  nextSort,
  NO_FILTERS,
  reviewState,
  sortBills,
  type Filters,
  type Sort,
  type Tab,
} from "@/lib/purchases/table"
import { UploadIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { useOrders } from "@/components/purchase-orders/orders-provider"
import { useBills } from "./bills-provider"
import { BillsTable } from "./bills-table"
import { ColumnsMenu } from "./columns-menu"
import { DeleteDialog, ShortcutsSheet } from "./list-dialogs"
import { BulkActionBar } from "./bulk-action-bar"
import { EmptyState, Pager } from "./list-parts"
import { useBriefLoading } from "./list-tabs"
import { PageHeader, TABS } from "./page-header"
import { useSyncDialog } from "./sync-dialog"
import type { RowAction } from "./table-parts"
import { DOCKED_WIDTH } from "@/components/record/record-panel"
import { RecordPanel } from "./record-panel"
import { UploadDialog } from "./upload-dialog"
import { UPLOAD_COLUMN_IDS, UPLOAD_SIZES, UploadsTable } from "./uploads-table"
import { useColumnLayout } from "./use-column-layout"
import { useGridKeyboard } from "./use-grid-keyboard"
import { useColumnWidths } from "@/components/table/use-column-widths"
import type { SetWidths } from "@/lib/table/column-sizing"
import { downloadBillFile } from "@/lib/purchases/download"

// Bill uploads' dragged widths last the browser session, like the bills
// tables' arrangement (use-column-layout).
const UPLOAD_WIDTHS_KEY = "purchases.uploads.widths.v1"
const UPLOAD_WIDTHS_CHANGED = "purchases:upload-widths"
function readUploadWidths() {
  try {
    return sessionStorage.getItem(UPLOAD_WIDTHS_KEY)
  } catch {
    return null
  }
}

/**
 * What the bar can set on every selected bill in Needs review. Short labels,
 * so the bar fits beside a toast on a laptop; the search box gives the full
 * name.
 */
type BulkField = "vendor" | "branch" | "voucherType" | "ledger"
const BULK_FIELDS: {
  key: BulkField
  label: string
  searchLabel?: string
  options: { value: string; label: string }[]
}[] = [
  {
    key: "vendor",
    label: "Vendor",
    options: vendors.map(({ value, label }) => ({ value, label })),
  },
  {
    key: "branch",
    label: "GST",
    searchLabel: "GST registration",
    // The state and GSTIN, not the company name every row repeats.
    options: branches.map((b) => ({
      value: b.value,
      label: `${b.label.split(" — ").pop()} · ${b.description}`,
    })),
  },
  {
    key: "voucherType",
    label: "Voucher",
    searchLabel: "voucher type",
    options: voucherTypes,
  },
  {
    key: "ledger",
    label: "Ledger",
    searchLabel: "purchase ledger",
    options: purchaseLedgers,
  },
]
type Staged = Partial<Record<BulkField, string>>

const IN_TAB: Record<Tab, (bill: PurchaseBill) => boolean> = {
  all: inAllBills,
  review: inNeedsReview,
  uploads: inUploads,
}

/** Purchases list: Foundations - Screens 21:924, with the AP prototype's flows. */
export function PurchasesPage() {
  const router = useRouter()
  const params = useSearchParams()
  const store = useBills()
  const orders = useOrders()
  const { openSync } = useSyncDialog()

  const initialTab = TABS.some((t) => t.value === params.get("tab"))
    ? (params.get("tab") as Tab)
    : "all"
  const [tab, setTab] = React.useState<Tab>(initialTab)
  // The approved bill open in the record panel beside All bills, from ?id=.
  const [openId, setOpenId] = React.useState<string | null>(
    initialTab === "all" ? params.get("id") : null
  )
  const [expanded, setExpanded] = React.useState(false)
  const [query, setQuery] = React.useState("")
  const [filters, setFilters] = React.useState<Filters>(NO_FILTERS)
  const [sort, setSort] = React.useState<Sort>(null)
  const [page, setPage] = React.useState(0)
  const [pageSize, setPageSize] = React.useState(20)
  const [selected, setSelected] = React.useState<Set<string>>(() => new Set())
  // Which upload dialog is open: files as they are, or one PDF to split.
  const [uploading, setUploading] = React.useState<"upload" | "split" | null>(
    null
  )
  const [shortcuts, setShortcuts] = React.useState(false)
  const [deleting, setDeleting] = React.useState<PurchaseBill[] | null>(null)
  // Values picked on the bar, not yet written: Save writes them, Save &
  // approve writes them and approves.
  const [staged, setStaged] = React.useState<Staged>({})
  const searchRef = React.useRef<HTMLInputElement>(null)

  const sizing = useColumnLayout(tab)
  const savedUploadWidths = React.useSyncExternalStore(
    (notify) => {
      window.addEventListener(UPLOAD_WIDTHS_CHANGED, notify)
      return () => window.removeEventListener(UPLOAD_WIDTHS_CHANGED, notify)
    },
    readUploadWidths,
    () => null
  )
  const uploadWidths = React.useMemo<SetWidths>(() => {
    try {
      return JSON.parse(savedUploadWidths ?? "{}")
    } catch {
      return {}
    }
  }, [savedUploadWidths])
  const uploadSizing = useColumnWidths({
    shown: UPLOAD_COLUMN_IDS,
    sizes: UPLOAD_SIZES,
    set: uploadWidths,
    onCommit: (widths) => {
      try {
        sessionStorage.setItem(UPLOAD_WIDTHS_KEY, JSON.stringify(widths))
      } catch {}
      window.dispatchEvent(new Event(UPLOAD_WIDTHS_CHANGED))
    },
  })
  // Skeleton rows for a moment after a tab switch (Mercury's pattern).
  const loading = useBriefLoading(tab)

  const inTab = store.bills.filter(IN_TAB[tab])
  const rows = sortBills(
    inTab.filter((bill) => matches(bill, filters, query)),
    sort,
    tab
  )
  const pages = Math.max(1, Math.ceil(rows.length / pageSize))
  const current = Math.min(page, pages - 1)
  const pageRows = rows.slice(current * pageSize, (current + 1) * pageSize)
  const openBill = openId ? store.get(openId) : undefined
  const recordBill =
    tab === "all" && openBill?.status === "approved" ? openBill : undefined
  const filtered = query.trim() !== "" || filters !== NO_FILTERS
  const selectedBills = store.bills.filter((bill) => selected.has(bill.id))
  const allRowsSelected = rows.every((bill) => selected.has(bill.id))
  const hasStaged = Object.keys(staged).length > 0

  // Nothing selected, nothing to write to: the picks go with the bar.
  if (selected.size === 0 && hasStaged) setStaged({})

  // A filter, search or sort change starts again from page one.
  function search(next: string) {
    setQuery(next)
    setPage(0)
  }
  function filter(next: Filters) {
    setFilters(next)
    setPage(0)
  }

  function changeTab(next: Tab) {
    setTab(next)
    setOpenId(null)
    setExpanded(false)
    setFilters(NO_FILTERS)
    setQuery("")
    setSort(null)
    setPage(0)
    setSelected(new Set())
    grid.exitGrid()
    pageScroller.current?.scrollTo({ top: 0, left: 0 })
    // Native history: the URL follows without a server round trip, so the
    // rows change in the same frame as the click.
    window.history.replaceState(
      null,
      "",
      next === "all" ? "/purchases" : `/purchases?tab=${next}`
    )
  }

  function select(ids: string[], on: boolean) {
    setSelected((list) => {
      const next = new Set(list)
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)))
      return next
    })
  }

  function open(bill: PurchaseBill) {
    if (bill.status === "extracting") return
    // A posted bill opens as a record beside the table; one still under
    // review opens on the full review screen.
    if (bill.status === "approved") return showRecord(bill.id)
    router.push(`/purchase-vouchers/${bill.id}?from=${tab}`)
  }

  // A link to a bill that was deleted, or isn't posted: say so and drop it
  // from the address, leaving the table at full width.
  React.useEffect(() => {
    if (!openId || tab !== "all" || recordBill) return
    toast("That bill isn't in All bills any more", {
      description: "It may have been deleted.",
    })
    window.history.replaceState(null, "", "/purchases")
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId])

  function showRecord(id: string | null) {
    setOpenId(id)
    if (!id) setExpanded(false)
    window.history.replaceState(
      null,
      "",
      id ? `/purchases?id=${id}` : "/purchases"
    )
  }

  function deleteRecord(bill: PurchaseBill) {
    // The next row to read, worked out before this one leaves the table.
    const at = rows.findIndex((row) => row.id === bill.id)
    const next = rows[at + 1] ?? rows[at - 1]
    store.remove([bill.id])
    // Its quantities go back to the order it billed.
    orders.unlinkBill(bill.id)
    toast(`Deleted ${bill.voucherNo}`, { closeButton: true })
    showRecord(next && next.id !== bill.id ? next.id : null)
  }

  function edit(bill: PurchaseBill, patch: Partial<PurchaseBill>) {
    const vendor = patch.vendorId
      ? vendors.find((v) => v.value === patch.vendorId)
      : undefined
    store.update(bill.id, {
      ...patch,
      voucher: {
        ...bill.voucher,
        ...(patch.voucherNo !== undefined && { voucherNo: patch.voucherNo }),
        ...(patch.invoiceNo !== undefined && { invoiceNo: patch.invoiceNo }),
        ...(vendor && {
          vendorId: vendor.value,
          gstin: vendor.gstin,
          gstTreatment: vendor.gstTreatment,
          sourceState: vendor.stateCode,
          billingAddressId: vendor.addresses[0]?.id ?? "",
        }),
      },
    })
    if (bill.syncStatus === "synced")
      toast(`${bill.voucherNo} changed`, {
        description: "Sync it to Tally again to update the voucher there.",
      })
  }

  function remove(list: PurchaseBill[]) {
    store.remove(list.map((bill) => bill.id))
    list.forEach((bill) => orders.unlinkBill(bill.id))
    select(
      list.map((bill) => bill.id),
      false
    )
    toast(
      list.length === 1
        ? `Deleted ${label(list[0])}`
        : `Deleted ${list.length} bills`,
      { closeButton: true }
    )
  }

  function approve(list: PurchaseBill[]) {
    const ready = list.filter((bill) => reviewState(bill) === "ready")
    const held = list.filter((bill) => !ready.includes(bill))
    ready.forEach((bill) =>
      store.approve(bill.id, bill.voucher as PurchaseVoucher)
    )
    // Approved bills leave the selection; the held ones stay for a look.
    select(
      ready.map((bill) => bill.id),
      false
    )
    const reasons = [
      count(held, "duplicate", "possible duplicate"),
      count(held, "failed", "couldn't be read"),
      count(held, "reading", "still being read"),
    ].filter(Boolean)
    const review = held[0] && {
      label: "Review",
      onClick: () => open(held[0]),
    }
    if (ready.length)
      toast.success(
        `${ready.length} voucher${ready.length > 1 ? "s" : ""} approved`,
        {
          description: held.length
            ? `${held.length} held back: ${reasons.join(", ")}. Still selected, so you can fix them from the bar.`
            : "Ready to sync to Tally from All bills.",
          closeButton: true,
          action: review,
        }
      )
    else
      toast.error("Nothing approved", {
        description: `Open these to check: ${reasons.join(", ")}.`,
        closeButton: true,
        action: review,
      })
  }

  /**
   * Write the staged values to one bill. Returns the bill as written, or why
   * it refused: a bill still being read, or one that couldn't be read, has no
   * fields to set yet.
   */
  function applyStaged(
    bill: PurchaseBill
  ): { bill: PurchaseBill } | { refused: string } {
    const state = reviewState(bill)
    if (state === "reading") return { refused: "still being read" }
    if (state === "failed") return { refused: "couldn't be read" }
    // Accounting-mode bills post to ledger lines, not one purchase ledger.
    if (staged.ledger && bill.voucher.mode === "accounting")
      return { refused: "posts to ledger lines, set in the bill" }
    const vendor = staged.vendor
      ? vendors.find((v) => v.value === staged.vendor)
      : undefined
    const branch = staged.branch
      ? branches.find((b) => b.value === staged.branch)
      : undefined
    const voucher = {
      ...bill.voucher,
      ...(staged.voucherType && { voucherTypeId: staged.voucherType }),
      ...(vendor && {
        vendorId: vendor.value,
        gstin: vendor.gstin,
        gstTreatment: vendor.gstTreatment,
        sourceState: vendor.stateCode,
        billingAddressId: vendor.addresses[0]?.id ?? "",
      }),
      ...(branch && {
        branchId: branch.value,
        destinationState: branch.stateCode,
      }),
      ...(staged.ledger && { purchaseLedgerId: staged.ledger }),
    }
    const patch = { ...(vendor && { vendorId: vendor.value }), voucher }
    store.update(bill.id, patch)
    return { bill: { ...bill, ...patch } }
  }

  /** Writes the staged values to every selected bill, for each the outcome. */
  function writeStaged(list: PurchaseBill[]) {
    const written: PurchaseBill[] = []
    const refused = new Map<string, string>()
    list.forEach((bill) => {
      const result = applyStaged(bill)
      if ("bill" in result) written.push(result.bill)
      else refused.set(bill.id, result.refused)
    })
    setStaged({})
    return { written, refused }
  }

  /**
   * Save without approving: for the accountant who has fixed what they can
   * and will approve later, or wants someone else to. The bills stay selected
   * and in Needs review.
   */
  function bulkSave(list: PurchaseBill[]) {
    const { written, refused } = writeStaged(list)
    if (!refused.size) {
      toast.success(`Changes saved to ${bills(written.length)}`, {
        description: "They stay in Needs review until approved.",
        closeButton: true,
      })
      return
    }
    const why = `${breakdown(refused)}.`
    if (written.length)
      toast.warning(`Changes saved to ${written.length} of ${list.length}`, {
        description: why,
        closeButton: true,
      })
    else
      toast.error("No changes saved", { description: why, closeButton: true })
  }

  /** Approve, writing any staged values first. */
  function bulkApprove(list: PurchaseBill[]) {
    if (!hasStaged) return approve(list)
    const { written, refused } = writeStaged(list)
    // The refused ones can't be approved either; approve() holds them back
    // and keeps them selected with the reason.
    approve([...written, ...list.filter((bill) => refused.has(bill.id))])
  }

  function upload(files: BillFile[]) {
    store.upload(files)
    if (tab !== "uploads") changeTab("uploads")
    toast(`${files.length} purchase${files.length > 1 ? "s" : ""} uploaded`, {
      description: "Each one is being read and will appear in Needs review.",
    })
  }

  // DEV: POST the PDF to the split endpoint; it returns one file per
  // purchase found. The prototype pretends it found three.
  function splitPdf([file]: BillFile[]) {
    const parts = 3
    const pages = Math.max(parts, file.pages)
    const each = Math.ceil(pages / parts)
    const stem = file.name.replace(/\.pdf$/i, "")
    store.upload(
      Array.from({ length: parts }, (_, i) => {
        const from = i * each + 1
        const to = Math.min(pages, from + each - 1)
        return {
          name: `${stem} · purchase ${i + 1} of ${parts}.pdf`,
          pages: to - from + 1,
          sizeKb: Math.max(1, Math.round(file.sizeKb / parts)),
        }
      })
    )
    if (tab !== "uploads") changeTab("uploads")
    toast(`${file.name} split into ${parts} purchases`, {
      description: "Each one is being read and will appear in Needs review.",
    })
  }

  // Tell the person when an upload has been read.
  const statuses = React.useRef(new Map<string, string>())
  React.useEffect(() => {
    store.bills.forEach((bill) => {
      const before = statuses.current.get(bill.id)
      if (before === "extracting" && bill.status === "review")
        toast(`${bill.file?.name} is ready to review`, {
          description: `Read as ${bill.voucherNo}.`,
          action: { label: "Review", onClick: () => open(bill) },
        })
      statuses.current.set(bill.id, bill.status)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store.bills])

  function download(bill: PurchaseBill) {
    downloadBillFile(bill)
    toast(`Downloading ${bill.file?.name}`)
  }

  function actionsFor(bill: PurchaseBill): RowAction[] {
    // Bill uploads is about the file: it is downloaded, never opened as a
    // voucher from here.
    if (tab === "uploads")
      return bill.file
        ? [{ label: "Download", onSelect: () => download(bill) }]
        : []
    const del = {
      label: "Delete",
      destructive: true,
      onSelect: () => setDeleting([bill]),
    }
    if (bill.status === "extracting") return [del]
    if (bill.status === "approved")
      return [
        { label: "View voucher", onSelect: () => open(bill) },
        // Only a bill some order holds has a place on the Purchases Map.
        ...(orders.links.some((l) => l.from.docId === bill.id)
          ? [
              {
                label: "Show on map",
                onSelect: () =>
                  router.push(`/purchase-orders?view=map&focus=bill:${bill.id}`),
              },
            ]
          : []),
        ...(bill.syncStatus !== "synced" && bill.syncStatus !== "syncing"
          ? [{ label: "Sync to Tally", onSelect: () => openSync([bill.id]) }]
          : []),
        del,
      ]
    return [
      ...(bill.status === "failed" && bill.file
        ? [{ label: "Read again", onSelect: () => store.retry(bill.id) }]
        : []),
      { label: "Review", onSelect: () => open(bill) },
      del,
    ]
  }

  // The page scrolls as one: title, tabs and toolbar scroll away and the
  // table header sticks at the top (tables standard). Inside it the table is
  // the grid: one tab stop, the cell cursor moved by arrows.
  const pageScroller = React.useRef<HTMLDivElement | null>(null)
  const gridElement = React.useRef<HTMLDivElement | null>(null)
  const { scrollerRef } = sizing
  const { scrollerRef: uploadScrollerRef } = uploadSizing
  const pageScrollerRef = React.useCallback(
    (element: HTMLDivElement | null) => {
      pageScroller.current = element
      scrollerRef(element)
      uploadScrollerRef(element)
    },
    [scrollerRef, uploadScrollerRef]
  )
  const grid = useGridKeyboard({
    gridRef: gridElement,
    rowCount: pageRows.length,
    colCount: tab === "uploads" ? 4 : sizing.columns.length,
    onOpenShortcuts: () => setShortcuts((on) => !on),
    onFocusSearch: () => searchRef.current?.focus(),
    onActivateRow: (row) => {
      const bill = pageRows[row]
      if (!bill) return
      if (tab === "uploads") download(bill)
      else open(bill)
    },
    onEscape: () => setSelected(new Set()),
  })
  const cursorBill = grid.cursor ? pageRows[grid.cursor.row] : undefined

  // Page keys the grid doesn't own; never while typing or in a dialog.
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
      const key = event.key
      if (key === "u" || key === "U") setUploading("upload")
      else if (key === "n" || key === "N") router.push("/purchase-vouchers/new")
      else if ((key === "x" || key === "X") && cursorBill)
        select([cursorBill.id], !selected.has(cursorBill.id))
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  const empty = filtered ? (
    <EmptyState
      title="No bills match"
      description="Try a different search or fewer filters."
      action={
        <Button variant="outline" onClick={resetFilters}>
          Reset filters
        </Button>
      }
    />
  ) : tab === "all" ? (
    <EmptyState
      title="Nothing posted yet"
      description="Approve a bill in Needs review and the voucher it creates is listed here."
    />
  ) : tab === "review" ? (
    <EmptyState
      title="Nothing waiting for review"
      description="Bills you upload, email or send on WhatsApp arrive here once they're read."
    />
  ) : (
    <EmptyState
      title="Nothing uploaded yet"
      description="Upload PDFs or photos of bills and they're read into vouchers for you."
      action={
        <Button onClick={() => setUploading("upload")}>
          <UploadIcon />
          Upload purchases
        </Button>
      }
    />
  )

  function resetFilters() {
    setFilters(NO_FILTERS)
    setQuery("")
    setPage(0)
  }

  return (
    <>
      {/* The list, and beside it the record panel when an approved bill is
          open. Expanded, the record takes the whole width. */}
      {/* A size container: the panel's widths are fractions of this row. */}
      <div className="@container relative flex min-h-0 flex-1">
        <div
          // Docked, the list keeps a gutter as wide as the panel so the two
          // sit side by side; expanded, the panel simply covers it.
          style={recordBill ? { paddingRight: DOCKED_WIDTH } : undefined}
          className="flex min-w-0 flex-1 flex-col"
        >
          <div className="relative flex min-h-0 flex-1 flex-col">
            <div
              ref={pageScrollerRef}
              // overscroll-none: no rubber-band bounce at the page's edges.
              // Scroll padding keeps the keyboard cursor clear of the sticky
              // header and the pinned checkbox and actions columns.
              className="min-h-0 flex-1 scroll-pt-(--spacing-row-header) scroll-pr-[68px] scroll-pl-[50px] overflow-auto overscroll-none"
            >
              {/* Pinned sideways, so a wide table slides under it alone. */}
              <div className="sticky left-0">
                <PageHeader
                  tab={tab}
                  counts={{
                    all: store.bills.filter(inAllBills).length,
                    review: store.bills.filter(inNeedsReview).length,
                  }}
                  onTabChange={changeTab}
                  onUpload={() => setUploading("upload")}
                  onSplit={() => setUploading("split")}
                  query={query}
                  onQueryChange={search}
                  searchRef={searchRef}
                  filters={filters}
                  onFiltersChange={filter}
                  onReset={resetFilters}
                  columnsMenu={
                    tab !== "uploads" && (
                      <ColumnsMenu
                        tab={tab}
                        layout={sizing.layout}
                        onChange={sizing.update}
                        onResetWidths={sizing.resetWidths}
                        onResetDefault={sizing.resetDefault}
                      />
                    )
                  }
                  onShortcuts={() => setShortcuts(true)}
                />
              </div>
              <div
                ref={gridElement}
                tabIndex={0}
                aria-label="Bills. Arrow keys move between cells; Enter opens."
                onKeyDown={grid.onGridKeyDown}
                // Every tab sizes its own columns and may run wider than the page.
                className="w-max min-w-full outline-none"
              >
                {tab === "uploads" ? (
                  <UploadsTable
                    loading={loading}
                    rows={pageRows}
                    sort={sort}
                    onSort={(id) => {
                      setSort(nextSort(sort, id, tab))
                      setPage(0)
                    }}
                    filters={filters}
                    onFiltersChange={filter}
                    selected={selected}
                    onSelect={select}
                    grid={grid}
                    sizing={uploadSizing}
                    actionsFor={actionsFor}
                    onDownload={download}
                    empty={empty}
                  />
                ) : (
                  <BillsTable
                    loading={loading}
                    enterKey={tab}
                    rows={pageRows}
                    sizing={sizing}
                    sort={sort}
                    onSort={(id) => {
                      setSort(nextSort(sort, id, tab))
                      setPage(0)
                    }}
                    filters={filters}
                    onFiltersChange={filter}
                    selected={selected}
                    onSelect={select}
                    grid={grid}
                    actionsFor={actionsFor}
                    onOpen={open}
                    onEdit={edit}
                    activeId={recordBill?.id}
                    empty={empty}
                  />
                )}
              </div>
            </div>
            {selectedBills.length > 0 && (
              <BulkActionBar
                label="Selected bills"
                selectedCount={selectedBills.length}
                // The header checkbox speaks for the page; this speaks for the
                // filtered list, and goes once all of it is selected.
                totalCount={rows.length}
                onSelectAll={
                  allRowsSelected
                    ? undefined
                    : () => setSelected(new Set(rows.map((bill) => bill.id)))
                }
                // Approved vouchers are changed one at a time, in the form.
                fields={
                  tab === "review"
                    ? BULK_FIELDS.map((field) => ({
                        ...field,
                        value: staged[field.key],
                      }))
                    : []
                }
                onFieldChange={(key, value) =>
                  setStaged((list) => ({ ...list, [key]: value }))
                }
                actions={
                  tab === "review"
                    ? [
                        // Only once something is staged: with nothing to write,
                        // Save would be a button that does nothing.
                        ...(hasStaged
                          ? [
                              {
                                label: "Save",
                                onClick: () => bulkSave(selectedBills),
                              },
                            ]
                          : []),
                        {
                          // Says when it will also write the staged values, so
                          // the bar never changes rows the user didn't expect.
                          label: hasStaged ? "Save & approve" : "Approve",
                          onClick: () => bulkApprove(selectedBills),
                          variant: "primary" as const,
                        },
                      ]
                    : tab === "all"
                      ? [
                          {
                            label: "Sync to Tally",
                            onClick: () =>
                              openSync(selectedBills.map((bill) => bill.id)),
                            variant: "primary" as const,
                          },
                        ]
                      : []
                }
                deleteLabel={`Delete ${selectedBills.length} selected`}
                onDelete={() => setDeleting(selectedBills)}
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
        </div>
        {recordBill && (
          <RecordPanel
            bill={recordBill}
            rows={rows}
            onOpen={(bill) => showRecord(bill.id)}
            onClose={() => showRecord(null)}
            onDelete={deleteRecord}
            expanded={expanded}
            onExpandedChange={setExpanded}
          />
        )}
      </div>

      <UploadDialog
        key={uploading ?? "closed"}
        open={uploading !== null}
        mode={uploading ?? "upload"}
        onOpenChange={(open) => !open && setUploading(null)}
        onUpload={uploading === "split" ? splitPdf : upload}
      />
      <ShortcutsSheet open={shortcuts} onOpenChange={setShortcuts} />
      <DeleteDialog
        names={deleting?.map(label) ?? null}
        onOpenChange={(open) => !open && setDeleting(null)}
        onConfirm={() => {
          if (deleting) remove(deleting)
          setDeleting(null)
        }}
      />
    </>
  )
}

const label = (bill: PurchaseBill) =>
  bill.voucherNo || bill.file?.name || "this bill"

const bills = (n: number) => `${n} bill${n === 1 ? "" : "s"}`

/** "2 still being read, 1 couldn't be read": refusals grouped by reason. */
function breakdown(refused: Map<string, string>) {
  const tally = new Map<string, number>()
  refused.forEach((why) => tally.set(why, (tally.get(why) ?? 0) + 1))
  return [...tally].map(([why, n]) => `${n} ${why}`).join(", ")
}

function count(
  bills: PurchaseBill[],
  state: ReturnType<typeof reviewState>,
  words: string
) {
  const n = bills.filter((bill) => reviewState(bill) === state).length
  return n ? `${n} ${words}` : ""
}
