import {
  customerName,
  isLate,
  type SalesOrder,
} from "@/lib/sales-orders/orders"
import { stores } from "../../bridge"
import { findSo, hrefOf, soNoIn } from "../../records"
import type { NeoRecord, NeoRecordType, NeoSkill } from "../types"
import { soCancel, soCreate, soDuplicate, soEdit } from "./orders"
import { soLateOrders, soStatus } from "./questions"

const soRecord = (so: SalesOrder): NeoRecord => ({
  kind: "so",
  id: so.id,
  no: so.soNo,
  party: customerName(so.customerId),
  href: hrefOf.so(so.id),
  syncStatus: so.syncStatus,
  syncError: so.syncError,
  draft: so.state === "draft",
  syncable: so.state !== "draft",
})

const orders: NeoRecordType = {
  kind: "so",
  noun: ["sales order", "sales orders"],
  words: /\b(so|sos|sales orders?)\b/i,
  find: (prompt) => {
    const so = findSo(stores().sales.orders, soNoIn(prompt))
    return so && soRecord(so)
  },
  get: (id) => {
    const so = stores().sales.get(id)
    return so && soRecord(so)
  },
  all: () => stores().sales.orders.map(soRecord),
  sync: async (ids) => (await stores().sales.sync(ids)).map((so) => so.id),
}

/** Sales orders: what's promised to customers. */
export const salesOrdersSkill: NeoSkill = {
  id: "sales-orders",
  noun: "sales orders",
  help: [
    "**Sales orders**: create, change, duplicate and cancel; what's late and where one stands.",
  ],
  tasks: [soEdit, soDuplicate, soCancel, soCreate, soStatus, soLateOrders],
  records: [orders],
  attention: () => {
    const late = stores().sales.orders.filter(isLate)
    return [
      {
        id: "so-late",
        label: "Late sales orders",
        count: late.length,
        note: late
          .slice(0, 3)
          .map((so) => so.soNo)
          .join(", "),
        rank: 80,
      },
    ]
  },
  commands: [
    {
      cmd: "so",
      label: "Create a sales order",
      prompt: "Create a sales order for ",
    },
  ],
  suggest: (context) => {
    if (context.itemKind === "so" && context.itemId) {
      const so = stores().sales.get(context.itemId)
      if (!so) return undefined
      return [
        `Status of ${so.soNo}`,
        `Duplicate ${so.soNo}`,
        so.syncStatus === "synced"
          ? `Cancel ${so.soNo}`
          : `Sync ${so.soNo} to Tally`,
        "Which sales orders are late?",
      ]
    }
    if (!context.itemId && context.module === "sales-orders")
      return [
        "Which sales orders are late?",
        "Create a sales order for Britannia",
        "Sync everything that isn't synced",
        "What needs me today?",
      ]
    return undefined
  },
}
