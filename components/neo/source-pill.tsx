"use client"

import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { stores } from "@/lib/neo/bridge"
import { dayFull, hrefOf, money } from "@/lib/neo/records"
import type { NeoRef } from "@/lib/neo/types"
import { statusOf, vendorName } from "@/lib/purchase-orders/orders"
import { receiptStatus } from "@/lib/purchase-orders/receipt-notes"
import { customerName, statusOf as soStatusOf } from "@/lib/sales-orders/orders"
import { cn } from "@/lib/utils"
import { ArrowUpRight, FileText } from "./icons"

const STATUS: Record<string, string> = {
  draft: "Draft",
  "to-receive-and-bill": "To receive and bill",
  "to-receive": "To receive",
  "to-bill": "To bill",
  completed: "Completed",
  "on-hold": "On hold",
  "short-closed": "Short-closed",
  cancelled: "Cancelled",
  open: "Open",
  closed: "Closed",
  "partly-billed": "Partly billed",
  billed: "Billed",
  returned: "Returned",
  review: "To review",
  approved: "Approved",
  extracting: "Reading",
  failed: "Couldn't read",
}

/** Any record by id: a PO, SO, receipt note or bill, as one summary. */
export function recordOf(id: string) {
  const s = stores()
  const po = s.orders.get(id)
  if (po)
    return {
      kind: "Purchase order",
      no: po.poNo,
      party: vendorName(po.vendorId),
      date: po.poDate,
      amount: po.amount,
      status: STATUS[statusOf(po, s.orders.links)],
      href: hrefOf.po(po.id),
    }
  const so = s.sales.get(id)
  if (so)
    return {
      kind: "Sales order",
      no: so.soNo,
      party: customerName(so.customerId),
      date: so.soDate,
      amount: so.amount,
      status: STATUS[soStatusOf(so)],
      href: hrefOf.so(so.id),
    }
  const grn = s.orders.getReceipt(id)
  if (grn)
    return {
      kind: "Receipt note",
      no: grn.grnNo,
      party: vendorName(grn.vendorId),
      date: grn.date,
      amount: undefined,
      status: STATUS[receiptStatus(grn, s.orders.links)],
      href: hrefOf.grn(grn.id),
    }
  const bill = s.bills.get(id)
  if (bill)
    return {
      kind: "Purchase bill",
      no: bill.voucherNo || bill.file?.name || "Bill",
      party: vendorName(bill.vendorId),
      date: bill.billDate,
      amount: bill.amount,
      status: STATUS[bill.status],
      href: hrefOf.bill(bill),
    }
  return undefined
}

/**
 * The record behind a citation, as a card: who, which number, when, how
 * much and where it stands. Enough to trust the figure without leaving the
 * chat.
 */
export function SourcePreview({ itemId }: { itemId: string }) {
  const r = recordOf(itemId)
  if (!r) return null
  return (
    <div className="flex gap-3">
      <span className="grid size-10 flex-none place-items-center rounded-md border border-border bg-muted text-muted-foreground">
        <FileText className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-body-medium-strong text-foreground">
          {r.party}
        </p>
        <p className="truncate font-mono text-body-small text-subtle">
          {r.kind} · {r.no}
        </p>
        <p className="mt-1 text-body-small text-subtle">
          {dayFull(r.date)} · {r.status}
        </p>
        {r.amount !== undefined && (
          <p className="mt-1 text-body-medium-strong text-foreground tabular-nums">
            {money(r.amount)}
          </p>
        )}
      </div>
    </div>
  )
}

/**
 * An inline citation: the record's number as a small pill in the sentence.
 * Hover shows the record; click opens it.
 */
export function SourcePill({
  source,
  onRef,
  className,
}: {
  source: NeoRef
  onRef: (ref: NeoRef) => void
  className?: string
}) {
  const pill = (
    <button
      type="button"
      onClick={() => onRef(source)}
      className={cn(
        "neo-cite mx-0.5 inline-flex max-w-[16rem] items-center gap-1 rounded-xs bg-hover px-1.5 align-[1px] font-sans text-label-small text-foreground transition-colors outline-none hover:bg-secondary hover:text-brand focus-visible:shadow-focus-ring",
        className
      )}
    >
      <span className="truncate">{source.label}</span>
    </button>
  )
  if (!source.itemId) return pill
  return (
    <HoverCard openDelay={250} closeDelay={80}>
      <HoverCardTrigger asChild>{pill}</HoverCardTrigger>
      <HoverCardContent side="top" align="start" className="w-72">
        <SourcePreview itemId={source.itemId} />
      </HoverCardContent>
    </HoverCard>
  )
}

/**
 * Every record an answer rests on, behind one pill at its foot: "3 sources".
 * Each row previews on hover and opens on click.
 */
export function SourcesButton({
  sources,
  onRef,
}: {
  sources: NeoRef[]
  onRef: (ref: NeoRef) => void
}) {
  if (!sources.length) return null
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="flex h-7 items-center gap-1.5 rounded-md px-2 text-label-small text-subtle transition-colors outline-none hover:bg-hover hover:text-foreground focus-visible:shadow-focus-ring data-[state=open]:bg-hover data-[state=open]:text-foreground"
        >
          <FileText className="size-3.5" />
          {sources.length} source{sources.length === 1 ? "" : "s"}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 gap-0 p-1.5">
        <p className="px-2 pt-1 pb-1.5 text-body-small-strong text-muted-foreground">
          Records this answer used
        </p>
        <ul className="flex max-h-72 flex-col overflow-y-auto">
          {sources.map((s) => {
            const r = s.itemId ? recordOf(s.itemId) : undefined
            return (
              <li key={`${s.label}-${s.itemId || s.href}`}>
                <button
                  type="button"
                  onClick={() => onRef(r ? { ...s, href: r.href } : s)}
                  className="group flex w-full items-center gap-2.5 rounded-sm px-2 py-1.5 text-left outline-none hover:bg-hover focus-visible:bg-hover"
                >
                  <FileText className="size-3.5 flex-none text-subtle" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body-medium text-foreground">
                      {r?.party || s.label}
                    </span>
                    {r && (
                      <span className="block truncate font-mono text-body-small text-subtle">
                        {r.no}
                      </span>
                    )}
                  </span>
                  {r?.amount !== undefined ? (
                    <span className="text-body-small-strong text-foreground tabular-nums">
                      {money(r.amount)}
                    </span>
                  ) : (
                    <ArrowUpRight className="size-3.5 text-muted-foreground group-hover:text-foreground" />
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      </PopoverContent>
    </Popover>
  )
}
