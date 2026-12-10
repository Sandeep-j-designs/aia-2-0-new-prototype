"use client"

import * as React from "react"
import { useRouter } from "next/navigation"

import {
  KIND_HINT,
  KIND_LABEL,
  type DeskKind,
} from "@/lib/voucher-desk/documents"
import type { DeskRow } from "@/lib/voucher-desk/rows"
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  RouteIcon,
} from "@/components/icons"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useDesk } from "./desk-provider"

const KINDS: DeskKind[] = ["purchase", "purchase-order", "sales-order"]

/**
 * The review screen's title in Voucher Desk (AIA - Prototype, components/
 * inbox/v2/workspace.tsx): "Post as" and what the document will be posted
 * as, then why the reader sorted it so. Picking another kind reads the
 * document again as that and opens it there.
 */
export function PostAs({
  rowKey,
  kind,
  reason,
  disabled,
}: {
  rowKey: string
  kind: DeskKind
  reason: string
  disabled?: boolean
}) {
  const router = useRouter()
  const desk = useDesk()
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className="shrink-0 text-body-medium text-label">Post as</span>
      <DropdownMenu>
        <DropdownMenuTrigger asChild disabled={disabled}>
          <Button
            type="button"
            variant="secondary"
            className="shrink-0 gap-1.5 pr-2 text-heading-xsmall"
          >
            {KIND_LABEL[kind]}
            <ChevronDownIcon className="text-icon" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuLabel className="text-label-small text-label">
            Post this document as
          </DropdownMenuLabel>
          {KINDS.map((option) => (
            <DropdownMenuItem
              key={option}
              className="items-start gap-2 py-2"
              onSelect={() => {
                if (option === kind) return
                router.push(desk.postAs(rowKey, option))
              }}
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-body-medium text-foreground">
                  {KIND_LABEL[option]}
                </span>
                <span className="text-body-small text-label">
                  {KIND_HINT[option]}
                </span>
              </span>
              {option === kind && (
                <CheckIcon className="mt-0.5 size-4 shrink-0 text-(--aia-icon-brand)" />
              )}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <span
        className="flex min-w-0 items-center gap-1.5 text-body-small text-(--aia-text-brand)"
        title={reason}
      >
        <RouteIcon className="size-4 shrink-0 text-(--aia-icon-brand)" />
        <span className="truncate">{reason}</span>
      </span>
    </div>
  )
}

/** "Documents N of M": the desk's queue, whatever store a row is in. */
export function DeskPager({ rowKey }: { rowKey: string }) {
  const router = useRouter()
  const { queue } = useDesk()
  const position = queue.findIndex((row) => row.key === rowKey)
  if (position < 0) return null
  const go = (row?: DeskRow) => row && router.push(row.href)
  return (
    <div className="mr-2 flex items-center gap-1">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="Previous document"
        className="text-icon hover:text-foreground disabled:opacity-40"
        disabled={position <= 0}
        onClick={() => go(queue[position - 1])}
      >
        <ChevronLeftIcon />
      </Button>
      <span className="text-body-small-strong whitespace-nowrap text-foreground tabular-nums">
        Documents {position + 1} of {queue.length}
        <span className="font-normal text-label"> · Voucher Desk</span>
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="Next document"
        className="text-icon hover:text-foreground disabled:opacity-40"
        disabled={position >= queue.length - 1}
        onClick={() => go(queue[position + 1])}
      >
        <ChevronRightIcon />
      </Button>
    </div>
  )
}

/** The row to open after this one leaves the queue. */
export function useNextInQueue(rowKey: string) {
  const { queue } = useDesk()
  return React.useCallback(() => {
    const position = queue.findIndex((row) => row.key === rowKey)
    const next = queue[position + 1] ?? queue[position - 1]
    return next && next.key !== rowKey ? next : undefined
  }, [queue, rowKey])
}
