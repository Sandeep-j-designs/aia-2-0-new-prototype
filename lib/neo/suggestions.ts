import { stores } from "./bridge"
import type { NeoContext } from "./types"

/**
 * Neo's jobs: what the / menu offers, the home's starters and the panel's
 * numbered suggestions. Every one of them is something the prototype's
 * screens can already do; Neo does it from the chat.
 */
export type NeoCommand = { cmd: string; label: string; prompt: string }

export const NEO_COMMANDS: NeoCommand[] = [
  {
    cmd: "po",
    label: "Create a purchase order",
    prompt: "Create a purchase order for ",
  },
  { cmd: "receive", label: "Record a receipt", prompt: "Record receipt for " },
  {
    cmd: "match",
    label: "Match bills to their POs",
    prompt: "Match the bills waiting for review",
  },
  {
    cmd: "so",
    label: "Create a sales order",
    prompt: "Create a sales order for ",
  },
  { cmd: "late", label: "What's late", prompt: "Which orders are late?" },
  {
    cmd: "tobill",
    label: "Received, not billed",
    prompt: "What's received but not billed?",
  },
  {
    cmd: "sync",
    label: "Sync to Tally",
    prompt: "Sync everything that isn't synced",
  },
  { cmd: "status", label: "Order status", prompt: "Status of " },
  { cmd: "today", label: "What needs me", prompt: "What needs me today?" },
]

/** The home's starter prompts. */
export const HOME_PROMPTS = [
  "What needs me today?",
  "Order 40 tonnes crude palm from Gokul by 5 Dec",
  "Record receipt for PO/26-27/0043",
  "Match the bills waiting for review",
]

/**
 * What the docked panel offers when the chat is empty: about the record on
 * screen first, then the list's usual jobs.
 */
export function suggestionsFor(context: NeoContext): string[] {
  const s = stores()
  if (context.itemKind === "po" && context.itemId) {
    const po = s.orders.get(context.itemId)
    if (po) {
      if (po.state === "draft")
        return [
          `Raise ${po.poNo}`,
          `Status of ${po.poNo}`,
          `Duplicate ${po.poNo}`,
          "What needs me today?",
        ]
      if (po.state === "on-hold")
        return [
          `Take ${po.poNo} off hold`,
          `Status of ${po.poNo}`,
          `Close ${po.poNo} short`,
          "Which orders are late?",
        ]
      return [
        `Record receipt for ${po.poNo}`,
        `Status of ${po.poNo}`,
        `Put ${po.poNo} on hold`,
        po.syncStatus === "synced"
          ? `Duplicate ${po.poNo}`
          : `Sync ${po.poNo} to Tally`,
      ]
    }
  }
  if (context.itemKind === "so" && context.itemId) {
    const so = s.sales.get(context.itemId)
    if (so)
      return [
        `Status of ${so.soNo}`,
        `Duplicate ${so.soNo}`,
        so.syncStatus === "synced"
          ? `Cancel ${so.soNo}`
          : `Sync ${so.soNo} to Tally`,
        "Which sales orders are late?",
      ]
  }
  if (context.itemKind === "grn" && context.itemId) {
    const grn = s.orders.getReceipt(context.itemId)
    if (grn)
      return [
        `Status of ${grn.grnNo}`,
        `Sync ${grn.grnNo} to Tally`,
        "What's received but not billed?",
        "Match the bills waiting for review",
      ]
  }
  if (context.itemKind === "bill" && context.itemId) {
    const bill = s.bills.get(context.itemId)
    if (bill?.voucherNo)
      return [
        `Match ${bill.voucherNo} to its PO`,
        "Match the bills waiting for review",
        "What's received but not billed?",
        "What needs me today?",
      ]
  }
  switch (context.module) {
    case "purchase-orders":
      return [
        "Which orders are late?",
        "Create a purchase order for Gokul",
        "Sync everything that isn't synced",
        "What needs me today?",
      ]
    case "receipt-notes":
      return [
        "What's received but not billed?",
        "Record receipt for PO/26-27/0043",
        "Sync receipt notes to Tally",
        "What needs me today?",
      ]
    case "sales-orders":
      return [
        "Which sales orders are late?",
        "Create a sales order for Britannia",
        "Sync everything that isn't synced",
        "What needs me today?",
      ]
    case "purchases":
      return [
        "Match the bills waiting for review",
        "What's received but not billed?",
        "Which orders are late?",
        "What needs me today?",
      ]
    default:
      return [
        "What needs me today?",
        "Which orders are late?",
        "Match the bills waiting for review",
        "Create a purchase order for Gokul",
      ]
  }
}
