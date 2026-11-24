import {
  resolveMatch,
  withMatch,
} from "@/components/purchase-orders/order-match-card"
import { worstSeverity } from "@/lib/purchase-orders/matching"
import { vendorName } from "@/lib/purchase-orders/orders"
import {
  purchaseVoucherSchema,
  type PurchaseVoucher,
} from "@/lib/purchase-voucher/schema"
import type { PurchaseBill } from "@/lib/purchases/bills"
import { reviewState } from "@/lib/purchases/table"
import { settle, stores } from "../bridge"
import { billNoIn, findBill, has, hrefOf, money, plural } from "../records"
import type { NeoOption, NeoTask, NeoTaskApi } from "../types"
import { allowed, decide } from "./shared"

const UNORDERED = "__unordered"
const LEAVE = "__leave"

/** Bills a run can approve: read, not held as duplicates. */
const ready = (bill: PurchaseBill) =>
  bill.status === "review" && reviewState(bill) === "ready"

/** How a bill stands against its order, in a few words. */
function standing(bill: PurchaseBill, orderId?: string) {
  const s = stores()
  const voucher = (
    orderId === undefined ? bill.voucher : { ...bill.voucher, orderId }
  ) as Partial<PurchaseVoucher>
  const match = resolveMatch(s.orders, voucher, bill.id)
  const worst = worstSeverity(match.checks)
  const flags = match.checks.flatMap((c) => c.flags)
  return { match, worst, flags }
}

/**
 * Matches bills waiting for review to their purchase orders and approves
 * the ones the person confirms. One question per bill; red differences
 * default to leaving the bill for review on screen. Flags never block.
 */
