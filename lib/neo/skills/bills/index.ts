import { vendorName } from "@/lib/purchase-orders/orders"
import type { PurchaseBill } from "@/lib/purchases/bills"
import { reviewState } from "@/lib/purchases/table"
import { stores } from "../../bridge"
import { billNoIn, findBill, hrefOf, plural } from "../../records"
import type { NeoRecord, NeoRecordType, NeoSkill } from "../types"
import { billUpload } from "./upload"
import { billStatus } from "./questions"

const billRecord = (bill: PurchaseBill): NeoRecord => ({
  kind: "bill",
  id: bill.id,
  no: bill.voucherNo,
  party: vendorName(bill.vendorId),
  href: hrefOf.bill(bill),
  syncStatus: bill.syncStatus,
  syncError: bill.syncError,
  syncable: bill.status === "approved",
})

const bills: NeoRecordType = {
  kind: "bill",
  noun: ["bill", "bills"],
  words: /\b(bills?|purchases|vouchers?)\b/i,
  find: (prompt) => {
    const bill = findBill(stores().bills.bills, billNoIn(prompt))
    return bill && billRecord(bill)
  },
  get: (id) => {
    const bill = stores().bills.get(id)
    return bill && billRecord(bill)
  },
  all: () => stores().bills.bills.map(billRecord),
  sync: async (ids) => {
    const result = await stores().bills.sync(ids)
    return "failed" in result ? result.failed.map((b) => b.id) : []
  },
}

/** Purchase bills: uploads, review, where a bill stands. */
export const billsSkill: NeoSkill = {
  id: "bills",
  noun: "uploading bills",
  help: [
    "**Bills**: drop bill files here to upload them; I read them and line them up for review. Ask where any bill stands.",
  ],
  tasks: [billUpload, billStatus],
  records: [bills],
  attention: () => {
    const review = stores().bills.bills.filter((b) => b.status === "review")
    const duplicates = review.filter((b) => reviewState(b) === "duplicate")
    return [
      {
        id: "bills-review",
        label: "Bills waiting for review",
        count: review.length,
        note: duplicates.length
          ? plural(duplicates.length, "possible duplicate")
          : "",
        rank: 10,
        prompt: "Match the bills waiting for review",
      },
    ]
  },
  suggest: (context) => {
    if (context.itemKind === "bill" && context.itemId) {
      const bill = stores().bills.get(context.itemId)
      if (!bill?.voucherNo) return undefined
      return [
        `Match ${bill.voucherNo} to its PO`,
        "Match the bills waiting for review",
        "What's received but not billed?",
        "What needs me today?",
      ]
    }
    if (!context.itemId && context.module === "purchases")
      return [
        "Match the bills waiting for review",
        "What's received but not billed?",
        "Which orders are late?",
        "What needs me today?",
      ]
    return undefined
  },
}
