import { findOption } from "@/lib/options"
import {
  progressOf,
  vendorName,
  type PurchaseOrder,
} from "@/lib/purchase-orders/orders"
import {
  orderRows,
  receiptSchema,
  vendorRows,
  type ReceiptRow,
} from "@/lib/purchase-orders/receipt"
import { nextGrnNumber } from "@/lib/purchase-orders/receipt-notes"
import { TOLERANCE } from "@/lib/purchase-orders/matching"
import { godowns, items as itemMasters } from "@/lib/purchase-voucher/masters"
import { TODAY } from "@/lib/purchases/bills"
import { settle, stores } from "../../bridge"
import {
  day,
  findVendor,
  has,
  hrefOf,
  parseDate,
  parseLines,
  poNoIn,
  qty,
} from "../../records"
import type { NeoTask } from "../../types"
import {
  allowed,
  decide,
  poLink,
  poStatusText,
  receivable,
  whichOrder,
} from "../shared"

const num = (value: unknown) => Number(value) || 0

/** "500 kg rejected, damaged drums", "rejected 2 cylinders as leaking". */
function rejectionIn(text: string) {
  const m =
    /([\d][\d,]*(?:\.\d+)?)\s*(?:kg|kgs|nos|pcs|cans|boxes|cylinders|tonnes?|t)?\s*(?:were |was )?(?:rejected|returned|damaged|short)\b(?:\s*(?:because|as|due to|[—–:-])\s*([^.,;]+))?/i.exec(
      text
    ) ||
    /\b(?:rejected|returned)\s*([\d][\d,]*(?:\.\d+)?)\s*(?:kg|kgs|nos|pcs|cans|boxes|cylinders|tonnes?|t)?(?:\s*(?:because|as|due to|[—–:-])\s*([^.,;]+))?/i.exec(
      text
    )
  if (!m) return undefined
  let n = num(m[1].replace(/,/g, ""))
  if (/\b(tonnes?|t)\b/i.test(m[0])) n *= 1000
  const reason = m[2]?.trim()
  return {
    qty: n,
    reason: reason
      ? reason.charAt(0).toUpperCase() + reason.slice(1)
      : undefined,
  }
}

/**
 * "Record receipt for PO 43", "20 tonnes crude palm came in from Gokul,
 * 500 kg rejected, damaged", "received everything on PO 41, challan
 * DC/882".
 */
