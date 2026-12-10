"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { formatINR } from "@/lib/format"
import { items, vendors } from "@/lib/purchase-voucher/masters"
import { customers } from "@/lib/sales-orders/masters"
import {
  clearFilter,
  isActive,
  type AttachmentFilter,
  type FilterId,
  type Filters,
  type ProgressFilter,
} from "@/lib/purchases/table"
import { SearchIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group"
import {
  EDITOR_OPTIONS,
  PAYMENT_OPTIONS,
  PROCESSING_OPTIONS,
  REVIEW_OPTIONS,
  SYNC_OPTIONS,
  type Option,
} from "../statuses"
import { PO_STATUS_OPTIONS } from "@/components/purchase-orders/statuses"
import { DateRangePicker } from "./date-range-picker"
import { describeRange, PeriodPicker } from "./period-picker"

export const FILTER_LABEL: Record<FilterId, string> = {
  vendor: "Vendor",
  voucherNo: "Voucher no.",
  invoiceNo: "Supplier inv no.",
  attachments: "Attachments",
  lastEditedAt: "Last edited at",
  poNo: "PO no.",
  expectedDate: "Delivery by",
  item: "Item",
  poDate: "Period",
  orderStatus: "Status",
  poStatus: "Status",
  received: "Received",
  billed: "Billed",
  voucherDate: "Voucher date",
  billDate: "Bill date",
  dueDate: "Due date",
  amount: "Total amount",
  payment: "Payment status",
  editor: "Last edited by",
  sync: "Sync status",
  status: "Status",
  uploadedAt: "Uploaded at",
  customer: "Customer",
  soNo: "SO no.",
  shipBy: "Ship by",
  dispatched: "Dispatched",
  invoiced: "Invoiced",
  processing: "Processing status",
}

const ORDER_STATUS_OPTIONS: Option<Filters["orderStatus"][number]>[] = [
  { value: "draft", label: "Draft" },
  { value: "open", label: "Open" },
  { value: "closed", label: "Closed" },
  { value: "cancelled", label: "Cancelled" },
]

const progressOptions = (
  kind: "received" | "billed" | "dispatched" | "invoiced"
): Option<ProgressFilter>[] => [
  { value: "none", label: `Nothing ${kind}` },
  { value: "partial", label: `Part ${kind}` },
  { value: "full", label: `Fully ${kind}` },
]

const ATTACHMENT_OPTIONS: Option<AttachmentFilter>[] = [
  { value: "with", label: "Has attachments" },
  { value: "without", label: "No attachments" },
]

/** "Vendor: Gokul Agro +1", for a chip that has a value. */
export function filterSummary(filters: Filters, id: FilterId) {
  if (!isActive(filters, id)) return null
  const names = (values: string[], options: Option[]) => {
    const first = options.find((o) => o.value === values[0])?.label ?? ""
    return values.length > 1 ? `${first} +${values.length - 1}` : first
  }
  switch (id) {
    case "vendor":
      return names(filters.vendor, vendors)
    case "customer":
      return names(filters.customer, customers)
    case "item":
      return names(filters.item, items)
    case "poDate":
      return describeRange(filters.poDate!)
    case "voucherDate":
    case "billDate":
    case "dueDate":
    case "lastEditedAt":
    case "expectedDate":
    case "uploadedAt":
    case "shipBy":
      return describeRange(filters[id]!)
    case "voucherNo":
    case "invoiceNo":
    case "poNo":
    case "soNo":
      return `contains “${filters[id].trim()}”`
    case "orderStatus":
      return names(filters.orderStatus, ORDER_STATUS_OPTIONS)
    case "poStatus":
      return names(filters.poStatus, PO_STATUS_OPTIONS)
    case "received":
    case "billed":
    case "dispatched":
    case "invoiced":
      return names(filters[id], progressOptions(id))
    case "attachments":
      return names(filters.attachments, ATTACHMENT_OPTIONS)
    case "amount": {
      const { min, max } = filters.amount
      const short = (n: number) => formatINR(n).replace(/\.00$/, "")
      if (min !== undefined && max !== undefined)
        return `${short(min)} – ${short(max)}`
      return min !== undefined ? `≥ ${short(min)}` : `≤ ${short(max!)}`
    }
    case "payment":
      return names(filters.payment, PAYMENT_OPTIONS)
    case "editor":
      return names(filters.editor, EDITOR_OPTIONS)
    case "sync":
      return names(filters.sync, SYNC_OPTIONS)
    case "status":
      return names(filters.status, REVIEW_OPTIONS)
    case "processing":
      return names(filters.processing, PROCESSING_OPTIONS)
  }
}

/**
 * The control for one filter, shared by the toolbar chips, the header
 * funnels and the Filters panel so each filter looks the same everywhere.
 */
export function FilterContent({
  id,
  filters,
  onChange,
  live,
  onDone,
}: {
  id: FilterId
  filters: Filters
  onChange: (filters: Filters) => void
  /** Inside the Filters panel picks apply at once. */
  live?: boolean
  onDone?: () => void
}) {
  const set = <K extends FilterId>(key: K, value: Filters[K]) =>
    onChange({ ...filters, [key]: value })
  switch (id) {
    case "vendor":
      return (
        <Checklist
          showClear={!live}
          options={vendors}
          value={filters.vendor}
          onChange={(value) => set("vendor", value)}
          searchable
        />
      )
    case "item":
      return (
        <Checklist
          showClear={!live}
          options={items}
          value={filters.item}
          onChange={(value) => set("item", value)}
          searchable
          noun="items"
        />
      )
    case "poDate":
      return (
        <PeriodPicker
          value={filters.poDate}
          onChange={(range) => set("poDate", range)}
          live={live}
          onDone={onDone}
        />
      )
    case "customer":
      return (
        <Checklist
          showClear={!live}
          options={customers}
          value={filters.customer}
          onChange={(value) => set("customer", value)}
          searchable
          noun="customers"
        />
      )
    case "billDate":
      return (
        <DateRangePicker
          label="bill date"
          value={filters.billDate}
          onChange={(range) => set("billDate", range)}
          live={live}
          onDone={onDone}
        />
      )
    case "voucherDate":
    case "dueDate":
    case "lastEditedAt":
    case "expectedDate":
    case "uploadedAt":
    case "shipBy":
      return (
        <PeriodPicker
          value={filters[id]}
          onChange={(range) => set(id, range)}
          live={live}
          future={id === "dueDate" || id === "expectedDate" || id === "shipBy"}
          onDone={onDone}
        />
      )
    case "poStatus":
      return (
        <Checklist
          showClear={!live}
          options={PO_STATUS_OPTIONS}
          value={filters.poStatus}
          onChange={(value) => set("poStatus", value as Filters["poStatus"])}
        />
      )
    case "orderStatus":
      return (
        <Checklist
          showClear={!live}
          options={ORDER_STATUS_OPTIONS}
          value={filters.orderStatus}
          onChange={(value) =>
            set("orderStatus", value as Filters["orderStatus"])
          }
        />
      )
    case "received":
    case "billed":
    case "dispatched":
    case "invoiced":
      return (
        <Checklist
          showClear={!live}
          options={progressOptions(id)}
          value={filters[id]}
          onChange={(value) => set(id, value as ProgressFilter[])}
        />
      )
    case "voucherNo":
    case "invoiceNo":
    case "poNo":
    case "soNo":
      return (
        <TextFilter
          label={FILTER_LABEL[id]}
          value={filters[id]}
          onChange={(value) => set(id, value)}
          onDone={onDone}
        />
      )
    case "attachments":
      return (
        <Checklist
          showClear={!live}
          options={ATTACHMENT_OPTIONS}
          value={filters.attachments}
          onChange={(value) =>
            set("attachments", value as Filters["attachments"])
          }
        />
      )
    case "amount":
      return (
        <AmountRange
          value={filters.amount}
          onChange={(value) => set("amount", value)}
        />
      )
    case "payment":
      return (
        <Checklist
          showClear={!live}
          options={PAYMENT_OPTIONS}
          value={filters.payment}
          onChange={(value) => set("payment", value as Filters["payment"])}
        />
      )
    case "editor":
      return (
        <Checklist
          showClear={!live}
          options={EDITOR_OPTIONS}
          value={filters.editor}
          onChange={(value) => set("editor", value)}
        />
      )
    case "sync":
      return (
        <Checklist
          showClear={!live}
          options={SYNC_OPTIONS}
          value={filters.sync}
          onChange={(value) => set("sync", value as Filters["sync"])}
        />
      )
    case "status":
      return (
        <Checklist
          showClear={!live}
          options={REVIEW_OPTIONS}
          value={filters.status}
          onChange={(value) => set("status", value as Filters["status"])}
        />
      )
    case "processing":
      return (
        <Checklist
          showClear={!live}
          options={PROCESSING_OPTIONS}
          value={filters.processing}
          onChange={(value) =>
            set("processing", value as Filters["processing"])
          }
        />
      )
  }
}

function Checklist({
  options,
  value,
  onChange,
  searchable,
  showClear,
  noun = "vendors",
}: {
  showClear?: boolean
  /** What the search looks through: "Search vendors", "No vendor matches". */
  noun?: string
  options: Option[]
  value: string[]
  onChange: (value: string[]) => void
  searchable?: boolean
}) {
  const [query, setQuery] = React.useState("")
  const shown = options.filter((option) =>
    option.label.toLowerCase().includes(query.trim().toLowerCase())
  )
  return (
    <div className="flex w-72 flex-col gap-2">
      {searchable && (
        <InputGroup>
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            autoFocus
            placeholder={`Search ${noun}`}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </InputGroup>
      )}
      <ul className="-mx-1 flex max-h-64 flex-col overflow-y-auto">
        {shown.map((option) => {
          const checked = value.includes(option.value)
          return (
            <li key={option.value}>
              <label className="flex h-control-medium cursor-pointer items-center gap-2 rounded-sm px-2 hover:bg-hover">
                <Checkbox
                  checked={checked}
                  onCheckedChange={(on) =>
                    onChange(
                      on === true
                        ? [...value, option.value]
                        : value.filter((v) => v !== option.value)
                    )
                  }
                />
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
              </label>
            </li>
          )
        })}
        {shown.length === 0 && (
          <li className="px-2 py-3 text-body-small text-muted-foreground">
            No {noun.replace(/s$/, "")} matches “{query}”
          </li>
        )}
      </ul>
      {showClear && value.length > 0 && (
        <div className="flex items-center justify-between border-t pt-2">
          <span className="text-body-small text-label">
            {value.length} selected
          </span>
          <Button variant="ghost" size="sm" onClick={() => onChange([])}>
            Clear
          </Button>
        </div>
      )}
    </div>
  )
}

/** "Contains": the number as typed, any part of it. */
function TextFilter({
  label,
  value,
  onChange,
  onDone,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  onDone?: () => void
}) {
  const id = React.useId()
  return (
    <div className="flex w-72 flex-col gap-2">
      <Field>
        <FieldLabel htmlFor={id}>{label} contains</FieldLabel>
        <InputGroup>
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            id={id}
            autoFocus
            placeholder="Any part of the number"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={(event) => event.key === "Enter" && onDone?.()}
          />
        </InputGroup>
      </Field>
      {value !== "" && (
        <div className="flex justify-end border-t pt-2">
          <Button variant="ghost" size="sm" onClick={() => onChange("")}>
            Clear
          </Button>
        </div>
      )}
    </div>
  )
}

function AmountRange({
  value,
  onChange,
}: {
  value: Filters["amount"]
  onChange: (value: Filters["amount"]) => void
}) {
  const parse = (text: string) => {
    const n = Number(text.replace(/[^\d.]/g, ""))
    return text.trim() === "" || Number.isNaN(n) ? undefined : n
  }
  const invalid =
    value.min !== undefined && value.max !== undefined && value.min > value.max
  return (
    <div className="flex w-72 flex-col gap-2">
      <FieldGroup className="grid grid-cols-2 gap-3">
        {(["min", "max"] as const).map((key) => (
          <Field key={key} data-invalid={invalid || undefined}>
            <FieldLabel htmlFor={`amount-${key}`}>
              {key === "min" ? "Minimum" : "Maximum"}
            </FieldLabel>
            <InputGroup>
              <InputGroupAddon>
                <InputGroupText>₹</InputGroupText>
              </InputGroupAddon>
              <InputGroupInput
                id={`amount-${key}`}
                inputMode="decimal"
                placeholder={key === "min" ? "0" : "No limit"}
                aria-invalid={invalid || undefined}
                value={value[key] ?? ""}
                onChange={(event) =>
                  onChange({ ...value, [key]: parse(event.target.value) })
                }
              />
            </InputGroup>
          </Field>
        ))}
      </FieldGroup>
      {invalid && (
        <p className="text-body-small text-destructive">
          Minimum is more than the maximum.
        </p>
      )}
    </div>
  )
}

/**
 * Every filter in one place: categories on the left with a dot on the ones
 * in use, the chosen one on the right, and Reset at the foot.
 */
export function FilterPanel({
  ids,
  filters,
  onChange,
}: {
  ids: FilterId[]
  filters: Filters
  onChange: (filters: Filters) => void
}) {
  const [current, setCurrent] = React.useState<FilterId>(ids[0])
  const applied = ids.filter((id) => isActive(filters, id))
  return (
    <div className="flex h-[34rem] w-[50rem] flex-col">
      <div className="flex min-h-0 flex-1">
        <ul className="flex w-48 shrink-0 flex-col gap-0.5 border-r p-2">
          {ids.map((id) => (
            <li key={id}>
              <button
                type="button"
                aria-current={id === current}
                onClick={() => setCurrent(id)}
                className={cn(
                  "flex h-control-medium w-full items-center gap-2 rounded-sm px-2 text-left text-body-medium outline-none hover:bg-hover focus-visible:shadow-focus-ring",
                  id === current &&
                    "bg-selected text-(--aia-text-selected) hover:bg-(--aia-background-selected-hovered)"
                )}
              >
                <span className="min-w-0 flex-1 truncate">
                  {FILTER_LABEL[id]}
                </span>
                {isActive(filters, id) && (
                  <span
                    aria-label="In use"
                    className="size-1.5 rounded-full bg-(--aia-icon-brand)"
                  />
                )}
              </button>
            </li>
          ))}
        </ul>
        <div className="flex min-w-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-heading-xxsmall">{FILTER_LABEL[current]}</h3>
            {isActive(filters, current) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onChange(clearFilter(filters, current))}
              >
                Clear
              </Button>
            )}
          </div>
          <FilterContent
            key={current}
            id={current}
            filters={filters}
            onChange={onChange}
            live
          />
        </div>
      </div>
      <div className="flex h-12 shrink-0 items-center justify-between border-t px-4">
        <span className="text-body-small text-label">
          {applied.length === 0
            ? "No filters applied"
            : `${applied.length} filter${applied.length > 1 ? "s" : ""} applied`}
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={applied.length === 0}
          onClick={() =>
            onChange(ids.reduce((next, id) => clearFilter(next, id), filters))
          }
        >
          Reset
        </Button>
      </div>
    </div>
  )
}
