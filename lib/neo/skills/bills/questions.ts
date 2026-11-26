import { vendorName } from "@/lib/purchase-orders/orders"
import { stores } from "../../bridge"
import { billNoIn, findBill, hrefOf, money } from "../../records"
import type { NeoTask } from "../../types"
import { statusMatch } from "../shared"

/** "Status of bill PUR/0421". */
export const billStatus: NeoTask = {
  id: "bill-status",
  title: "Where a bill stands",
  match: (p, ctx) => statusMatch(p, ctx, billNoIn, ["bill"]),
  run: async (api) => {
    const s = stores()
    const links = s.orders.links
    const billNo = billNoIn(api.prompt)
    const bill =
      findBill(s.bills.bills, billNo) ??
      (api.context.itemId ? s.bills.get(api.context.itemId) : undefined)
    if (!bill) {
      await api.say(`There's no ${billNo} in Purchases.`)
      return "None"
    }
    const po = links.find((l) => l.from.docId === bill.id && l.to.kind === "po")
    await api.say(
      `**${bill.voucherNo}** from ${vendorName(bill.vendorId)}, ${money(bill.amount)}. ${bill.status === "approved" ? `Approved${po ? `, linked to ${po.to.docNo}` : ", unordered"}. ${bill.syncStatus === "synced" ? "In Tally." : "Not in Tally yet."}` : "Waiting for review."}`,
      [{ label: `Open ${bill.voucherNo}`, href: hrefOf.bill(bill) }]
    )
    if (bill.status !== "approved")
      api.suggest([`Match ${bill.voucherNo} to its PO`])
    return bill.voucherNo
  },
}
