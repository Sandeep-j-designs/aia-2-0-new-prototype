import { differenceInCalendarDays } from "date-fns"

import { findOption } from "@/lib/options"
import {
  checkBill,
  pairLines,
  worstSeverity,
} from "@/lib/purchase-orders/matching"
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
import type { PurchaseVoucher } from "@/lib/purchase-voucher/schema"
import { TODAY } from "@/lib/purchases/bills"
import { reviewState } from "@/lib/purchases/table"
import { salesItems } from "@/lib/sales-orders/masters"
import {
  customerName,
  isLate as soLate,
  lineQuantities as soQuantities,
  orderLines as soLines,
  progressOf as soProgress,
  statusOf as soStatusOf,
} from "@/lib/sales-orders/orders"
import { stores } from "../bridge"
import {
  billNoIn,
  day,
  findBill,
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
} from "../records"
import type { NeoRef, NeoTask } from "../types"
import {
  poLink,
  poStatusText,
  soLink,
  whichOrder,
  whichSalesOrder,
} from "./shared"

const ASKING =
  /\b(what|which|how|where|show|list|status|any|is|are|did|has|have|tell)\b/i
const SALES = /\b(sales|so\b|so\/|customer|dispatch|ship)/i

/** "What needs me today?": everything waiting on someone, in one table. */
export const today: NeoTask = {
  id: "today",
  title: "What needs me",
  match: (p) =>
    has(
      p,
      /\b(what needs me|needs (me|my attention)|what'?s pending|to-?do|today|summary|catch me up|where do things stand|morning)\b/i
    )
      ? 60
      : 0,
  run: async (api) => {
    const s = stores()
    const links = s.orders.links
    const read = await api.step(
      "Purchase orders, receipt notes, bills and sales orders",
      undefined,
      "read"
    )
    const drafts = s.orders.orders.filter((po) => po.state === "draft")
    const late = s.orders.orders.filter((po) => isLate(po, links))
    const toReceive = s.orders.orders.filter((po) => {
      const st = statusOf(po, links)
      return st === "to-receive" || st === "to-receive-and-bill"
    })
    const grnsToBill = s.orders.receipts.filter((g) => {
      const st = receiptStatus(g, links)
      return st === "to-bill" || st === "partly-billed"
    })
    const review = s.bills.bills.filter((b) => b.status === "review")
    const reviewRed = review.filter((b) => {
      const po = b.voucher.poNo
        ? s.orders.orders.find(
            (o) => o.poNo === b.voucher.poNo && o.vendorId === b.vendorId
          )
        : undefined
      if (!po) return false
      const voucher = b.voucher as Partial<PurchaseVoucher>
      return (
        worstSeverity(
          checkBill(po, links, voucher, pairLines(po, links, voucher), b.id)
        ) === "red"
      )
    })
    const duplicates = review.filter((b) => reviewState(b) === "duplicate")
    const failed = [
      ...s.orders.orders
        .filter((o) => o.syncStatus === "failed")
        .map((o) => o.poNo),
      ...s.orders.receipts
        .filter((g) => g.syncStatus === "failed")
        .map((g) => g.grnNo),
      ...s.sales.orders
        .filter((o) => o.syncStatus === "failed")
        .map((o) => o.soNo),
      ...s.bills.bills
        .filter((b) => b.status === "approved" && b.syncStatus === "failed")
        .map((b) => b.voucherNo),
    ]
    const unsynced =
      s.orders.orders.filter(
        (o) => o.state !== "draft" && o.syncStatus === "not-synced"
      ).length +
      s.orders.receipts.filter((g) => g.syncStatus === "not-synced").length +
      s.sales.orders.filter(
        (o) => o.state !== "draft" && o.syncStatus === "not-synced"
      ).length +
      s.bills.bills.filter(
        (b) => b.status === "approved" && b.syncStatus === "not-synced"
      ).length
    const soLateList = s.sales.orders.filter(soLate)
    read("Read every list")

    const rows: [string, number, string][] = [
      [
        "Bills waiting for review",
        review.length,
        review.length
          ? `${reviewRed.length ? `${plural(reviewRed.length, "has", "have")} red differences against the PO` : "None with red differences"}${duplicates.length ? `; ${plural(duplicates.length, "possible duplicate")}` : ""}`
          : "",
      ],
      [
        "Late purchase orders",
        late.length,
        late.length
          ? late
              .slice(0, 3)
              .map((po) => po.poNo)
              .join(", ")
          : "",
      ],
      [
        "Received, not billed",
        grnsToBill.length,
        grnsToBill.length
          ? `${plural(grnsToBill.length, "receipt note")} with goods in and no bill`
          : "",
      ],
      ["Orders still to receive", toReceive.length, ""],
      [
        "Draft purchase orders",
        drafts.length,
        drafts.map((po) => po.poNo).join(", "),
      ],
      ["Failed to sync", failed.length, failed.slice(0, 3).join(", ")],
      ["Not in Tally yet", unsynced, ""],
      [
        "Late sales orders",
        soLateList.length,
        soLateList
          .slice(0, 3)
          .map((so) => so.soNo)
          .join(", "),
      ],
    ]
    const table = [
      "| | Count | |",
      "|---|---:|---|",
      ...rows
        .filter(([, n]) => n > 0)
        .map(([what, n, note]) => `| ${what} | ${n} | ${note} |`),
    ].join("\n")
    await api.say(`Here's what's waiting at Shakunthalam today.\n\n${table}`)
    const next = [
      review.length ? "Match the bills waiting for review" : "",
      late.length ? "Which orders are late?" : "",
      grnsToBill.length ? "What's received but not billed?" : "",
      failed.length
        ? "Sync the failed ones again"
        : unsynced
          ? "Sync everything that isn't synced"
          : "",
      drafts.length ? `Raise ${drafts[0].poNo}` : "",
    ].filter(Boolean)
    api.suggest(next.slice(0, 4))
    return "Summary"
  },
}

/** "Which orders are late?", "anything overdue from Gokul?" */
export const late: NeoTask = {
  id: "late",
  title: "Late orders",
  match: (p) =>
    has(p, /\b(late|overdue|delayed|past due|behind)\b/i) &&
    !has(p, /\b(change|move)\b/i)
      ? 62
      : 0,
  run: async (api) => {
    const s = stores()
    if (SALES.test(api.prompt)) {
      const list = s.sales.orders.filter(soLate)
      if (!list.length) {
        await api.say(
          "No sales orders are late. Everything open ships on time or has already gone."
        )
        return "None late"
      }
      await api.say(
        `${plural(list.length, "sales order")} ${list.length === 1 ? "is" : "are"} past the ship-by date and not fully dispatched.\n\n| SO | Customer | Ship by | Days late | Dispatched |\n|---|---|---|---:|---:|\n${list
          .map(
            (so) =>
              `| ${so.soNo} | ${customerName(so.customerId)} | ${day(so.expectedDate)} | ${differenceInCalendarDays(TODAY, so.expectedDate!)} | ${soProgress(so, "dispatched").percent}% |`
          )
          .join("\n")}`
      )
      api.suggest(list.slice(0, 2).map((so) => `Status of ${so.soNo}`))
      return `${list.length} late`
    }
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
        (st === "to-bill" || st === "partly-billed") &&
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
          return left
            ? `${qty(left, master?.unit)} ${master?.label}`
            : ""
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

/** "Status of PO 41", "where's GRN 12", "how is SO 9 doing". */
export const status: NeoTask = {
  id: "status",
  title: "Where an order stands",
  match: (p, ctx) => {
    if (
      has(
        p,
        /\b(status|where|how is|how's|show|details|what'?s happening|progress|stand)\b/i
      ) &&
      (poNoIn(p) || soNoIn(p) || grnNoIn(p) || billNoIn(p) || ctx.itemId)
    )
      return 64
    return 0
  },
  run: async (api) => {
    const s = stores()
    const links = s.orders.links
    const grnNo = grnNoIn(api.prompt)
    const grn =
      findGrn(s.orders.receipts, grnNo) ??
      (api.context.itemKind === "grn" && api.context.itemId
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
    const billNo = billNoIn(api.prompt)
    if (billNo || api.context.itemKind === "bill") {
      const bill =
        findBill(s.bills.bills, billNo) ??
        (api.context.itemId ? s.bills.get(api.context.itemId) : undefined)
      if (!bill) {
        await api.say(`There's no ${billNo} in Purchases.`)
        return "None"
      }
      const po = links.find(
        (l) => l.from.docId === bill.id && l.to.kind === "po"
      )
      await api.say(
        `**${bill.voucherNo}** from ${vendorName(bill.vendorId)}, ${money(bill.amount)}. ${bill.status === "approved" ? `Approved${po ? `, linked to ${po.to.docNo}` : ", unordered"}. ${bill.syncStatus === "synced" ? "In Tally." : "Not in Tally yet."}` : "Waiting for review."}`,
        [{ label: `Open ${bill.voucherNo}`, href: hrefOf.bill(bill) }]
      )
      if (bill.status !== "approved")
        api.suggest([`Match ${bill.voucherNo} to its PO`])
      return bill.voucherNo
    }
    if (soNoIn(api.prompt) || api.context.itemKind === "so") {
      const so = await whichSalesOrder(api, {
        none: "There are no sales orders",
      })
      if (!so) return "None"
      const q = soQuantities(so)
      await api.say(
        `**${so.soNo}** for ${customerName(so.customerId)}, ${money(so.amount)}, ship by ${day(so.expectedDate)}. ${soStatusOf(so) === "closed" ? "Fully dispatched and invoiced." : `${soProgress(so, "dispatched").percent}% dispatched, ${soProgress(so, "invoiced").percent}% invoiced.`}${soLate(so) ? " It's late." : ""}\n\n| Item | Ordered | Dispatched | Invoiced |\n|---|---:|---:|---:|\n${soLines(
          so.order
        )
          .map((l, i) => {
            const m = findOption(salesItems, l.itemId)
            return `| ${m?.label} | ${qty(q[i].ordered, m?.unit)} | ${qty(q[i].dispatched, m?.unit)} | ${qty(q[i].invoiced, m?.unit)} |`
          })
          .join("\n")}`,
        [soLink(so)]
      )
      api.show({ kind: "sales-order", id: so.id }, { open: false })
      return so.soNo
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
      `**${po.poNo}** for ${vendorName(po.vendorId)}, ${money(po.amount)}, delivery by ${day(po.expectedDate)}: ${poStatusText(po)}.${isLate(po, links) ? " It's late." : ""} ${isOpen(st) || st === "completed" ? `${progressOf(po, links, "received").percent}% received, ${progressOf(po, links, "billed").percent}% billed.` : ""}${po.state === "on-hold" && po.holdReason ? ` On hold: ${po.holdReason}.` : ""}\n\n| Item | Ordered | Received | Billed | Pending |\n|---|---:|---:|---:|---:|\n${orderLines(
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
      st === "to-receive" || st === "to-receive-and-bill"
        ? `Record receipt for ${po.poNo}`
        : "",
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
            ? st === "to-receive" || st === "to-receive-and-bill"
            : has(api.prompt, /\bto bill\b/i)
              ? st === "to-bill"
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

/** "What can you do?" */
export const help: NeoTask = {
  id: "help",
  title: "What Neo can do",
  match: (p) =>
    has(p, /\b(what can you do|help|how do i|what do you do|capabilities)\b/i)
      ? 50
      : 0,
  run: async (api) => {
    await api.say(
      [
        "Here's what I can do in purchase and sales orders. I prepare each one; nothing is raised, recorded, approved or synced without your click.",
        "",
        "- **Purchase orders**: create one from plain words, raise a draft, change the quantity, rate or delivery date, duplicate, put on hold or take off hold, close short, cancel.",
        "- **Receipt notes**: record goods in against a PO, or across a vendor's POs, with rejected quantities and reasons.",
        "- **Bills**: match bills waiting for review to their POs, show the differences, and approve the ones you pick. Drop bill files here to upload them.",
        "- **Sales orders**: create, change, duplicate and cancel.",
        "- **Tally**: sync orders, receipt notes and bills.",
        "- **Questions**: what needs you, what's late, what's received but not billed, where an order stands.",
      ].join("\n")
    )
    api.suggest([
      "What needs me today?",
      "Order 40 tonnes crude palm from Gokul by 5 Dec",
    ])
    return "Help"
  },
}
