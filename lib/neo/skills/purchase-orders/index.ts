import {
  checkBill,
  pairLines,
  worstSeverity,
} from "@/lib/purchase-orders/matching"
import {
  isLate,
  statusOf,
  vendorName,
  type PurchaseOrder,
} from "@/lib/purchase-orders/orders"
import {
  receiptStatus,
  type ReceiptNote,
} from "@/lib/purchase-orders/receipt-notes"
import type { PurchaseVoucher } from "@/lib/purchase-voucher/schema"
import { stores } from "../../bridge"
import { findGrn, findPo, grnNoIn, hrefOf, plural, poNoIn } from "../../records"
import type { NeoRecord, NeoRecordType, NeoSkill } from "../types"
import { billMatch } from "./bills"
import {
  poCancel,
  poCloseShort,
  poCreate,
  poDuplicate,
  poEdit,
  poHold,
  poRaiseDraft,
  poResume,
} from "./orders"
import { listOrders, poLate, poStatus, receivedNotBilled } from "./questions"
import { grnRecord } from "./receipts"

const poRecord = (po: PurchaseOrder): NeoRecord => ({
  kind: "po",
  id: po.id,
  no: po.poNo,
  party: vendorName(po.vendorId),
  href: hrefOf.po(po.id),
  syncStatus: po.syncStatus,
  syncError: po.syncError,
  draft: po.state === "draft",
  syncable: po.state !== "draft",
})

const grnRecord_ = (grn: ReceiptNote): NeoRecord => ({
  kind: "grn",
  id: grn.id,
  no: grn.grnNo,
  party: vendorName(grn.vendorId),
  href: hrefOf.grn(grn.id),
  syncStatus: grn.syncStatus,
  syncError: grn.syncError,
  syncable: true,
})

const orders: NeoRecordType = {
  kind: "po",
  noun: ["purchase order", "purchase orders"],
  words: /\b(po|pos|purchase orders?)\b/i,
  find: (prompt) => {
    const po = findPo(stores().orders.orders, poNoIn(prompt))
    return po && poRecord(po)
  },
  get: (id) => {
    const po = stores().orders.get(id)
    return po && poRecord(po)
  },
  all: () => stores().orders.orders.map(poRecord),
  sync: async (ids) => (await stores().orders.sync(ids)).map((po) => po.id),
}

const receipts: NeoRecordType = {
  kind: "grn",
  noun: ["receipt note", "receipt notes"],
  words: /\b(grns?|receipt notes?|receipts)\b/i,
  find: (prompt) => {
    const grn = findGrn(stores().orders.receipts, grnNoIn(prompt))
    return grn && grnRecord_(grn)
  },
  get: (id) => {
    const grn = stores().orders.getReceipt(id)
    return grn && grnRecord_(grn)
  },
  all: () => stores().orders.receipts.map(grnRecord_),
  sync: async (ids) =>
    (await stores().orders.syncReceipts(ids)).map((grn) => grn.id),
}

/** Bills held for review whose differences against their PO are red. */
function redBills() {
  const s = stores()
  const links = s.orders.links
  return s.bills.bills.filter((b) => {
    if (b.status !== "review" || !b.voucher.poNo) return false
    const po = s.orders.orders.find(
      (o) => o.poNo === b.voucher.poNo && o.vendorId === b.vendorId
    )
    if (!po) return false
    const voucher = b.voucher as Partial<PurchaseVoucher>
    return (
      worstSeverity(
        checkBill(po, links, voucher, pairLines(po, links, voucher), b.id)
      ) === "red"
    )
  })
}

/**
 * Purchase orders, the receipt notes against them, and bills matched to
 * both: the procure-to-pay chain.
 */
