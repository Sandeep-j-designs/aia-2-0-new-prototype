"use client"

import * as React from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { toast } from "sonner"

import { cn } from "@/lib/utils"
import {
  KIND_HINT,
  KIND_LABEL,
  KIND_SHORT,
  type DeskKind,
} from "@/lib/voucher-desk/documents"
import {
  DESK_TABS,
  inDeskTab,
  type DeskRow,
  type DeskSource,
  type DeskTab,
} from "@/lib/voucher-desk/rows"
import {
  DESK_COLUMNS,
  DESK_SIZES,
  matchesDesk,
  nextDeskSort,
  NO_DESK_FILTERS,
  SOURCE_LABEL,
  sortDesk,
  type DeskFilters,
  type DeskSort,
} from "@/lib/voucher-desk/table"
import {
  ACTIONS_WIDTH,
  SELECT_WIDTH,
  tableWidth,
  type SetWidths,
} from "@/lib/table/column-sizing"
import {
  ChevronDownIcon,
  FileTextIcon,
  SearchIcon,
  SlashIcon,
  UploadIcon,
} from "@/components/icons"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Spinner } from "@/components/ui/spinner"
import { BulkActionBar } from "@/components/purchases/bulk-action-bar"
import { EmptyState, Pager } from "@/components/purchases/list-parts"
import {
  ListTabs,
  rowsEnter,
  useBriefLoading,
} from "@/components/purchases/list-tabs"
import { DotLabel } from "@/components/purchases/statuses"
import {
  ActionsCell,
  ActionsHeader,
  Amount,
  cell,
  HeaderCell,
  Person,
  rowBackground,
  secondary,
  SelectAllCell,
  SelectCell,
  SkeletonRows,
  type RowAction,
} from "@/components/purchases/table-parts"
import { DESK_COPY, UploadDialog } from "@/components/purchases/upload-dialog"
import { useColumnWidths } from "@/components/table/use-column-widths"
import { useBills } from "@/components/purchases/bills-provider"
import { useDesk } from "./desk-provider"
import { replaceAddress } from "@/lib/address"

const KINDS: DeskKind[] = ["purchase", "purchase-order", "sales-order"]
const SOURCES: DeskSource[] = ["email", "whatsapp", "upload"]

const STATE: Record<
  DeskRow["state"],
  { label: string; tone: React.ComponentProps<typeof DotLabel>["tone"] }
> = {
  reading: { label: "Reading…", tone: "neutral" },
  ready: { label: "To review", tone: "information" },
  duplicate: { label: "Duplicate", tone: "warning" },
  failed: { label: "Couldn't read", tone: "danger" },
  approved: { label: "Approved", tone: "success" },
}

/**
 * Voucher Desk: every document that comes in, by upload, email or WhatsApp,
 * in one list, sorted by what it is. Bills go on to Purchases, your POs to
 * Purchase Orders and customers' POs to Sales Orders, each once approved.
 * Layout, tabs and columns from AIA - Prototype's Voucher Desk; parts and
 * tokens from this app's module lists.
 */
