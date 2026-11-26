import { differenceInCalendarDays } from "date-fns"

import { findOption } from "@/lib/options"
import {
  isLate,
  isOpen,
  lineQuantities,
  orderLines,
  progressOf,
  statusOf,
  vendorName,
} from "@/lib/purchase-orders/orders"
import {
  receiptLineBilling,
  receiptOrders,
  receiptStatus,
} from "@/lib/purchase-orders/receipt-notes"
import { items as itemMasters } from "@/lib/purchase-voucher/masters"
import { TODAY } from "@/lib/purchases/bills"
import { stores } from "../../bridge"
import {
  day,
  findGrn,
  findVendor,
  grnNoIn,
  has,
  hrefOf,
  money,
  plural,
  poNoIn,
  qty,
  soNoIn,
} from "../../records"
import type { NeoRef, NeoTask } from "../../types"
import { poLink, poStatusText, statusMatch, whichOrder } from "../shared"

const ASKING =
  /\b(what|which|how|where|show|list|status|any|is|are|did|has|have|tell)\b/i
const SALES = /\b(sales|so\b|so\/|customer|dispatch|ship)/i

/** "Which orders are late?", "anything overdue from Gokul?" */
export const poLate: NeoTask = {
  id: "late",
  title: "Late orders",
  match: (p) =>
    has(p, /\b(late|overdue|delayed|past due|behind)\b/i) &&
    !has(p, /\b(change|move)\b/i) &&
    !SALES.test(p)
      ? 62
      : 0,
  run: async (api) => {
    const s = stores()
    const vendor = findVendor(api.prompt)
    const list = s.orders.orders
      .filter(
        (po) =>
          isLate(po, s.orders.links) &&
          (!vendor || po.vendorId === vendor.value)
      )
      .sort(
        (a, b) =>
          (a.expectedDate?.getTime() ?? 0) - (b.expectedDate?.getTime() ?? 0)
      )
    if (!list.length) {
      await api.say(
        vendor
          ? `Nothing from ${vendor.label} is late.`
          : "No purchase orders are late. Everything open is due on or after today."
      )
      return "None late"
    }
    await api.say(
      `${plural(list.length, "order")} ${list.length === 1 ? "is" : "are"} past the delivery date with goods still to come.\n\n| PO | Vendor | Delivery by | Days late | Received |\n|---|---|---|---:|---:|\n${list
        .map(
          (po) =>
            `| ${po.poNo} | ${vendorName(po.vendorId)} | ${day(po.expectedDate)} | ${differenceInCalendarDays(TODAY, po.expectedDate!)} | ${progressOf(po, s.orders.links, "received").percent}% |`
        )
        .join("\n")}`
    )
    api.suggest([
      `Record receipt for ${list[0].poNo}`,
      `Put ${list[0].poNo} on hold`,
      ...(list[1] ? [`Status of ${list[1].poNo}`] : []),
    ])
    return `${list.length} late`
  },
}

/** "What's received but not billed?" (Tally's Purchase Bills Pending). */
export const receivedNotBilled: NeoTask = {
  id: "received-not-billed",
  title: "Received, not billed",
  match: (p) =>
    has(
      p,
      /\b(not (yet )?billed|unbilled|bills? pending|to bill|without (a )?bill|goods received.*bill|awaiting (a )?bill)\b/i
    )
      ? 66
      : 0,
  run: async (api) => {
    const s = stores()
    const links = s.orders.links
    const vendor = findVendor(api.prompt)
    const list = s.orders.receipts.filter((g) => {
      const st = receiptStatus(g, links)
      return (
        (st === "awaiting-bill" || st === "partly-billed") &&
        (!vendor || g.vendorId === vendor.value)
      )
    })
    if (!list.length) {
      await api.say(
        vendor
          ? `Every receipt from ${vendor.label} has been billed.`
          : "Every receipt note has its bill. Nothing is waiting."
      )
      return "None"
    }
    const rows = list.map((g) => {
      const billing = receiptLineBilling(g, links)
      const unbilled = g.lines
        .map((line, i) => {
          const master = findOption(itemMasters, line.itemId)
          const left = Math.max(0, line.accepted - (billing[i]?.billed ?? 0))
          return left ? `${qty(left, master?.unit)} ${master?.label}` : ""
        })
        .filter(Boolean)
        .join(", ")
      return `| ${g.grnNo} | ${vendorName(g.vendorId)} | ${receiptOrders(
        g,
        links
      )
        .map((o) => o.no)
        .join(", ")} | ${day(g.date)} | ${unbilled} |`
    })
    await api.say(
      `${plural(list.length, "receipt note")} ${list.length === 1 ? "has" : "have"} goods in and no bill for them yet.\n\n| GRN | Vendor | PO | Received | Not billed |\n|---|---|---|---|---|\n${rows.join("\n")}`
    )
    api.suggest([
      "Match the bills waiting for review",
      `Status of ${list[0].grnNo}`,
    ])
    return `${list.length} to bill`
  },
}