async function matchAndApprove(api: NeoTaskApi, bills: PurchaseBill[]) {
  if (!(await allowed(api, "purchase.edit", "approve purchase bills")))
    return "Not allowed"
  if (!(await allowed(api, "links.confirm", "link bills to orders")))
    return "Not allowed"

  const check = await api.step(
    `Matching ${plural(bills.length, "bill")} to purchase orders`,
    undefined,
    "match"
  )
  const rows = bills.map((bill) => {
    const { match, worst, flags } = standing(bill)
    const valid = purchaseVoucherSchema.safeParse(bill.voucher)
    return { bill, match, worst, flags, valid }
  })
  check(
    `${plural(rows.filter((r) => r.match.po).length, "bill")} matched an order, ${plural(rows.filter((r) => !r.match.po).length, "bill")} didn't`
  )

  // A table first: the whole queue at a glance.
  const table = [
    "| Bill | Vendor | Amount | Order | Check |",
    "|---|---|---:|---|---|",
    ...rows.map((r) => {
      const order = r.match.po
        ? r.match.how === "ref"
          ? `${r.match.po.poNo} (on the bill)`
          : r.match.po.poNo
        : r.match.suggestions[0]
          ? `${r.match.suggestions[0].po.poNo}?`
          : "None"
      const verdict = !r.valid.success
        ? "Needs fixing on screen"
        : r.worst === "red"
          ? `Red: ${r.flags.find((f) => f.severity === "red")?.text}`
          : r.worst === "amber"
            ? `Amber: ${r.flags[0]?.text}`
            : r.match.po
              ? "Matches"
              : "No order to check"
      return `| ${r.bill.voucherNo} | ${vendorName(r.bill.vendorId)} | ${money(r.bill.amount)} | ${order} | ${verdict} |`
    }),
  ].join("\n")
  await api.say(table)
  rows.forEach((r) =>
    api.show(
      { kind: "bill-match", billId: r.bill.id, orderId: r.match.po?.id ?? "" },
      { open: false }
    )
  )

  const askable = rows.filter((r) => r.valid.success)
  const broken = rows.filter((r) => !r.valid.success)
  if (!askable.length) {
    await api.say(
      `${broken.length === 1 ? "This bill needs" : "These bills need"} a field fixed on screen before ${broken.length === 1 ? "it" : "they"} can be approved.`,
      broken.map((r) => ({
        label: `Open ${r.bill.voucherNo}`,
        href: hrefOf.bill(r.bill),
      }))
    )
    return "Nothing to approve"
  }

  const { choice, picks, notes } = await decide(
    api,
    `Approve ${plural(askable.length, "bill")}`,
    askable.map((r) => {
      const options: NeoOption[] = []
      if (r.match.po)
        options.push({
          id: r.match.po.id,
          label: `Approve, linked to ${r.match.po.poNo}`,
          hint: r.flags.length
            ? r.flags.map((f) => f.text).join(" · ")
            : "Rates, quantities and GST match the order",
        })
      r.match.suggestions
        .filter((sg) => sg.po.id !== r.match.po?.id)
        .forEach((sg) => {
          const st = standing(r.bill, sg.po.id)
          options.push({
            id: sg.po.id,
            label: `Approve, linked to ${sg.po.poNo}`,
            hint: st.flags.length
              ? st.flags.map((f) => f.text).join(" · ")
              : `Carries ${plural(sg.items, "item")} on this bill`,
          })
        })
      options.push({
        id: UNORDERED,
        label: "Approve as unordered",
        hint: "No purchase order behind it",
      })
      options.push({ id: LEAVE, label: "Leave it for review on screen" })
      // Neo's pick: the order it matched, unless something is red. Nothing
      // on order carries its items: unordered. With only suggestions to go
      // on, it doesn't guess.
      const recommended =
        r.match.po && r.worst !== "red"
          ? r.match.po.id
          : r.worst === "red"
            ? LEAVE
            : !r.match.po && !r.match.suggestions.length
              ? UNORDERED
              : ""
      return {
        id: r.bill.id,
        header: r.bill.voucherNo.slice(-4),
        question: `${r.bill.voucherNo} · ${vendorName(r.bill.vendorId)} · ${money(r.bill.amount)}`,
        why:
          r.worst === "red"
            ? "Red is outside the allowance; it doesn't stop approval, but it's worth a look."
            : !r.match.po && r.match.suggestions.length
              ? "The bill quotes no PO number; these orders carry its items."
              : undefined,
        options,
        recommended,
        other: { fallback: LEAVE, placeholder: "A note; the bill stays for review" },
      }
    }),
    [
      {
        id: "approve",
        label: "Approve as picked",
        primary: true,
        risk: "commit",
      },
      { id: "cancel", label: "Cancel" },
    ]
  )
  void notes
  if (choice !== "approve") {
    await api.say(
      "Nothing was approved. The bills are still waiting for review."
    )
    return "Not approved"
  }

  const approved: string[] = []
  const left: PurchaseBill[] = [...broken.map((r) => r.bill)]
  for (const r of askable) {
    const pick = picks[r.bill.id]
    if (!pick || pick === LEAVE) {
      left.push(r.bill)
      continue
    }
    const now = stores()
    const voucher = {
      ...(r.valid.data as PurchaseVoucher),
      orderId: pick === UNORDERED ? "" : pick,
    }
    const match = resolveMatch(now.orders, voucher, r.bill.id)
    const linked = withMatch(voucher, match)
    const done = await api.step(
      `Approving ${r.bill.voucherNo}`,
      undefined,
      "write"
    )
    now.bills.approve(r.bill.id, linked)
    now.orders.linkBill(
      { id: r.bill.id, voucherNo: linked.voucherNo, date: linked.billDate },
      linked,
      linked.orderId ?? "",
      match.pairs
    )
    api.touch([r.bill.id])
    await settle()
    done(
      `Approved ${r.bill.voucherNo}${match.po ? `, linked to ${match.po.poNo}` : ", unordered"}`
    )
    approved.push(
      `${r.bill.voucherNo}${match.po ? ` → ${match.po.poNo}` : " (unordered)"}`
    )
  }
  await api.say(
    [
      approved.length
        ? `Approved ${plural(approved.length, "bill")}: ${approved.join(", ")}. ${approved.length === 1 ? "It's" : "They're"} ready to sync to Tally.`
        : "Nothing was approved.",
      left.length
        ? `${left.length === 1 ? "Left for you" : `${left.length} left for you`} on screen: ${left.map((b) => b.voucherNo).join(", ")}.`
        : "",
    ]
      .filter(Boolean)
      .join(" "),
    left.map((b) => ({ label: `Open ${b.voucherNo}`, href: hrefOf.bill(b) }))
  )
  if (approved.length) api.suggest(["Sync approved bills to Tally"])
  return `Approved ${approved.length}`
}

