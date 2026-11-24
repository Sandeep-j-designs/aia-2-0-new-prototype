"use client"

import * as React from "react"
import Link from "next/link"

import {
  ChevronDownIcon,
  FilterIcon,
  KeyboardIcon,
  PlusIcon,
  ScissorsIcon,
  SearchIcon,
  SlashIcon,
  UploadIcon,
} from "@/components/icons"
import { cn } from "@/lib/utils"
import {
  isActive,
  type FilterId,
  type Filters,
  type Tab,
} from "@/lib/purchases/table"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  FILTER_LABEL,
  FilterContent,
  FilterPanel,
  filterSummary,
} from "./filters/filter-contents"
import { ListTabs } from "./list-tabs"

export const TABS: { value: Tab; label: string }[] = [
  { value: "all", label: "All bills" },
  { value: "review", label: "Needs review" },
  { value: "uploads", label: "Bill uploads" },
]

/** The toolbar chips the frame shows, and what the Filters panel offers. */
const CHIPS: Record<Tab, FilterId[]> = {
  all: ["vendor", "billDate", "amount"],
  review: ["vendor", "billDate", "amount"],
  // Bill uploads filters from its column headers, as production does.
  uploads: [],
}
export const PANEL_FILTERS: Record<Tab, FilterId[]> = {
  all: [
    "vendor",
    "voucherNo",
    "invoiceNo",
    "voucherDate",
    "billDate",
    "dueDate",
    "amount",
    "payment",
    "attachments",
    "editor",
    "lastEditedAt",
    "sync",
  ],
  review: [
    "vendor",
    "voucherNo",
    "invoiceNo",
    "billDate",
    "dueDate",
    "amount",
    "attachments",
    "editor",
    "lastEditedAt",
    "status",
  ],
  uploads: ["uploadedAt", "processing"],
}

