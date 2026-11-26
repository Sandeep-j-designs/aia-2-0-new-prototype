// Receipt notes (GRN): the godown's own count of what came in, a document of
// its own (P2P PRD, "GRN"). One receipt note can cover lines from several
// POs; its accepted quantities link to PO lines (lib/purchase-orders/links).
// DEV: GET /receipt-notes returns this shape.

import type { Editor, SyncStatus } from "@/lib/purchases/bills"
import { linkedInto, linksFrom, type LineLink } from "./links"

export type ReceiptLine = {
  lineId: string
  itemId: string
  /** What arrived: accepted plus rejected. */
  received: number
  /** Taken into stock; this is what links to the PO line. */
  accepted: number
  /** Turned back (Tally: Rejections Out on the same tracking no.). */
  rejected: number
  reason?: string
}

export type ReceiptEvent = { at: Date; by: Editor; text: string }

export type ReceiptNote = {
  id: string
  grnNo: string
  date: Date
  vendorId: string
  /** Where it came in (the PRD's warehouse; Tally's godown). */
  godownId: string
  challanNo?: string
  challanDate?: Date
  vehicleNo?: string
  notes?: string
  lines: ReceiptLine[]
  recordedBy: Editor
  syncStatus: SyncStatus
  syncError?: string
  /** Revision no., from day one (PRD data model). */
  rev: number
  history: ReceiptEvent[]
}

/** PRD fulfilment status for a receipt note. */
export type ReceiptStatus =
  | "awaiting-bill"
  | "partly-billed"
  | "billed"
  | "returned"

/** Per line: accepted, and how much of it bills have covered. */
export function receiptLineBilling(grn: ReceiptNote, links: LineLink[]) {
  return grn.lines.map((line) => ({
    accepted: line.accepted,
    billed: linkedInto(links, { docId: grn.id, lineId: line.lineId }, "bill"),
  }))
}

export function receiptStatus(
  grn: ReceiptNote,
  links: LineLink[]
): ReceiptStatus {
  const accepted = grn.lines.reduce((total, line) => total + line.accepted, 0)
  // Everything that came in went back: nothing to bill.
  if (accepted === 0) return "returned"
  const billing = receiptLineBilling(grn, links)
  if (billing.every((line) => line.billed >= line.accepted)) return "billed"
  return billing.some((line) => line.billed > 0) ? "partly-billed" : "awaiting-bill"
}

/** The POs this receipt note was received against, by number. */
export function receiptOrders(grn: ReceiptNote, links: LineLink[]) {
  const seen = new Map<string, string>()
  linksFrom(links, grn.id)
    .filter((link) => link.to.kind === "po")
    .forEach((link) => seen.set(link.to.docId, link.to.docNo))
  return [...seen].map(([id, no]) => ({ id, no }))
}

/** The PO line a receipt line was received against, if any. */
export function receiptLineOrder(
  grn: ReceiptNote,
  lineId: string,
  links: LineLink[]
) {
  return links.find(
    (link) =>
      link.from.docId === grn.id &&
      link.from.lineId === lineId &&
      link.to.kind === "po"
  )?.to
}

export const grnId = (grnNo: string) =>
  grnNo.toLowerCase().replace(/\//g, "-")

export const grnNumber = (n: number) =>
  `GRN/26-27/${String(n).padStart(4, "0")}`

/** One series across every receipt note, like Tally's Receipt Note numbering. */
export function nextGrnNumber(receipts: ReceiptNote[]) {
  const highest = receipts.reduce((max, grn) => {
    const n = Number(grn.grnNo.split("/").at(-1))
    return Number.isFinite(n) ? Math.max(max, n) : max
  }, 0)
  return grnNumber(highest + 1)
}
