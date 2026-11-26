import { differenceInCalendarDays } from "date-fns"

import { findOption } from "@/lib/options"
import { TODAY } from "@/lib/purchases/bills"
import { salesItems } from "@/lib/sales-orders/masters"
import {
  customerName,
  isLate as soLate,
  lineQuantities as soQuantities,
  orderLines as soLines,
  progressOf as soProgress,
  statusOf as soStatusOf,
} from "@/lib/sales-orders/orders"
import { stores } from "../../bridge"
import { day, has, money, plural, qty, soNoIn } from "../../records"
import type { NeoTask } from "../../types"
import { soLink, statusMatch, whichSalesOrder } from "../shared"

const SALES = /\b(sales|so\b|so\/|customer|dispatch|ship)/i

/** "Which sales orders are late?" */
export const soLateOrders: NeoTask = {
  id: "so-late",
  title: "Late sales orders",
  match: (p) =>
    has(p, /\b(late|overdue|delayed|past due|behind)\b/i) &&
    !has(p, /\b(change|move)\b/i) &&
    SALES.test(p)
      ? 62
      : 0,
  run: async (api) => {
    const s = stores()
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
  },
}

/** "Status of SO 9", "how is SO 9 doing". */
export const soStatus: NeoTask = {
  id: "so-status",
  title: "Where a sales order stands",
  match: (p, ctx) => statusMatch(p, ctx, soNoIn, ["so"]),
  run: async (api) => {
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
  },
}