export function PageHeader({
  tab,
  counts,
  onTabChange,
  onUpload,
  onSplit,
  query,
  onQueryChange,
  searchRef,
  filters,
  onFiltersChange,
  onReset,
  columnsMenu,
  onShortcuts,
}: {
  tab: Tab
  counts: Partial<Record<Tab, number>>
  onTabChange: (tab: Tab) => void
  onUpload: () => void
  /** One PDF holding several purchases. */
  onSplit: () => void
  query: string
  onQueryChange: (query: string) => void
  searchRef: React.RefObject<HTMLInputElement | null>
  filters: Filters
  onFiltersChange: (filters: Filters) => void
  onReset: () => void
  /** The Columns control; none on Bill uploads. */
  columnsMenu?: React.ReactNode
  onShortcuts: () => void
}) {
  const panel = PANEL_FILTERS[tab]
  const applied = panel.filter((id) => isActive(filters, id)).length
  const dirty = applied > 0 || query.trim() !== ""

  return (
    // A size container: beside the record panel the list is narrow, and the
    // toolbar folds to one line (see below).
    <div className="@container/toolbar flex shrink-0 flex-col gap-3 px-6 py-4">
      <div className="flex items-center justify-between">
        <h1 className="text-heading-medium text-foreground">Purchases</h1>
        <div className="flex items-center gap-2">
          <Button variant="secondary" asChild>
            <Link href="/purchase-vouchers/new">
              <PlusIcon className="text-(--aia-icon-brand)" />
              Create bill
            </Link>
          </Button>
          <UploadSplitButton onUpload={onUpload} onSplit={onSplit} />
        </div>
      </div>

      <ListTabs
        label="Bills"
        tabs={TABS}
        value={tab}
        counts={counts}
        onChange={onTabChange}
      />

      {/* Narrowed beside the record panel the toolbar stays one line: search
          takes the slack, the quick chips fold into the Filters panel (which
          already offers them, and counts what's applied), and Columns drops
          to its icon. */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-3 @[50rem]/toolbar:flex-none">
          <label className="flex h-8 min-w-0 flex-1 items-center gap-2 @[50rem]/toolbar:w-[198px] @[50rem]/toolbar:flex-none @[50rem]/toolbar:shrink-0 rounded-md border border-input bg-(--aia-background-input) px-2 focus-within:border-ring focus-within:shadow-focus-field">
            <SearchIcon className="size-4 shrink-0 text-icon" />
            <input
              ref={searchRef}
              type="search"
              placeholder="Search..."
              aria-label="Search bills by voucher no., vendor or invoice no."
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  onQueryChange("")
                  event.currentTarget.blur()
                }
              }}
              className="min-w-0 flex-1 bg-transparent text-body-medium outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
            />
            <kbd className="flex size-5 items-center justify-center rounded-sm bg-(--aia-background-neutral)">
              <SlashIcon className="size-3 text-icon" />
            </kbd>
          </label>
          {panel.length > 0 && (
            <>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    type="button"
                    aria-label={
                      applied ? `Filters, ${applied} applied` : "Filters"
                    }
                    className="relative"
                  >
                    <FilterIcon className="text-icon" />
                    {applied > 0 && (
                      <span className="absolute -top-1.5 -right-1.5 flex size-4 items-center justify-center rounded-full bg-primary text-label-small text-primary-foreground">
                        {applied}
                      </span>
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="start" className="w-auto p-0">
                  <FilterPanel
                    ids={panel}
                    filters={filters}
                    onChange={onFiltersChange}
                  />
                </PopoverContent>
              </Popover>
              {CHIPS[tab].length > 0 && (
                <div className="hidden min-w-0 items-center gap-3 @[50rem]/toolbar:flex">
                  <span aria-hidden className="h-6 w-px shrink-0 bg-border" />
                  {CHIPS[tab].map((id) => (
                    <FilterChip
                      key={id}
                      id={id}
                      filters={filters}
                      onChange={onFiltersChange}
                    />
                  ))}
                </div>
              )}
            </>
          )}
          {dirty && (
            <Button
              variant="ghost"
              type="button"
              className="shrink-0 px-2"
              onClick={onReset}
            >
              Reset
              <span className="hidden @[50rem]/toolbar:inline">filters</span>
            </Button>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {columnsMenu}
          <Button
            variant="outline"
            size="icon"
            type="button"
            aria-label="Keyboard shortcuts"
            onClick={onShortcuts}
          >
            <KeyboardIcon className="text-icon" />
          </Button>
        </div>
      </div>
    </div>
  )
}

export function FilterChip({
  id,
  filters,
  onChange,
}: {
  id: FilterId
  filters: Filters
  onChange: (filters: Filters) => void
}) {
  const [open, setOpen] = React.useState(false)
  const summary = filterSummary(filters, id)
  const label = FILTER_LABEL[id]
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          type="button"
          className={cn(
            // Chips give way first when filters fill the row.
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
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto">
        <FilterContent
          id={id}
          filters={filters}
          onChange={onChange}
          onDone={() => setOpen(false)}
        />
      </PopoverContent>
    </Popover>
  )
}

/**
 * Upload Purchases, with the chevron opening the other way in: one PDF that
 * holds several purchases. The halves are one raised primary button split
 * by a hairline.
 */
function UploadSplitButton({
  onUpload,
  onSplit,
}: {
  onUpload: () => void
  onSplit: () => void
}) {
  return (
    <div className="flex rounded-md shadow-control-raised">
      <Button
        type="button"
        onClick={onUpload}
        className="rounded-r-none shadow-none"
      >
        <UploadIcon />
        Upload Purchases
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            size="icon"
            aria-label="More ways to upload"
            className="rounded-l-none border-l border-l-(--aia-border-on-bold) shadow-none"
          >
            <ChevronDownIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-max max-w-md">
          <DropdownMenuItem
            onSelect={onSplit}
            className="items-start gap-3 py-2"
          >
            <ScissorsIcon className="mt-0.5 size-4 text-icon" />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-body-medium">Split Purchases</span>
              <span className="text-body-small text-label">
                One PDF with several purchases — we&apos;ll split it for you to
                check.
              </span>
            </span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