export function DeskPage() {
  const router = useRouter()
  const params = useSearchParams()
  const desk = useDesk()
  const bills = useBills()

  const initialTab = DESK_TABS.some((t) => t.value === params.get("tab"))
    ? (params.get("tab") as DeskTab)
    : "review"
  const [tab, setTab] = React.useState<DeskTab>(initialTab)
  const [query, setQuery] = React.useState("")
  const [filters, setFilters] = React.useState<DeskFilters>(NO_DESK_FILTERS)
  const [sort, setSort] = React.useState<DeskSort>(null)
  const [page, setPage] = React.useState(0)
  const [pageSize, setPageSize] = React.useState(20)
  const [selected, setSelected] = React.useState<Set<string>>(() => new Set())
  const [uploading, setUploading] = React.useState(false)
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
    shown: DESK_COLUMNS.map((c) => c.id),
    sizes: DESK_SIZES,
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

  const rows = sortDesk(
    desk.rows
      .filter(inDeskTab(tab))
      .filter((row) => matchesDesk(row, filters, query)),
    sort
  )
  const pages = Math.max(1, Math.ceil(rows.length / pageSize))
  const current = Math.min(page, pages - 1)
  const pageRows = rows.slice(current * pageSize, (current + 1) * pageSize)
  const filtered = query.trim() !== "" || filters !== NO_DESK_FILTERS
  // Only what's still waiting can be deleted from here.
  const deletable = desk.rows.filter(
    (row) => selected.has(row.key) && row.state !== "approved"
  )

  function changeTab(next: DeskTab) {
    setTab(next)
    setPage(0)
    setSelected(new Set())
    scroller.current?.scrollTo({ top: 0, left: 0 })
    replaceAddress(`/inbox?tab=${next}`)
  }

  function select(ids: string[], on: boolean) {
    setSelected((list) => {
      const next = new Set(list)
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)))
      return next
    })
  }

  function resetFilters() {
    setFilters(NO_DESK_FILTERS)
    setQuery("")
    setPage(0)
  }

  function remove(list: DeskRow[]) {
    if (!list.length) return
    const billIds = list
      .filter((row) => row.key.startsWith("bill:"))
      .map((row) => row.key.slice(5))
    if (billIds.length) bills.remove(billIds)
    list
      .filter((row) => row.key.startsWith("doc:"))
      .forEach((row) => desk.removeDoc(row.key.slice(4)))
    setSelected(new Set())
    toast(
      list.length === 1
        ? `Deleted ${list[0].fileName}`
        : `Deleted ${list.length} documents`,
      { closeButton: true }
    )
  }

  function postAs(row: DeskRow, kind: DeskKind) {
    if (kind === row.kind) return
    desk.postAs(row.key, kind)
    toast(`Reading ${row.fileName} again as a ${KIND_LABEL[kind]}`, {
      description: `It waits in Need review once it's read.`,
    })
  }

  function upload(files: Parameters<typeof desk.upload>[0]) {
    const sorted = desk.upload(files)
    changeTab("review")
    const parts = [
      sorted.bills && `${sorted.bills} as bills`,
      sorted.orders && `${sorted.orders} as orders`,
    ].filter(Boolean)
    toast(`Reading ${files.length} document${files.length > 1 ? "s" : ""}`, {
      description: `Sorted ${parts.join(" and ")}. Each waits in Need review once it's read.`,
    })
  }

  function actionsFor(row: DeskRow): RowAction[] {
    if (row.state === "approved")
      return [
        {
          label: row.record ? `View ${row.record.no}` : "View",
          onSelect: () => router.push(row.href),
        },
      ]
    return [
      ...(row.state === "reading"
        ? []
        : [{ label: "Review", onSelect: () => router.push(row.href) }]),
      ...(row.duplicate
        ? [
            {
              label: `View ${row.duplicate.no}`,
              onSelect: () => router.push(row.duplicate!.href),
            },
          ]
        : []),
      { label: "Delete", destructive: true, onSelect: () => remove([row]) },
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
      title="No documents match"
      description="Try a different search or fewer filters."
      action={
        <Button variant="outline" onClick={resetFilters}>
          Reset filters
        </Button>
      }
    />
  ) : (
    <EmptyState
      title={EMPTY[tab].title}
      description={EMPTY[tab].description}
      action={
        tab !== "approved" && (
          <Button variant="outline" onClick={() => setUploading(true)}>
            <UploadIcon />
            Upload documents
          </Button>
        )
      }
    />
  )

  const shownIds = DESK_COLUMNS.map((c) => c.id)

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div
          ref={scrollerRef}
          className="min-h-0 flex-1 overflow-auto overscroll-none"
        >
          <div className="sticky left-0">
            <div className="flex shrink-0 flex-col gap-3 px-6 py-4">
              <div className="flex h-9 items-center justify-between">
                <h1 className="text-heading-medium text-foreground">
                  Voucher Desk
                </h1>
                <Button onClick={() => setUploading(true)}>
                  <UploadIcon />
                  Upload Documents
                </Button>
              </div>

              <ListTabs
                label="Documents"
                tabs={DESK_TABS}
                value={tab}
                counts={Object.fromEntries(
                  DESK_TABS.map((t) => [
                    t.value,
                    desk.rows.filter(inDeskTab(t.value)).length,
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
                    aria-label="Search documents by file, party, sender or voucher no."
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
                <ChoiceChip
                  label="Source"
                  options={SOURCES.map((value) => ({
                    value,
                    label: SOURCE_LABEL[value],
                  }))}
                  value={filters.sources}
                  onChange={(sources) => {
                    setFilters({ ...filters, sources })
                    setPage(0)
                  }}
                />
                <ChoiceChip
                  label="Voucher type"
                  options={KINDS.map((value) => ({
                    value,
                    label: KIND_SHORT[value],
                  }))}
                  value={filters.kinds}
                  onChange={(kinds) => {
                    setFilters({ ...filters, kinds })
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
              {DESK_COLUMNS.map((column) => (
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
                  ids={pageRows.map((row) => row.key)}
                  selected={selected}
                  onChange={select}
                />
                {DESK_COLUMNS.map((column, index) => (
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
                            setSort(nextDeskSort(sort, column.id))
                            setPage(0)
                          }
                        : undefined
                    }
                  />
                ))}
                <ActionsHeader />
              </tr>
            </thead>
            {loading ? (
              <tbody>
                <SkeletonRows
                  columns={DESK_COLUMNS.length}
                  align={DESK_COLUMNS.map((column) => column.align)}
                />
              </tbody>
            ) : (
              <tbody className={rowsEnter}>
                {pageRows.map((row) => (
                  <DeskTableRow
                    key={row.key}
                    row={row}
                    selected={selected.has(row.key)}
                    onSelect={(on) => select([row.key], on)}
                    onOpen={() =>
                      row.state !== "reading" && router.push(row.href)
                    }
                    onPostAs={(kind) => postAs(row, kind)}
                    actions={actionsFor(row)}
                  />
                ))}
                {pageRows.length === 0 && (
                  <tr>
                    <td colSpan={DESK_COLUMNS.length + 2} className="h-80">
                      {empty}
                    </td>
                  </tr>
                )}
              </tbody>
            )}
          </table>
        </div>
        {selected.size > 0 && (
          <BulkActionBar
            label="Selected documents"
            selectedCount={selected.size}
            onDelete={deletable.length ? () => remove(deletable) : undefined}
            deleteLabel={
              deletable.length === selected.size
                ? "Delete selected"
                : `Delete ${deletable.length} not approved`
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
      <UploadDialog
        open={uploading}
        onOpenChange={setUploading}
        onUpload={upload}
        copy={DESK_COPY}
      />
    </div>
  )
}

const EMPTY: Record<DeskTab, { title: string; description: string }> = {
  all: {
    title: "No documents yet",
    description:
      "Upload bills and orders, or send them in by email or WhatsApp. Each one is read and waits here for review.",
  },
  review: {
    title: "Nothing to review",
    description:
      "Every document that came in has been approved. New ones show here as soon as they're read.",
  },
  approved: {
    title: "Nothing approved yet",
    description: "Documents you approve move here, with what they became.",
  },
  duplicate: {
    title: "No duplicates",
    description:
      "A document that repeats a bill or order already in the books is held here.",
  },
}

function DeskTableRow({
  row,
  selected,
  onSelect,
  onOpen,
  onPostAs,
  actions,
}: {
  row: DeskRow
  selected: boolean
  onSelect: (on: boolean) => void
  onOpen: () => void
  onPostAs: (kind: DeskKind) => void
  actions: RowAction[]
}) {
  const background = rowBackground({
    selected,
    openable: row.state !== "reading",
  })
  const reading = row.state === "reading"
  const canSwitch = row.state !== "approved" && !reading

  return (
    <tr
      className={cn(
        "group/row h-row text-body-medium",
        !reading && "cursor-pointer",
        background
      )}
      onClick={onOpen}
    >
      <SelectCell
        label={`Select ${row.fileName}`}
        checked={selected}
        onChange={onSelect}
        className={background}
      />
      <td className={cn(cell, "truncate")}>
        <span className="flex min-w-0 items-center gap-2">
          <FileTextIcon className="size-4 shrink-0 text-icon" />
          <button
            type="button"
            disabled={reading}
            title={`${row.fileName}${row.sizeKb ? ` · ${row.sizeKb.toLocaleString("en-IN")} KB` : ""}`}
            onClick={(event) => {
              event.stopPropagation()
              onOpen()
            }}
            className="min-w-0 truncate rounded-sm text-(--aia-link) outline-none hover:underline focus-visible:shadow-focus-ring disabled:text-label disabled:no-underline"
          >
            {row.fileName}
          </button>
        </span>
      </td>
      <td className={cn(cell, "truncate")} title={row.party}>
        {row.party || <span className="text-muted-foreground">—</span>}
      </td>
      <td className={cn(cell, "truncate")} onClick={(e) => e.stopPropagation()}>
        {canSwitch ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={`Voucher type for ${row.fileName}: ${KIND_SHORT[row.kind]}`}
                className="group/kind flex w-full min-w-0 items-center justify-between gap-1 rounded-sm text-left outline-none focus-visible:shadow-focus-ring"
              >
                <span className="truncate">{KIND_SHORT[row.kind]}</span>
                <ChevronDownIcon className="size-4 shrink-0 text-icon opacity-0 group-hover/row:opacity-100 group-focus-visible/kind:opacity-100 group-aria-expanded/kind:opacity-100" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-60">
              <DropdownMenuLabel className="text-label-small text-label">
                Post as
              </DropdownMenuLabel>
              {KINDS.map((kind) => (
                <DropdownMenuItem
                  key={kind}
                  className="flex-col items-start gap-0 py-1.5"
                  onSelect={() => onPostAs(kind)}
                >
                  <span
                    className={cn(
                      "text-body-medium",
                      kind === row.kind && "text-(--aia-text-brand)"
                    )}
                  >
                    {KIND_LABEL[kind]}
                  </span>
                  <span className="text-body-small text-label">
                    {KIND_HINT[kind]}
                  </span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : reading ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          KIND_SHORT[row.kind]
        )}
      </td>
      <td className={cn(cell, "truncate text-right")}>
        {row.amount === undefined ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <Amount value={row.amount} />
        )}
      </td>
      <td className={cn(cell, "truncate")}>
        {reading ? (
          <span className="flex items-center gap-2 text-body-small text-label">
            <Spinner className="size-3" />
            Reading…
          </span>
        ) : (
          <span
            title={
              row.state === "approved" && row.record
                ? `${row.record.no} in ${row.record.module}`
                : row.duplicate
                  ? `Repeats ${row.duplicate.no} in ${row.duplicate.module}`
                  : undefined
            }
          >
            <DotLabel tone={STATE[row.state].tone}>
              {STATE[row.state].label}
            </DotLabel>
          </span>
        )}
      </td>
      <td className={cn(cell, "truncate", secondary)}>
        {SOURCE_LABEL[row.source]}
      </td>
      <td className={cn(cell, "truncate")} title={row.sentBy}>
        {row.sentBy === "Lakksith" || row.sentBy === "Harbhajan" ? (
          <Person name={row.sentBy} />
        ) : (
          <span className={secondary}>{row.sentBy}</span>
        )}
      </td>
      <ActionsCell
        label={`Actions for ${row.fileName}`}
        actions={actions}
        className={background}
      />
    </tr>
  )
}

/** A quick filter with several choices, styled as the module lists' chips. */
function ChoiceChip<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: { value: T; label: string }[]
  value: T[]
  onChange: (value: T[]) => void
}) {
  const summary =
    value.length === 0
      ? ""
      : value.length === 1
        ? options.find((o) => o.value === value[0])?.label
        : `${value.length} selected`
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          type="button"
          className={cn(
            "max-w-52 min-w-24 shrink gap-3 px-3",
            summary &&
              "border-(--aia-border-selected) bg-selected text-(--aia-text-selected) hover:bg-(--aia-background-selected-hovered) hover:text-(--aia-text-selected)"
          )}
        >
          <span className="truncate">
            {summary ? `${label}: ${summary}` : label}
          </span>
          <ChevronDownIcon className="text-icon" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-44">
        {options.map((option) => (
          <DropdownMenuCheckboxItem
            key={option.value}
            checked={value.includes(option.value)}
            onSelect={(event) => event.preventDefault()}
            onCheckedChange={(on) =>
              onChange(
                on
                  ? [...value, option.value]
                  : value.filter((v) => v !== option.value)
              )
            }
          >
            {option.label}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const WIDTHS_KEY = "voucher-desk.columns.v1"
const WIDTHS_CHANGED = "voucher-desk:columns"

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
