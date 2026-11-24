"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
  type IconComponent,
} from "@/components/icons"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

// The parts every module list shares: Purchases and Purchase Orders.

const PAGE_SIZES = [10, 20, 50, 100]

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string
  description: string
  action?: React.ReactNode
}) {
  return (
    <Empty className="sticky left-0 w-[min(100%,calc(100vw-var(--aia-layout-sidebar)))]">
      <EmptyHeader>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      {action && <EmptyContent>{action}</EmptyContent>}
    </Empty>
  )
}

export function Pager({
  page,
  pages,
  pageSize,
  total,
  onPage,
  onPageSize,
}: {
  page: number
  pages: number
  pageSize: number
  total: number
  onPage: (page: number) => void
  onPageSize: (size: number) => void
}) {
  const first = total === 0 ? 0 : page * pageSize + 1
  const last = Math.min(total, (page + 1) * pageSize)
  return (
    <div className="flex h-10 shrink-0 items-center justify-between border-t bg-background px-6">
      <div className="flex items-center gap-3">
        <span className="text-body-small">Rows per page:</span>
        <Select
          value={String(pageSize)}
          onValueChange={(value) => onPageSize(Number(value))}
        >
          <SelectTrigger
            size="sm"
            className="h-7 w-auto gap-2 px-3"
            aria-label="Rows per page"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="min-w-(--radix-select-trigger-width)">
            <SelectGroup>
              {PAGE_SIZES.map((size) => (
                <SelectItem key={size} value={String(size)}>
                  {size}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>
      <div className="flex items-center gap-1">
        <PagerButton
          icon={ChevronsLeftIcon}
          label="First page"
          disabled={page === 0}
          onClick={() => onPage(0)}
        />
        <PagerButton
          icon={ChevronLeftIcon}
          label="Previous page"
          disabled={page === 0}
          onClick={() => onPage(page - 1)}
        />
        <span className="min-w-24 text-center text-body-small tabular-nums">
          {first}–{last} of {total}
        </span>
        <PagerButton
          icon={ChevronRightIcon}
          label="Next page"
          disabled={page >= pages - 1}
          onClick={() => onPage(page + 1)}
        />
        <PagerButton
          icon={ChevronsRightIcon}
          label="Last page"
          disabled={page >= pages - 1}
          onClick={() => onPage(pages - 1)}
        />
      </div>
    </div>
  )
}

function PagerButton({
  icon: Icon,
  label,
  disabled,
  onClick,
}: {
  icon: IconComponent
  label: string
  disabled: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex size-7 items-center justify-center rounded-md outline-none hover:bg-hover focus-visible:shadow-focus-ring",
        "disabled:pointer-events-none"
      )}
    >
      {/* Brand while it can move; muted once it can't (the frame's states). */}
      <Icon
        className={cn(
          "size-4",
          disabled ? "text-(--aia-icon-subtlest)" : "text-(--aia-icon-brand)"
        )}
      />
    </button>
  )
}