export const grnRecord: NeoTask = {
  id: "grn-record",
  title: "Record a receipt note",
  match: (p) => {
    if (
      has(p, /\b(not billed|unbilled|to bill|what'?s received|which|status)\b/i)
    )
      return 0
    if (has(p, /\bsync\b/i)) return 0
    if (
      has(
        p,
        /\b(record|log|enter|create|make|add|book)\b.*\b(receipt|grn|goods received|goods in)\b/i
      )
    )
      return 70
    if (
      has(
        p,
        /\b(received|came in|arrived|got delivered|delivered to us|unloaded)\b/i
      )
    )
      return 60
    return 0
  },
  run: async (api) => {
    if (!(await allowed(api, "grn.edit", "record receipt notes")))
      return "Not allowed"
    const s = stores()
    const vendor = findVendor(api.prompt)
    const parsed = parseLines(api.prompt)
    const rejection = rejectionIn(api.prompt)

    // One order: named, on screen, or the only one that fits. A vendor and
    // items without an order: their open lines across orders, oldest first.
    let po: PurchaseOrder | undefined
    let rows: ReceiptRow[] = []
    const acrossOrders =
      !poNoIn(api.prompt) &&
      api.context.itemKind !== "po" &&
      !!vendor &&
      parsed.some((l) => l.qty)
    if (acrossOrders) {
      rows = vendorRows(s.orders.orders, s.orders.links, vendor!.value)
      if (!rows.length) {
        await api.say(`Nothing is still to arrive from ${vendor!.label}.`)
        return "Nothing to receive"
      }
    } else {
      po = await whichOrder(api, {
        fits: receivable,
        none: "No open orders are waiting for goods",
        question: "Which order did the goods come in against?",
      })
      if (!po) return "No order"
      if (!receivable(po)) {
        await api.say(
          po.state === "on-hold"
            ? `${po.poNo} is on hold, so nothing can be received against it. Take it off hold first.`
            : `${po.poNo} is ${poStatusText(po)}; there's nothing left to receive on it.`,
          [poLink(po)]
        )
        if (po.state === "on-hold") api.suggest([`Take ${po.poNo} off hold`])
        return "Can't receive"
      }
      rows = orderRows(po, s.orders.links)
    }
    const vendorId = po?.vendorId ?? vendor!.value
    const read = await api.step(
      po ? `${po.poNo}` : `${vendorName(vendorId)}'s open orders`,
      undefined,
      "read"
    )
    read(
      po
        ? `${po.poNo} · ${rows.filter((r) => r.toArrive > 0).length} line${rows.length === 1 ? "" : "s"} still to arrive`
        : `${rows.length} open lines across ${new Set(rows.map((r) => r.po.id)).size} orders`
    )

    // Accepted per row: what the request says, else (one order) what's
    // still to arrive, as the receipt screen starts.
    const accepted = rows.map(() => 0)
    const rejected = rows.map(() => 0)
    if (parsed.some((l) => l.qty)) {
      parsed.forEach((l) => {
        let left = l.qty ?? 0
        rows.forEach((row, i) => {
          if (row.itemId !== l.item.value || left <= 0) return
          const take = acrossOrders ? Math.min(left, row.toArrive) : left
          accepted[i] += take
          left -= take
        })
        // More than every open line: the rest goes on the last one.
        if (left > 0) {
          const last = rows.map((r) => r.itemId).lastIndexOf(l.item.value)
          if (last >= 0) accepted[last] += left
        }
      })
      const unknown = parsed.filter(
        (l) => !rows.some((r) => r.itemId === l.item.value)
      )
      if (unknown.length) {
        await api.say(
          `${unknown.map((l) => l.item.label).join(", ")} ${unknown.length === 1 ? "isn't" : "aren't"} on ${po ? po.poNo : `${vendorName(vendorId)}'s open orders`}. Record ${unknown.length === 1 ? "it" : "them"} against the right order, or raise one first.`
        )
        if (!accepted.some(Boolean)) return "Item not on the order"
      }
    } else if (po) {
      // "Received 20,000 kg" on a one-line order.
      const bare =
        /\b(?:received|got|came in|arrived)\D{0,12}([\d][\d,]*(?:\.\d+)?)\s*(kg|tonnes?|t|mt|nos)?\b/i.exec(
          api.prompt
        )
      if (bare && rows.length === 1) {
        let n = num(bare[1].replace(/,/g, ""))
        if (bare[2] && /^(tonnes?|t|mt)$/i.test(bare[2])) n *= 1000
        accepted[0] = n
      } else rows.forEach((row, i) => (accepted[i] = row.toArrive))
    }
    // Rejected goods: on the line the request names, or the only line.
    if (rejection) {
      const at = accepted.findIndex((a) => a > 0)
      if (at >= 0) {
        rejected[at] = rejection.qty
        // "40,000 came in, 500 rejected": the rejected part isn't accepted.
        if (accepted[at] >= rows[at].toArrive && accepted[at] > rejection.qty)
          accepted[at] -= rejection.qty
      }
    }
    const counted = rows
      .map((row, i) => ({ row, accepted: accepted[i], rejected: rejected[i] }))
      .filter((r) => r.accepted > 0 || r.rejected > 0)
    if (!counted.length) {
      await api.say(
        "I couldn't tell what came in. Say the item and quantity, e.g. “20 tonnes crude palm came in on PO 43”."
      )
      return "Nothing counted"
    }

    // What the request settles, and what's left to ask.
    const date = parseDate(api.prompt) ?? TODAY
    const challan =
      /\bchallan\s*(?:no\.?|number|#)?\s*([A-Z0-9][A-Z0-9/-]*)/i.exec(
        api.prompt
      )?.[1]
    const vehicle =
      /\b(?:vehicle|truck|lorry|tanker)\s*(?:no\.?|number|#)?\s*([A-Z]{2}\s?\d{1,2}\s?[A-Z]{0,3}\s?\d{3,4})/i.exec(
        api.prompt
      )?.[1]
    const godownId =
      po?.order.deliverToId ?? counted[0].row.po.order.deliverToId ?? ""
    for (const c of counted) {
      const master = findOption(itemMasters, c.row.itemId)
      const over = Math.max(0, c.row.received + c.accepted - c.row.ordered)
      if (over)
        await api.think(
          `${master?.label}: ${qty(over, master?.unit)} more than ordered on ${c.row.po.poNo}, ${over / c.row.ordered <= TOLERANCE.qty + 1e-9 ? "inside" : "past"} the ${TOLERANCE.qty * 100}% allowance. It's allowed; it shows on the order.`
        )
    }
    if (date > TODAY) {
      await api.say(
        `Goods can't be received in the future: ${day(date)} is after today.`
      )
      return "Future date"
    }
    const items: Parameters<typeof decide>[2] = [
      {
        id: "date",
        question: "Received on",
        options: [{ id: "d", label: day(date) }],
        recommended: "d",
        settled: date === TODAY ? "today" : "as you said",
      },
      {
        id: "godown",
        question: "Godown",
        options: [
          { id: godownId, label: findOption(godowns, godownId)?.label ?? "" },
        ],
        recommended: godownId,
        settled: "where the order delivers to",
      },
    ]
    if (rejection && !rejection.reason)
      items.push({
        id: "reason",
        header: "Rejected",
        question: `Why were ${qty(rejection.qty)} rejected?`,
        why: "Tally posts rejected goods as Rejections Out, with the reason.",
        options: [
          { id: "Damaged in transit", label: "Damaged in transit" },
          { id: "Failed the quality check", label: "Failed the quality check" },
          { id: "Wrong item or grade", label: "Wrong item or grade" },
        ],
        recommended: "",
        other: { fallback: "custom", placeholder: "The reason" },
      })
    let reason = rejection?.reason ?? ""
    if (items.some((i) => !i.settled)) {
      const answer = await decide(
        api,
        "Before I prepare the receipt note",
        items,
        [
          { id: "go", label: "Prepare the receipt note", primary: true },
          { id: "cancel", label: "Cancel" },
        ]
      )
      if (answer.choice !== "go") {
        await api.say("Stopped. Nothing was recorded.")
        return "Cancelled"
      }
      reason =
        answer.picks.reason === "custom"
          ? (answer.notes.reason ?? "")
          : answer.picks.reason
    }

    const form = {
      receiptNo: nextGrnNumber(s.orders.receipts),
      receiptDate: date,
      challanNo: challan ?? "",
      challanDate: undefined,
      vehicleNo: vehicle?.toUpperCase() ?? "",
      godownId,
      lines: counted.map((c) => ({
        accepted: c.accepted ? String(c.accepted) : "",
        rejected: c.rejected ? String(c.rejected) : "",
        reason: c.rejected ? reason : "",
      })),
      notes: "",
    }
    const valid = receiptSchema.safeParse(form)
    if (!valid.success) {
      await api.say(
        `I couldn't prepare the receipt note: ${valid.error.issues[0].message.toLowerCase()}.`
      )
      return "Invalid receipt"
    }
    const prep = await api.step(
      `Preparing ${form.receiptNo}`,
      undefined,
      "prepare"
    )
    prep(
      `${form.receiptNo} · ${counted.length} line${counted.length === 1 ? "" : "s"}`
    )
    const choice = await api.card(
      {
        kind: "receipt",
        draft: {
          vendorId,
          rows: counted.map((c) => ({
            poId: c.row.po.id,
            poNo: c.row.po.poNo,
            poLineId: c.row.poLineId,
            itemId: c.row.itemId,
            ordered: c.row.ordered,
            received: c.row.received,
          })),
          form: valid.data,
        },
      },
      [
        {
          id: "record",
          label: `Record ${form.receiptNo}`,
          primary: true,
          risk: "commit",
        },
        { id: "cancel", label: "Don't record" },
      ]
    )
    if (choice !== "record") {
      await api.say("Not recorded. Nothing was saved.")
      return "Not recorded"
    }
    const grn = stores().orders.receive(
      vendorId,
      counted.map((c) => ({
        po: c.row.po,
        poLineId: c.row.poLineId,
        itemId: c.row.itemId,
      })),
      valid.data
    )
    api.touch([grn.id])
    await settle()
    const orderNos = [...new Set(counted.map((c) => c.row.po.poNo))]
    const what = counted
      .map((c) => {
        const master = findOption(itemMasters, c.row.itemId)
        return `${qty(c.accepted, master?.unit)} ${master?.label} accepted${c.rejected ? `, ${qty(c.rejected, master?.unit)} rejected` : ""}`
      })
      .join("; ")
    const after = counted
      .map((c) => stores().orders.get(c.row.po.id))
      .filter(
        (o, i, all): o is PurchaseOrder =>
          !!o && all.findIndex((x) => x?.id === o.id) === i
      )
      .map(
        (o) =>
          `${o.poNo} is ${progressOf(o, stores().orders.links, "received").percent}% received`
      )
    await api.say(
      `Recorded **${grn.grnNo}** against ${orderNos.join(", ")}: ${what}. ${after.join("; ")}. It isn't in Tally yet.`,
      [{ label: `Open ${grn.grnNo}`, href: hrefOf.grn(grn.id) }]
    )
    api.show({ kind: "receipt", id: grn.id }, { open: false })
    api.suggest([`Sync ${grn.grnNo} to Tally`, `Status of ${orderNos[0]}`])
    return `Recorded ${grn.grnNo}`
  },
}