export const purchaseOrdersSkill: NeoSkill = {
  id: "purchase-orders",
  noun: "purchase orders, receipt notes, bills against their POs",
  help: [
    "**Purchase orders**: create one from plain words, raise a draft, change the quantity, rate or delivery date, duplicate, put on hold or take off hold, close short, cancel.",
    "**Receipt notes**: record goods in against a PO, or across a vendor's POs, with rejected quantities and reasons.",
    "**Bills against POs**: match bills waiting for review to their POs, show the differences, and approve the ones you pick.",
    "**Order questions**: what's late, what's received but not billed, where an order stands.",
  ],
  tasks: [
    poRaiseDraft,
    poCloseShort,
    receivedNotBilled,
    poResume,
    poHold,
    grnRecord,
    billMatch,
    poEdit,
    poDuplicate,
    poCancel,
    poCreate,
    poStatus,
    poLate,
    listOrders,
  ],
  records: [orders, receipts],
  attention: () => {
    const s = stores()
    const links = s.orders.links
    const late = s.orders.orders.filter((po) => isLate(po, links))
    const red = redBills()
    const toBill = s.orders.receipts.filter((g) => {
      const st = receiptStatus(g, links)
      return st === "awaiting-bill" || st === "partly-billed"
    })
    const toReceive = s.orders.orders.filter(
      (po) => statusOf(po, links) === "awaiting-goods"
    )
    const drafts = s.orders.orders.filter((po) => po.state === "draft")
    return [
      {
        id: "po-red-bills",
        label: "Bills with red differences against the PO",
        count: red.length,
        note: red.map((b) => b.voucherNo).join(", "),
        rank: 11,
        prompt: "Match the bills waiting for review",
      },
      {
        id: "po-late",
        label: "Late purchase orders",
        count: late.length,
        note: late
          .slice(0, 3)
          .map((po) => po.poNo)
          .join(", "),
        rank: 20,
        prompt: "Which orders are late?",
      },
      {
        id: "po-to-bill",
        label: "Received, not billed",
        count: toBill.length,
        note: toBill.length
          ? `${plural(toBill.length, "receipt note")} with goods in and no bill`
          : "",
        rank: 30,
        prompt: "What's received but not billed?",
      },
      {
        id: "po-to-receive",
        label: "Orders still to receive",
        count: toReceive.length,
        rank: 40,
      },
      {
        id: "po-drafts",
        label: "Draft purchase orders",
        count: drafts.length,
        note: drafts.map((po) => po.poNo).join(", "),
        rank: 50,
        prompt: drafts[0] && `Raise ${drafts[0].poNo}`,
      },
    ]
  },
  commands: [
    {
      cmd: "po",
      label: "Create a purchase order",
      prompt: "Create a purchase order for ",
    },
    {
      cmd: "receive",
      label: "Record a receipt",
      prompt: "Record receipt for ",
    },
    {
      cmd: "match",
      label: "Match bills to their POs",
      prompt: "Match the bills waiting for review",
    },
    { cmd: "late", label: "What's late", prompt: "Which orders are late?" },
    {
      cmd: "tobill",
      label: "Received, not billed",
      prompt: "What's received but not billed?",
    },
    { cmd: "status", label: "Order status", prompt: "Status of " },
  ],
  starters: [
    "Order 40 tonnes crude palm from Gokul by 5 Dec",
    "Record receipt for PO/26-27/0043",
    "Match the bills waiting for review",
  ],
  everyday: [
    "Which orders are late?",
    "Match the bills waiting for review",
    "Create a purchase order for Gokul",
  ],
  suggest: (context) => {
    const s = stores()
    if (context.itemKind === "po" && context.itemId) {
      const po = s.orders.get(context.itemId)
      if (!po) return undefined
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
    if (context.itemKind === "grn" && context.itemId) {
      const grn = s.orders.getReceipt(context.itemId)
      if (!grn) return undefined
      return [
        `Status of ${grn.grnNo}`,
        `Sync ${grn.grnNo} to Tally`,
        "What's received but not billed?",
        "Match the bills waiting for review",
      ]
    }
    if (context.itemId) return undefined
    if (context.module === "purchase-orders")
      return [
        "Which orders are late?",
        "Create a purchase order for Gokul",
        "Sync everything that isn't synced",
        "What needs me today?",
      ]
    if (context.module === "receipt-notes")
      return [
        "What's received but not billed?",
        "Record receipt for PO/26-27/0043",
        "Sync receipt notes to Tally",
        "What needs me today?",
      ]
    return undefined
  },
}
