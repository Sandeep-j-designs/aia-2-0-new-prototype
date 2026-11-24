import { vendorName } from "@/lib/purchase-orders/orders"
import { orderTotals, statusOf } from "@/lib/purchase-orders/orders"
import {
  customerName,
  orderTotals as soTotals,
  statusOf as soStatusOf,
} from "@/lib/sales-orders/orders"
import { receiptStatus } from "@/lib/purchase-orders/receipt-notes"
import { stores } from "./bridge"
import { money, plural } from "./records"
import type { NeoCard } from "./types"

/**
 * Which of Neo's cards are documents, opened beside the chat rather than
 * drawn inside it (the chat apps' artifact pattern): an order to raise, a
 * receipt to record, a bill beside its PO. A decisions sheet stays in the
 * prompt box.
 */
export const opensInCanvas = (card?: NeoCard) =>
  card?.kind === "order" ||
  card?.kind === "sales-order" ||
  card?.kind === "receipt" ||
  card?.kind === "bill-match"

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
}

/** The tile's name and one-line summary for a document card. */
export const canvasTitle = (card: NeoCard): { title: string; meta: string } => {
  const s = stores()
  switch (card.kind) {
    case "order": {
      const po = card.id ? s.orders.get(card.id) : undefined
      if (po)
        return {
          title: po.poNo,
          meta: `${vendorName(po.vendorId)} · ${money(po.amount)} · ${STATUS[statusOf(po, s.orders.links)]}`,
        }
      const form = card.draft?.form
      if (!form) return { title: "Purchase order", meta: "" }
      return {
        title: card.draft?.baseId ? `${form.poNo}, changed` : `${form.poNo}`,
        meta: `${vendorName(form.vendorId ?? "")} · ${money(orderTotals(form).total)} · ${card.draft?.baseId ? "Changes to save" : "Not raised yet"}`,
      }
    }
    case "sales-order": {
      const so = card.id ? s.sales.get(card.id) : undefined
      if (so)
        return {
          title: so.soNo,
          meta: `${customerName(so.customerId)} · ${money(so.amount)} · ${STATUS[soStatusOf(so)]}`,
        }
      const form = card.draft?.form
      if (!form) return { title: "Sales order", meta: "" }
      return {
        title: card.draft?.baseId ? `${form.soNo}, changed` : `${form.soNo}`,
        meta: `${customerName(form.customerId ?? "")} · ${money(soTotals(form).total)} · ${card.draft?.baseId ? "Changes to save" : "Not raised yet"}`,
      }
    }
    case "receipt": {
      const grn = card.id ? s.orders.getReceipt(card.id) : undefined
      if (grn)
        return {
          title: grn.grnNo,
          meta: `${vendorName(grn.vendorId)} · ${plural(grn.lines.length, "line")} · ${STATUS[receiptStatus(grn, s.orders.links)]}`,
        }
      const draft = card.draft
      if (!draft) return { title: "Receipt note", meta: "" }
      const orders = [...new Set(draft.rows.map((r) => r.poNo))]
      return {
        title: draft.form.receiptNo,
        meta: `${vendorName(draft.vendorId)} · against ${orders.join(", ")} · Not recorded yet`,
      }
    }
    case "bill-match": {
      const bill = s.bills.get(card.billId)
      const po = card.orderId ? s.orders.get(card.orderId) : undefined
      return {
        title: `${bill?.voucherNo || "Bill"} ${po ? `against ${po.poNo}` : "· unordered"}`,
        meta: `${vendorName(bill?.vendorId ?? "")} · ${money(bill?.amount ?? 0)}${bill?.status === "approved" ? " · Approved" : " · To review"}`,
      }
    }
    default:
      return { title: "Document", meta: "" }
  }
}

/**
 * Which document a card is, so a second showing of the same one updates it
 * instead of adding another. A preview and the order it became are one
 * document.
 */
export const canvasKey = (card: NeoCard): string | null => {
  const s = stores()
  switch (card.kind) {
    case "order":
      return `po:${(card.id && s.orders.get(card.id)?.poNo) || card.draft?.form.poNo}`
    case "sales-order":
      return `so:${(card.id && s.sales.get(card.id)?.soNo) || card.draft?.form.soNo}`
    case "receipt":
      return `grn:${(card.id && s.orders.getReceipt(card.id)?.grnNo) || card.draft?.form.receiptNo}`
    case "bill-match":
      return `bill:${card.billId}`
    default:
      return null
  }
}

/** Whether the open canvas is this message's document (or a later showing). */
export const sameDoc = (
  messages: { id: string; card?: NeoCard }[],
  open: string | null | undefined,
  m: { id: string; card?: NeoCard }
) => {
  if (!open) return false
  if (open === m.id) return true
  const key = m.card && canvasKey(m.card)
  const other = messages.find((x) => x.id === open)?.card
  return !!key && !!other && canvasKey(other) === key
}
