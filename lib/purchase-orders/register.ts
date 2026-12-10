// The matching register: every PO line from ordered to billed, with the
// receipt notes and bills behind each figure (lib/purchase-orders/links).
// Purchase Orders' Matching view reads it. The tabs are the gaps, not the
// links: lines whose goods came in but aren't billed, bills with nothing
// received behind them, bills past what came in. A matched line is the one
// nobody needs to look at.
// DEV: GET /purchase-orders/matching returns RegisterOrder[].

import { orderLines, statusOf, type PurchaseOrder } from "./orders"
import { TOLERANCE } from "./matching"
import type { LineLink } from "./links"
import type { ReceiptNote } from "./receipt-notes"

export type TraceStep = {
  kind: "grn" | "bill"
  docId: string
  docNo: string
  qty: number
  /** Receipt notes: turned back on this line. */
  rejected?: number
  /** Bills: drawn straight off the PO, no receipt note. */
  direct?: boolean
}

export type TraceLine = {
  lineId: string
  itemId: string
  ordered: number
  received: number
  billed: number
  pending: number
  receipts: TraceStep[]
  bills: TraceStep[]
  /** Billed past what came in (or, with nothing in, past the order). */
  over?: { qty: number; of: number; severity: "amber" | "red" }
}

export function traceOrder(
  po: PurchaseOrder,
  links: LineLink[],
  receipts: ReceiptNote[]
): TraceLine[] {
  return orderLines(po.order).map((line) => {
    const lineId = line.lineId ?? ""
    const into = links.filter(
      (l) => l.to.docId === po.id && l.to.lineId === lineId
    )
    const sum = (steps: TraceStep[]) => steps.reduce((s, x) => s + x.qty, 0)
    const merge = (steps: TraceStep[]) => [
      ...steps
        .reduce((map, step) => {
          const seen = map.get(step.docId)
          if (seen) {
            seen.qty += step.qty
            seen.rejected =
              (seen.rejected ?? 0) + (step.rejected ?? 0) || undefined
            seen.direct = seen.direct && step.direct
          } else map.set(step.docId, { ...step })
          return map
        }, new Map<string, TraceStep>())
        .values(),
    ]
    const grnSteps = merge(
      into
        .filter((l) => l.from.kind === "grn")
        .map((l) => {
          const rejected =
            receipts
              .find((r) => r.id === l.from.docId)
              ?.lines.find((r) => r.lineId === l.from.lineId)?.rejected ?? 0
          return {
            kind: "grn" as const,
            docId: l.from.docId,
            docNo: l.from.docNo,
            qty: l.qty,
            rejected: rejected || undefined,
          }
        })
    )
    const billSteps = merge(
      into
        .filter((l) => l.from.kind === "bill")
        .map((l) => ({
          kind: "bill" as const,
          docId: l.from.docId,
          docNo: l.from.docNo,
          qty: l.qty,
          direct: !links.some(
            (g) =>
              g.from.docId === l.from.docId &&
              g.from.lineId === l.from.lineId &&
              g.to.kind === "grn"
          ),
        }))
    )
    const ordered = Number(line.qty) || 0
    const received = sum(grnSteps)
    const billed = sum(billSteps)
    const limit = received > 0 ? received : ordered
    const overBy = billed - limit
    return {
      lineId,
      itemId: line.itemId,
      ordered,
      received,
      billed,
      pending: Math.max(0, ordered - Math.max(received, billed)),
      receipts: grnSteps,
      bills: billSteps,
      over:
        overBy > 0
          ? {
              qty: overBy,
              of: limit,
              severity:
                limit > 0 && overBy / limit <= TOLERANCE.qty ? "amber" : "red",
            }
          : undefined,
    }
  })
}

// ---------------------------------------------------------------------------
// Register rows and tabs.

/** What a line is waiting on, most urgent first. */
export type LineState =
  | "over-billed"
  | "billed-not-received"
  | "awaiting-bill"
  | "awaiting-goods"
  | "closed"
  | "matched"

export type RegisterTab =
  | "all"
  | "awaiting-goods"
  | "awaiting-bill"
  | "billed-not-received"
  | "over-billed"

export const REGISTER_TABS: { value: RegisterTab; label: string }[] = [
  { value: "all", label: "All lines" },
  { value: "awaiting-goods", label: "Awaiting goods" },
  { value: "awaiting-bill", label: "Received, not billed" },
  { value: "billed-not-received", label: "Billed, not received" },
  { value: "over-billed", label: "Billed over received" },
]

export type RegisterLine = TraceLine & { state: LineState; tabs: RegisterTab[] }

export type RegisterOrder = { po: PurchaseOrder; lines: RegisterLine[] }

/** Raised orders and their lines; drafts haven't asked for anything yet. */
export function registerOrders(
  orders: PurchaseOrder[],
  links: LineLink[],
  receipts: ReceiptNote[]
): RegisterOrder[] {
  return orders
    .filter((po) => po.state !== "draft")
    .map((po) => {
      const open = po.state === "open" || po.state === "on-hold"
      const status = statusOf(po, links)
      return {
        po,
        lines: traceOrder(po, links, receipts).map((line) => {
          const tabs: RegisterTab[] = ["all"]
          if (open && line.received < line.ordered) tabs.push("awaiting-goods")
          if (line.received > line.billed) tabs.push("awaiting-bill")
          if (line.received === 0 && line.billed > 0)
            tabs.push("billed-not-received")
          if (line.over) tabs.push("over-billed")
          const state: LineState = line.over
            ? "over-billed"
            : tabs.includes("billed-not-received")
              ? "billed-not-received"
              : tabs.includes("awaiting-bill")
                ? "awaiting-bill"
                : tabs.includes("awaiting-goods")
                  ? "awaiting-goods"
                  : status === "short-closed" || status === "cancelled"
                    ? line.pending > 0
                      ? "closed"
                      : "matched"
                    : "matched"
          return { ...line, state, tabs }
        }),
      }
    })
}