/** "Status of PO 41", "where's GRN 12": an order, or a receipt note. */
export const poStatus: NeoTask = {
  id: "status",
  title: "Where an order stands",
  match: (p, ctx) =>
    statusMatch(p, ctx, (t) => poNoIn(t) || grnNoIn(t), ["po", "grn"]),
  run: async (api) => {
    const s = stores()
    const links = s.orders.links
    const grnNo = grnNoIn(api.prompt)
    const grn =
      findGrn(s.orders.receipts, grnNo) ??
      (api.context.itemKind === "grn" &&
      api.context.itemId &&
      !poNoIn(api.prompt)
        ? s.orders.getReceipt(api.context.itemId)
        : undefined)
    if (grn || grnNo) {
      if (!grn) {
        await api.say(`There's no ${grnNo}.`)
        return "None"
      }
      const st = receiptStatus(grn, links)
      const orders = receiptOrders(grn, links)
      await api.say(
        `**${grn.grnNo}** from ${vendorName(grn.vendorId)}, received ${day(grn.date)} against ${orders.map((o) => o.no).join(", ")}. ${st === "billed" ? "Fully billed." : st === "partly-billed" ? "Partly billed." : st === "returned" ? "Everything was rejected and returned." : "No bill yet."} ${grn.syncStatus === "synced" ? "In Tally." : grn.syncStatus === "failed" ? `Sync failed: ${grn.syncError}` : "Not in Tally yet."}\n\n| Item | Accepted | Rejected |\n|---|---:|---:|\n${grn.lines
          .map((l) => {
            const m = findOption(itemMasters, l.itemId)
            return `| ${m?.label} | ${qty(l.accepted, m?.unit)} | ${l.rejected ? `${qty(l.rejected, m?.unit)} (${l.reason})` : "—"} |`
          })
          .join("\n")}`,
        [{ label: `Open ${grn.grnNo}`, href: hrefOf.grn(grn.id) }]
      )
      api.show({ kind: "receipt", id: grn.id }, { open: false })
      if (grn.syncStatus !== "synced")
        api.suggest([`Sync ${grn.grnNo} to Tally`])
      return grn.grnNo
    }
    const po = await whichOrder(api, { none: "There are no purchase orders" })
    if (!po) return "None"
    const q = lineQuantities(po, links)
    const st = statusOf(po, links)
    const recent = po.history
      .slice(0, 3)
      .map((e) => `- ${day(e.at)}: ${e.text}`)
      .join("\n")
    const refs: NeoRef[] = [poLink(po)]
    await api.say(
      `**${po.poNo}** for ${vendorName(po.vendorId)}, ${money(po.amount)}, delivery by ${day(po.expectedDate)}: ${poStatusText(po)}.${isLate(po, links) ? " It's late." : ""} ${isOpen(st) || st === "done" ? `${progressOf(po, links, "received").percent}% received, ${progressOf(po, links, "billed").percent}% billed.` : ""}${po.state === "on-hold" && po.holdReason ? ` On hold: ${po.holdReason}.` : ""}\n\n| Item | Ordered | Received | Billed | Pending |\n|---|---:|---:|---:|---:|\n${orderLines(
        po.order
      )
        .map((l, i) => {
          const m = findOption(itemMasters, l.itemId)
          return `| ${m?.label} | ${qty(q[i].ordered, m?.unit)} | ${qty(q[i].received, m?.unit)} | ${qty(q[i].billed, m?.unit)} | ${qty(q[i].pending, m?.unit)} |`
        })
        .join("\n")}${recent ? `\n\n**Latest**\n\n${recent}` : ""}`,
      refs
    )
    api.show({ kind: "order", id: po.id }, { open: false })
    const next = [
      st === "awaiting-goods" ? `Record receipt for ${po.poNo}` : "",
      po.syncStatus !== "synced" && po.state !== "draft"
        ? `Sync ${po.poNo} to Tally`
        : "",
      po.state === "draft" ? `Raise ${po.poNo}` : "",
    ].filter(Boolean)
    if (next.length) api.suggest(next)
    return po.poNo
  },
}

/** "Open orders with Gokul", "list the POs to receive". */
export const listOrders: NeoTask = {
  id: "list-orders",
  title: "List orders",
  match: (p) =>
    has(p, ASKING) &&
    has(p, /\b(orders?|pos)\b/i) &&
    !poNoIn(p) &&
    !soNoIn(p) &&
    has(
      p,
      /\b(open|with|from|for|list|all|to receive|pending|draft|on hold)\b/i
    )
      ? 45
      : 0,
  run: async (api) => {
    const s = stores()
    const links = s.orders.links
    const vendor = findVendor(api.prompt)
    const wants = (st: string) =>
      has(api.prompt, /\bdraft/i)
        ? st === "draft"
        : has(api.prompt, /\bon hold\b/i)
          ? st === "on-hold"
          : has(api.prompt, /\bto receive\b/i)
            ? st === "awaiting-goods"
            : has(api.prompt, /\bto bill\b/i)
              ? st === "awaiting-bill"
              : isOpen(st as never) || st === "on-hold"
    const list = s.orders.orders
      .filter(
        (po) =>
          (!vendor || po.vendorId === vendor.value) &&
          wants(statusOf(po, links))
      )
      .sort((a, b) => (b.poDate?.getTime() ?? 0) - (a.poDate?.getTime() ?? 0))
    if (!list.length) {
      await api.say(
        vendor ? `No matching orders with ${vendor.label}.` : "No orders match."
      )
      return "None"
    }
    await api.say(
      `${plural(list.length, "order")}${vendor ? ` with ${vendor.label}` : ""}.\n\n| PO | Vendor | Amount | Delivery by | Status |\n|---|---|---:|---|---|\n${list
        .slice(0, 15)
        .map(
          (po) =>
            `| ${po.poNo} | ${vendorName(po.vendorId)} | ${money(po.amount)} | ${day(po.expectedDate)} | ${poStatusText(po)} |`
        )
        .join("\n")}`,
      [{ label: "Open Purchase Orders", href: "/purchase-orders" }]
    )
    return `${list.length} orders`
  },
}