/** "Match the bills waiting for review", "match PUR/26-27/0421 to its PO". */
export const billMatch: NeoTask = {
  id: "bill-match",
  title: "Match bills to their orders",
  match: (p, ctx) => {
    if (has(p, /\bsync\b/i)) return 0
    if (
      has(
        p,
        /\b(match|link)\b.*\b(bills?|pur\b|to (its|their|the) (po|order))/i
      )
    )
      return 70
    if (has(p, /\b(approve|review)\b.*\b(bills?|purchases?)\b/i)) return 65
    if (has(p, /\bbills?\b.*\b(waiting|pending|to review|need(s)? review)\b/i))
      return 65
    if (billNoIn(p) && has(p, /\b(match|link|approve|po|order)\b/i)) return 65
    if (ctx.itemKind === "bill" && has(p, /\b(match|link|approve)\b/i))
      return 60
    return 0
  },
  run: async (api) => {
    const s = stores()
    const named = billNoIn(api.prompt)
    let bills: PurchaseBill[] = []
    if (named) {
      const bill = findBill(s.bills.bills, named)
      if (!bill) {
        await api.say(`There's no ${named} in Purchases.`)
        return "No bill"
      }
      bills = [bill]
    } else if (api.context.itemKind === "bill" && api.context.itemId) {
      const bill = s.bills.get(api.context.itemId)
      if (bill) bills = [bill]
    } else bills = s.bills.bills.filter(ready)
    if (!bills.length) {
      await api.say("No bills are waiting for review.")
      return "Nothing to review"
    }
    const one = bills.length === 1 ? bills[0] : undefined
    if (one && one.status === "approved") {
      const { match } = standing(one)
      await api.say(
        `${one.voucherNo} is already approved${match.po ? `, linked to ${match.po.poNo}` : ", as unordered"}.`,
        [{ label: `Open ${one.voucherNo}`, href: hrefOf.bill(one) }]
      )
      api.show(
        { kind: "bill-match", billId: one.id, orderId: match.po?.id ?? "" },
        { open: false }
      )
      return "Already approved"
    }
    if (one && one.duplicateOf) {
      await api.say(
        `${one.voucherNo} looks like a duplicate of ${one.duplicateOf} (same vendor, same supplier invoice ${one.invoiceNo}), so approval is held. Delete this copy, or correct the invoice no. on screen if it's a different bill.`,
        [{ label: `Open ${one.voucherNo}`, href: hrefOf.bill(one) }]
      )
      return "Held as duplicate"
    }
    if (one && !ready(one)) {
      await api.say(
        `${one.voucherNo || one.file?.name} is still being read. Ask me again in a moment.`
      )
      return "Not ready"
    }
    const held = !named
      ? s.bills.bills.filter((b) => b.status === "review" && b.duplicateOf)
      : []
    if (held.length)
      await api.think(
        `Leaving out ${held.map((b) => b.voucherNo).join(", ")}: held as ${held.length === 1 ? "a duplicate" : "duplicates"}.`
      )
    return matchAndApprove(api, bills)
  },
}

/** Bills dropped in the chat: uploaded to Purchases, read, then matched. */
export const billUpload: NeoTask = {
  id: "bill-upload",
  title: "Upload purchase bills",
  match: (_p, _ctx, attachments) => (attachments?.length ? 90 : 0),
  run: async (api) => {
    const s = stores()
    const files = api.attachments.map((a) => ({
      name: a.name,
      pages: 1,
      sizeKb: Math.max(1, Math.round((a.size ?? 120_000) / 1024)),
    }))
    const up = await api.step(
      `Uploading ${plural(files.length, "file")} to Purchases`,
      undefined,
      "upload"
    )
    const added = s.bills.upload(files)
    up(`Uploaded ${plural(files.length, "file")}`)
    api.touch(added.map((b) => b.id))
    const read = await api.step(
      `Reading ${plural(files.length, "bill")}`,
      undefined,
      "read"
    )
    // The prototype's reader takes 2.6s, plus a beat per extra file.
    await api.wait(2800 + (files.length - 1) * 900)
    await settle()
    const bills = added
      .map((b) => stores().bills.get(b.id))
      .filter((b): b is PurchaseBill => !!b)
    read(
      bills
        .map(
          (b) =>
            `${b.voucherNo} · ${vendorName(b.vendorId)} · ${money(b.amount)}`
        )
        .join("; ")
    )
    const readable = bills.filter(ready)
    if (!readable.length) {
      await api.say(
        "I couldn't read these yet. They're in Purchases › Needs review.",
        [{ label: "Open Needs review", href: "/purchases?tab=review" }]
      )
      return "Uploaded"
    }
    return matchAndApprove(api, readable)
  },
}
