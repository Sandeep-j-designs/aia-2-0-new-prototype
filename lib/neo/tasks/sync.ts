import { vendorName } from "@/lib/purchase-orders/orders"
import { customerName } from "@/lib/sales-orders/orders"
import { settle, stores } from "../bridge"
import {
  billNoIn,
  findBill,
  findGrn,
  findPo,
  findSo,
  grnNoIn,
  has,
  hrefOf,
  plural,
  poNoIn,
  soNoIn,
} from "../records"
import type { NeoRef, NeoTask } from "../types"
import { allowed } from "./shared"

type Doc = {
  kind: "po" | "grn" | "so" | "bill"
  id: string
  no: string
  party: string
  href: string
}

const KIND: Record<Doc["kind"], string> = {
  po: "purchase order",
  grn: "receipt note",
  so: "sales order",
  bill: "bill",
}

/**
 * What a sync request covers: the documents it names, the one on screen,
 * or everything of a kind that isn't in Tally yet. Drafts never go.
 */
function documentsFor(
  prompt: string,
  itemId?: string,
  itemKind?: string
): Doc[] {
  const s = stores()
  const due = (status: string) => status === "not-synced" || status === "failed"
  const po = findPo(s.orders.orders, poNoIn(prompt))
  const grn = findGrn(s.orders.receipts, grnNoIn(prompt))
  const so = findSo(s.sales.orders, soNoIn(prompt))
  const bill = findBill(s.bills.bills, billNoIn(prompt))
  const named: Doc[] = [
    ...(po
      ? [
          {
            kind: "po" as const,
            id: po.id,
            no: po.poNo,
            party: vendorName(po.vendorId),
            href: hrefOf.po(po.id),
          },
        ]
      : []),
    ...(grn
      ? [
          {
            kind: "grn" as const,
            id: grn.id,
            no: grn.grnNo,
            party: vendorName(grn.vendorId),
            href: hrefOf.grn(grn.id),
          },
        ]
      : []),
    ...(so
      ? [
          {
            kind: "so" as const,
            id: so.id,
            no: so.soNo,
            party: customerName(so.customerId),
            href: hrefOf.so(so.id),
          },
        ]
      : []),
    ...(bill
      ? [
          {
            kind: "bill" as const,
            id: bill.id,
            no: bill.voucherNo,
            party: vendorName(bill.vendorId),
            href: hrefOf.bill(bill),
          },
        ]
      : []),
  ]
  if (named.length) return named
  const all = has(
    prompt,
    /\b(everything|all|unsynced|isn'?t synced|not synced|pending|failed)\b/i
  )
  const kinds = {
    po: has(prompt, /\b(po|pos|purchase orders?)\b/i),
    grn: has(prompt, /\b(grns?|receipt notes?|receipts)\b/i),
    so: has(prompt, /\b(so|sos|sales orders?)\b/i),
    bill: has(prompt, /\b(bills?|purchases|vouchers?)\b/i),
  }
  const any = Object.values(kinds).some(Boolean)
  if (!all && !any && itemId) {
    if (itemKind === "po" && s.orders.get(itemId))
      return documentsFor(s.orders.get(itemId)!.poNo)
    if (itemKind === "grn" && s.orders.getReceipt(itemId))
      return documentsFor(s.orders.getReceipt(itemId)!.grnNo)
    if (itemKind === "so" && s.sales.get(itemId))
      return documentsFor(s.sales.get(itemId)!.soNo)
    if (itemKind === "bill" && s.bills.get(itemId)?.voucherNo)
      return documentsFor(`bill ${s.bills.get(itemId)!.voucherNo.slice(-4)}`)
  }
  const want = (k: keyof typeof kinds) => kinds[k] || (!any && all)
  const failedOnly = has(prompt, /\bfailed\b/i)
  const ok = (status: string) =>
    failedOnly ? status === "failed" : due(status)
  return [
    ...(want("po")
      ? s.orders.orders
          .filter((o) => o.state !== "draft" && ok(o.syncStatus))
          .map((o) => ({
            kind: "po" as const,
            id: o.id,
            no: o.poNo,
            party: vendorName(o.vendorId),
            href: hrefOf.po(o.id),
          }))
      : []),
    ...(want("grn")
      ? s.orders.receipts
          .filter((g) => ok(g.syncStatus))
          .map((g) => ({
            kind: "grn" as const,
            id: g.id,
            no: g.grnNo,
            party: vendorName(g.vendorId),
            href: hrefOf.grn(g.id),
          }))
      : []),
    ...(want("so")
      ? s.sales.orders
          .filter((o) => o.state !== "draft" && ok(o.syncStatus))
          .map((o) => ({
            kind: "so" as const,
            id: o.id,
            no: o.soNo,
            party: customerName(o.customerId),
            href: hrefOf.so(o.id),
          }))
      : []),
    ...(want("bill")
      ? s.bills.bills
          .filter((b) => b.status === "approved" && ok(b.syncStatus))
          .map((b) => ({
            kind: "bill" as const,
            id: b.id,
            no: b.voucherNo,
            party: vendorName(b.vendorId),
            href: hrefOf.bill(b),
          }))
      : []),
  ]
}

/** "Sync PO 43 to Tally", "sync everything that isn't synced". */
export const syncToTally: NeoTask = {
  id: "sync",
  title: "Sync to Tally",
  match: (p) =>
    has(p, /\b(sync|push|send|post)\b.*\b(tally|everything|all)?\b/i) &&
    has(p, /\b(sync|tally)\b/i)
      ? 68
      : 0,
  run: async (api) => {
    if (!(await allowed(api, "sync", "sync to Tally"))) return "Not allowed"
    const s = stores()
    const docs = documentsFor(
      api.prompt,
      api.context.itemId,
      api.context.itemKind
    )
    if (!docs.length) {
      await api.say("Everything is already in Tally. Nothing to sync.")
      return "Nothing to sync"
    }
    const drafts = docs.filter(
      (d) =>
        (d.kind === "po" && s.orders.get(d.id)?.state === "draft") ||
        (d.kind === "so" && s.sales.get(d.id)?.state === "draft")
    )
    if (drafts.length === docs.length) {
      await api.say(
        `${docs.map((d) => d.no).join(", ")} ${docs.length === 1 ? "is a draft" : "are drafts"}. Drafts don't go to Tally; raise ${docs.length === 1 ? "it" : "them"} first.`
      )
      api.suggest(docs.slice(0, 1).map((d) => `Raise ${d.no}`))
      return "Drafts only"
    }
    const sending = docs.filter((d) => !drafts.includes(d))
    const counts = (["po", "grn", "so", "bill"] as const)
      .map((k) => {
        const n = sending.filter((d) => d.kind === k).length
        return n ? plural(n, KIND[k]) : ""
      })
      .filter(Boolean)
    const table =
      sending.length > 1
        ? `\n\n| Document | Party |\n|---|---|\n${sending
            .slice(0, 12)
            .map((d) => `| ${d.no} | ${d.party} |`)
            .join(
              "\n"
            )}${sending.length > 12 ? `\n| … and ${sending.length - 12} more | |` : ""}`
        : ""
    await api.say(`Ready to send ${counts.join(", ")} to Tally.${table}`)
    const choice = await api.confirm([
      {
        id: "sync",
        label:
          sending.length === 1
            ? `Sync ${sending[0].no}`
            : `Sync all ${sending.length}`,
        primary: true,
        risk: "commit",
      },
      { id: "cancel", label: "Not now" },
    ])
    if (choice !== "sync") {
      await api.say("Nothing was sent to Tally.")
      return "Not synced"
    }
    const step = await api.step(
      `Sending ${plural(sending.length, "document")} to Tally`,
      undefined,
      "sync"
    )
    const ids = (k: Doc["kind"]) =>
      sending.filter((d) => d.kind === k).map((d) => d.id)
    const [po, grn, so, bills] = await Promise.all([
      ids("po").length ? s.orders.sync(ids("po")) : Promise.resolve([]),
      ids("grn").length
        ? s.orders.syncReceipts(ids("grn"))
        : Promise.resolve([]),
      ids("so").length ? s.sales.sync(ids("so")) : Promise.resolve([]),
      ids("bill").length
        ? s.bills.sync(ids("bill"))
        : Promise.resolve({ synced: [], failed: [] }),
    ])
    // The stores answer before their own state settles; read the reasons
    // once it has.
    await settle()
    const now = stores()
    const failed = [
      ...po.map((o) => ({
        no: o.poNo,
        why: now.orders.get(o.id)?.syncError,
        href: hrefOf.po(o.id),
      })),
      ...grn.map((g) => ({
        no: g.grnNo,
        why: now.orders.getReceipt(g.id)?.syncError,
        href: hrefOf.grn(g.id),
      })),
      ...so.map((o) => ({
        no: o.soNo,
        why: now.sales.get(o.id)?.syncError,
        href: hrefOf.so(o.id),
      })),
      ...("failed" in bills ? bills.failed : []).map((b) => ({
        no: b.voucherNo,
        why: now.bills.get(b.id)?.syncError,
        href: hrefOf.bill(b),
      })),
    ]
    api.touch(sending.map((d) => d.id))
    step(`Tally took ${sending.length - failed.length} of ${sending.length}`)
    const done = sending.length - failed.length
    const links: NeoRef[] = failed.map((f) => ({
      label: `Open ${f.no}`,
      href: f.href,
    }))
    await api.say(
      [
        done ? `Synced ${plural(done, "document")} to Tally.` : "",
        failed.length
          ? `${failed.length === 1 ? "One didn't go" : `${failed.length} didn't go`}:\n\n${failed.map((f) => `- **${f.no}**: ${f.why ?? "Tally refused it."}`).join("\n")}`
          : drafts.length
            ? `Left out ${drafts.map((d) => d.no).join(", ")}: drafts don't go to Tally.`
            : "",
      ]
        .filter(Boolean)
        .join(" "),
      links
    )
    return failed.length
      ? `${done} synced, ${failed.length} failed`
      : `${done} synced`
  },
}
