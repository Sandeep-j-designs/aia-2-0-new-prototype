import type { DefaultValues } from "react-hook-form"
import { z } from "zod"

import { TODAY } from "@/lib/purchases/bills"
import type { LineLink } from "./links"
import { TOLERANCE } from "./matching"
import { lineQuantities, orderLines, type PurchaseOrder } from "./orders"

// A receipt note (GRN): what the godown counted in against an order. It's
// the buyer's own count, not the vendor's challan relabelled, so the two can
// differ; the challan no. is kept to trace it. Accepted quantities move the
// order's Received figure; rejected ones go back to the vendor.

const num = (value: unknown) => Number(value) || 0
const quantity = z
  .string()
  .trim()
  .refine((value) => value === "" || /^\d+(\.\d{1,3})?$/.test(value), {
    message: "Enter a number",
  })

export const receiptLineSchema = z.object({
  accepted: quantity,
  rejected: quantity,
  /** Why goods were turned back; needed once anything is rejected. */
  reason: z.string(),
})

export const receiptSchema = z
  .object({
    receiptNo: z.string().trim().min(1, "Enter the receipt no."),
    receiptDate: z.date({ error: "Select the receipt date" }),
    /** The vendor's delivery challan that came with the goods. */
    challanNo: z.string(),
    challanDate: z.date().optional(),
    vehicleNo: z.string(),
    godownId: z.string().min(1, "Select the godown"),
    lines: z.array(receiptLineSchema),
    notes: z.string(),
  })
  .superRefine((receipt, ctx) => {
    const issue = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: "custom", path, message })

    if (receipt.receiptDate > TODAY)
      issue(["receiptDate"], "Goods can't be received in the future")
    if (
      receipt.challanDate &&
      receipt.receiptDate &&
      receipt.challanDate > receipt.receiptDate
    )
      issue(["challanDate"], "The challan can't be dated after the receipt")

    const counted = receipt.lines.some(
      (line) => num(line.accepted) > 0 || num(line.rejected) > 0
    )
    if (!counted) issue(["lines"], "Enter what came in on at least one line")

    receipt.lines.forEach((line, index) => {
      if (num(line.rejected) > 0 && !line.reason.trim())
        issue(["lines", index, "reason"], "Say why it was rejected")
    })
  })

export type ReceiptForm = z.infer<typeof receiptSchema>

/**
 * One PO line on a receipt. A receipt from an order shows that order's
 * lines; one recorded by hand shows every open line the vendor has, across
 * orders (P2P PRD: one receipt note can cover several POs).
 */
export type ReceiptRow = {
  po: PurchaseOrder
  /** The line's place among the order's lines. */
  index: number
  poLineId: string
  itemId: string
  ordered: number
  received: number
  /** Ordered less received; a bill that came first doesn't count. */
  toArrive: number
}

function rowsOf(po: PurchaseOrder, links: LineLink[]): ReceiptRow[] {
  const quantities = lineQuantities(po, links)
  return orderLines(po.order).map((line, index) => ({
    po,
    index,
    poLineId: line.lineId ?? "",
    itemId: line.itemId,
    ordered: quantities[index].ordered,
    received: quantities[index].received,
    toArrive: Math.max(0, quantities[index].ordered - quantities[index].received),
  }))
}

/** Every line of one order: Record receipt from the PO. */
export const orderRows = rowsOf

/** The vendor's open lines still to arrive, across their open orders. */
export function vendorRows(
  orders: PurchaseOrder[],
  links: LineLink[],
  vendorId: string
): ReceiptRow[] {
  return orders
    .filter((po) => po.vendorId === vendorId && canReceive(po, links))
    .sort((a, b) => (a.poDate?.getTime() ?? 0) - (b.poDate?.getTime() ?? 0))
    .flatMap((po) => rowsOf(po, links).filter((row) => row.toArrive > 0))
}

/**
 * Lines start at what's still to arrive, all accepted, when the receipt is
 * for one order. Across several orders they start empty: nobody receives
 * every open line at once.
 */
export function emptyReceipt(
  rows: ReceiptRow[],
  receiptNo: string,
  { prefill, godownId = "" }: { prefill: boolean; godownId?: string }
): DefaultValues<ReceiptForm> {
  return {
    receiptNo,
    receiptDate: TODAY,
    challanNo: "",
    vehicleNo: "",
    godownId,
    lines: emptyLines(rows, prefill),
    notes: "",
  }
}

export const emptyLines = (rows: ReceiptRow[], prefill: boolean) =>
  rows.map((row) => ({
    accepted: prefill && row.toArrive > 0 ? String(row.toArrive) : "",
    rejected: "",
    reason: "",
  }))

/**
 * How far a line takes its PO line past what was ordered, and how bad:
 * amber within the quantity tolerance, red beyond it (PRD variance flags).
 * Over-receipt warns; it never blocks.
 */
export function overReceipt(row: ReceiptRow, accepted: string) {
  const over = Math.max(0, row.received + num(accepted) - row.ordered)
  if (!over) return null
  const ratio = row.ordered ? over / row.ordered : Infinity
  return { over, severity: ratio <= TOLERANCE.qty + 1e-9 ? "amber" : "red" } as const
}

export function receiptQuantities(receipt: ReceiptForm) {
  return {
    accepted: receipt.lines.map((line) => num(line.accepted)),
    rejected: receipt.lines.map((line) => num(line.rejected)),
  }
}

/** Lines that were counted, for the toast and the activity entry. */
export function receivedLineCount(receipt: ReceiptForm) {
  return receipt.lines.filter((line) => num(line.accepted) > 0).length
}

/** Whether there's anything left to receive on an open order. */
export function canReceive(po: PurchaseOrder, links: LineLink[]) {
  return (
    po.state === "open" &&
    orderLines(po.order).length > 0 &&
    lineQuantities(po, links).some((q) => q.received < q.ordered)
  )
}
