import { addDays, differenceInCalendarDays } from "date-fns"
import type { DefaultValues } from "react-hook-form"

import { findOption } from "@/lib/options"
import {
  buildOrder,
  canCancel,
  canShortClose,
  editIssues,
  hasActivity,
  lineQuantities,
  nextPoNumber,
  orderLines,
  orderTotals,
  preClosed,
  vendorName,
  type PurchaseOrder,
} from "@/lib/purchase-orders/orders"
import {
  paymentTerms,
  purchaseOrderSchema,
  type PurchaseOrderForm,
} from "@/lib/purchase-orders/schema"
import {
  godowns,
  items as itemMasters,
  vendors,
} from "@/lib/purchase-voucher/masters"
import { itemAmount } from "@/lib/purchase-voucher/totals"
import { TODAY } from "@/lib/purchases/bills"
import { settle, stores } from "../../bridge"
import {
  dateAfter,
  day,
  findVendor,
  has,
  lastOrderFor,
  money,
  parseDate,
  parseLines,
  poNoIn,
  qty,
  type ParsedLine,
} from "../../records"
import type { NeoOption, NeoTask, NeoTaskApi } from "../../types"
import {
  allowed,
  decide,
  poLink,
  poStatusText,
  reasonIn,
  whichOrder,
} from "../shared"

const num = (value: unknown) => Number(value) || 0

const termLabel = (id?: string) =>
  paymentTerms.find((t) => t.value === id)?.label ?? id ?? ""

const SALES = /\b(sales order|so\b|so\/|customer|dispatch|ship)/i

/** Goods the vendor has supplied before, most recent first. */
function suppliedBy(vendorId: string) {
  const seen = new Map<string, { qty: number; rate: number; poNo: string }>()
  stores()
    .orders.orders.filter(
      (po) => po.vendorId === vendorId && po.state !== "draft"
    )
    .sort((a, b) => (b.poDate?.getTime() ?? 0) - (a.poDate?.getTime() ?? 0))
    .forEach((po) =>
      orderLines(po.order).forEach((line) => {
        if (!seen.has(line.itemId))
          seen.set(line.itemId, {
            qty: num(line.qty),
            rate: num(line.rate),
            poNo: po.poNo,
          })
      })
    )
  return seen
}

/** Raises it (or saves it as a draft) once the person says so. */
async function offerOrder(
  api: NeoTaskApi,
  form: DefaultValues<PurchaseOrderForm>,
  intro?: string
) {
  const s = stores()
  const parsed = purchaseOrderSchema.safeParse(form)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    await api.say(
      `I couldn't prepare a complete order: ${issue.message.toLowerCase()}. Nothing was saved.`
    )
    return "Couldn't prepare the order"
  }
  if (intro) await api.say(intro)
  const choice = await api.card({ kind: "order", draft: { doc: "po", form } }, [
    { id: "raise", label: `Raise ${form.poNo}`, primary: true, risk: "commit" },
    { id: "draft", label: "Save as draft", risk: "draft" },
    { id: "cancel", label: "Don't raise" },
  ])
  if (choice === "cancel") {
    await api.say("Not raised. Nothing was saved.")
    return "Not raised"
  }
  const state = choice === "raise" ? "open" : "draft"
  const po = s.orders.create(parsed.data, state)
  api.touch([po.id])
  api.onUndo(() => {
    const now = stores().orders.get(po.id)
    if (
      !now ||
      hasActivity(now, stores().orders.links) ||
      now.syncStatus === "synced"
    )
      return { reversed: [], skipped: [po.poNo] }
    stores().orders.remove([po.id])
    return { reversed: [po.poNo], skipped: [] }
  })
  await settle()
  const lines = orderLines(form)
  const what = lines
    .map(
      (l) =>
        `${qty(num(l.qty), findOption(itemMasters, l.itemId)?.unit)} ${findOption(itemMasters, l.itemId)?.label}`
    )
    .join(" and ")
  await api.say(
    state === "open"
      ? `Raised **${po.poNo}** for ${vendorName(po.vendorId)}: ${what}, **${money(po.amount)}**, delivery by ${day(po.expectedDate)}. It isn't in Tally yet.`
      : `Saved **${po.poNo}** as a draft for ${vendorName(po.vendorId)}: ${what}, ${money(po.amount)}. Drafts don't go to Tally.`,
    [poLink(po)]
  )
  api.show({ kind: "order", id: po.id }, { open: false })
  api.suggest(
    state === "open"
      ? [`Sync ${po.poNo} to Tally`, `Record receipt for ${po.poNo}`]
      : [`Raise ${po.poNo}`, `Status of ${po.poNo}`]
  )
  return state === "open" ? `Raised ${po.poNo}` : `Saved ${po.poNo} as a draft`
}

// ---------------------------------------------------------------------------

/** "Order 40 tonnes crude palm from Gokul by 5 Dec at 112". */
export const poCreate: NeoTask = {
  id: "po-create",
  title: "Create a purchase order",
  match: (p) => {
    if (SALES.test(p)) return 0
    if (has(p, /\b(duplicate|repeat|copy|re-?order|again)\b/i)) return 0
    if (poNoIn(p) && !has(p, /\bnew\b/i)) return 0
    if (
      has(
        p,
        /\b(create|raise|new|make|place|draft|prepare|issue)\b.*\b(po|purchase order|order)\b/i
      )
    )
      return 60
    if (has(p, /^(please\s+)?(order|buy|purchase)\b/i)) return 55
    if (
      findVendor(p) &&
      parseLines(p).length &&
      has(p, /\b(order|buy|purchase|need)\b/i)
    )
      return 50
    return 0
  },
  run: async (api) => {
    if (!(await allowed(api, "po.edit", "raise purchase orders")))
      return "Not allowed"
    const s = stores()
    const read = await api.step("Your request", undefined, "read")
    let vendor = findVendor(api.prompt)
    let lines: ParsedLine[] = parseLines(api.prompt)
    read(
      [
        vendor?.label,
        lines.length
          ? lines
              .map((l) =>
                l.qty
                  ? `${qty(l.qty, l.item.unit)} ${l.item.label}`
                  : l.item.label
              )
              .join(", ")
          : undefined,
      ]
        .filter(Boolean)
        .join(" · ") || "Your request"
    )

    // The vendor decides every other default, so it's settled first.
    if (!vendor) {
      const counts = new Map<string, number>()
      s.orders.orders.forEach((po) =>
        counts.set(po.vendorId, (counts.get(po.vendorId) ?? 0) + 1)
      )
      const top = vendors
        .filter((v) => counts.has(v.value))
        .sort((a, b) => (counts.get(b.value) ?? 0) - (counts.get(a.value) ?? 0))
        .slice(0, 5)
      const { choice, picks, notes } = await decide(
        api,
        "Before I prepare the order",
        [
          {
            id: "vendor",
            header: "Vendor",
            question: "Which vendor is this order for?",
            options: top.map((v) => ({
              id: v.value,
              label: v.label,
              hint: `${counts.get(v.value)} orders this year`,
            })),
            recommended: "",
            other: { fallback: "", placeholder: "The vendor's name" },
          },
        ],
        [
          { id: "go", label: "Next", primary: true },
          { id: "cancel", label: "Cancel" },
        ]
      )
      if (choice === "cancel") {
        await api.say("Stopped. Nothing was saved.")
        return "Cancelled"
      }
      vendor = picks.vendor
        ? vendors.find((v) => v.value === picks.vendor)
        : findVendor(notes.vendor ?? "")
      if (!vendor) {
        await api.say(
          `${notes.vendor ? `“${notes.vendor}” isn't` : "That isn't"} in your vendor masters. Add the vendor from the purchase order form, then ask me again.`
        )
        return "Unknown vendor"
      }
    }
    const v = vendor

    const lookup = await api.step(
      `Past orders with ${v.label}`,
      undefined,
      "lookup"
    )
    const supplied = suppliedBy(v.value)
    const last = lastOrderFor(s.orders.orders, v.value)
    lookup(
      last
        ? `Last order ${last.po.poNo}, ${day(last.po.poDate)}`
        : `No past orders with ${v.label}`
    )

    // What's still unknown becomes one sheet; what the books settle doesn't.
    const items: Parameters<typeof decide>[2] = []
    if (!lines.length) {
      const options: NeoOption[] = [...supplied.entries()]
        .slice(0, 4)
        .map(([itemId, x]) => {
          const master = findOption(itemMasters, itemId)!
          return {
            id: itemId,
            label: master.label,
            hint: `Last ordered ${qty(x.qty, master.unit)} at ${money(x.rate)}/${master.unit} on ${x.poNo}`,
          }
        })
      if (!options.length)
        itemMasters
          .slice(0, 4)
          .forEach((m) => options.push({ id: m.value, label: m.label }))
      items.push({
        id: "item",
        header: "Item",
        question: `What should I order from ${v.label.split(" ")[0]}?`,
        options,
        recommended: supplied.size ? options[0].id : "",
      })
    }
    const lineFor = (itemId: string) => supplied.get(itemId)
    // Lines named without a quantity, and the line still to be picked.
    const needQty = lines.filter((l) => !l.qty)
    needQty.forEach((l) => {
      const past = lineFor(l.item.value)
      items.push({
        id: `qty:${l.item.value}`,
        header: "Quantity",
        question: `How much ${l.item.label}?`,
        why: l.unitNote
          ? `I can't convert ${l.unitNote} to ${l.item.unit} without the oil's density.`
          : undefined,
        options: past
          ? [
              {
                id: String(past.qty),
                label: qty(past.qty, l.item.unit),
                hint: `Same as ${past.poNo}`,
              },
              {
                id: String(past.qty / 2),
                label: qty(past.qty / 2, l.item.unit),
                hint: "Half that",
              },
            ]
          : [],
        recommended: past ? String(past.qty) : "",
        other: { fallback: "", placeholder: `Quantity in ${l.item.unit}` },
      })
    })
    if (!lines.length)
      items.push({
        id: "qty:picked",
        header: "Quantity",
        question: "How much?",
        options: [...supplied.entries()].slice(0, 4).map(([itemId, x]) => ({
          id: `${itemId}=${x.qty}`,
          label: qty(x.qty, findOption(itemMasters, itemId)?.unit),
          hint: `Same as ${x.poNo}`,
        })),
        recommended: supplied.size
          ? `${[...supplied.keys()][0]}=${[...supplied.values()][0].qty}`
          : "",
        other: { fallback: "", placeholder: "Quantity" },
      })

    const leadDays = last?.lead ?? 10
    const date =
      dateAfter(api.prompt, /\b(by|deliver|delivery|arrive|before|on)\b/) ||
      parseDate(api.prompt)
    if (!date)
      items.push({
        id: "date",
        header: "Delivery",
        question: "When should it arrive?",
        options: [
          {
            id: String(leadDays),
            label: `${day(addDays(TODAY, leadDays))}, in ${leadDays} days`,
            hint: last?.lead
              ? `${v.label.split(" ")[0]} took ${leadDays} days on ${last.po.poNo}`
              : "A usual lead time",
          },
          { id: "7", label: `${day(addDays(TODAY, 7))}, in a week` },
          { id: "15", label: `${day(addDays(TODAY, 15))}, in 15 days` },
        ],
        recommended: String(leadDays),
        other: {
          fallback: String(leadDays),
          placeholder: "A date, e.g. 5 Dec",
        },
      })
    const terms = last?.terms ?? ""
    if (!terms)
      items.push({
        id: "terms",
        header: "Terms",
        question: "What payment terms?",
        options: paymentTerms
          .slice(1, 5)
          .map((t) => ({ id: t.value, label: t.label })),
        recommended: "net-30",
      })
    else
      items.push({
        id: "terms",
        question: "Payment terms",
        options: [{ id: terms, label: termLabel(terms) }],
        recommended: terms,
        settled: `as on ${last?.po.poNo}`,
      })
    const missingRate = lines.filter((l) => !l.rate && !lineFor(l.item.value))
    missingRate.forEach((l) =>
      items.push({
        id: `rate:${l.item.value}`,
        header: "Rate",
        question: `What rate for ${l.item.label}, per ${l.item.unit}?`,
        why: `${v.label.split(" ")[0]} hasn't supplied it before.`,
        options: [],
        recommended: "",
        other: { fallback: "", placeholder: `₹ per ${l.item.unit}` },
      })
    )

    let picks: Record<string, string> = {}
    let notes: Record<string, string> = {}
    if (items.some((i) => !i.settled)) {
      const answer = await decide(api, "Before I prepare the order", items, [
        { id: "go", label: "Prepare the order", primary: true },
        { id: "cancel", label: "Cancel" },
      ])
      if (answer.choice === "cancel") {
        await api.say("Stopped. Nothing was saved.")
        return "Cancelled"
      }
      picks = answer.picks
      notes = answer.notes
    }

    // Fold the answers back into lines.
    if (!lines.length) {
      const itemId = picks.item || notes.item
      const master = findOption(itemMasters, itemId)
      if (!master) {
        await api.say("I need an item to order. Nothing was saved.")
        return "No item"
      }
      const picked = picks["qty:picked"]?.split("=")[1] || notes["qty:picked"]
      lines = [
        { item: master, qty: num(picked?.replace(/,/g, "")) || undefined },
      ]
    }
    lines = lines.map((l) => ({
      ...l,
      qty:
        l.qty ??
        (num(
          (
            picks[`qty:${l.item.value}`] ||
            notes[`qty:${l.item.value}`] ||
            ""
          ).replace(/,/g, "")
        ) ||
          undefined),
      rate:
        l.rate ??
        lineFor(l.item.value)?.rate ??
        (num((notes[`rate:${l.item.value}`] || "").replace(/[₹,]/g, "")) ||
          undefined),
    }))
    const short = lines.find((l) => !l.qty || !l.rate)
    if (short) {
      await api.say(
        `I still need ${!short.qty ? "a quantity" : "a rate"} for ${short.item.label}. Nothing was saved.`
      )
      return "Incomplete"
    }
    const due =
      date ??
      (picks.date === "" && notes.date
        ? parseDate(notes.date)
        : addDays(TODAY, num(picks.date) || leadDays)) ??
      addDays(TODAY, leadDays)
    const chosenTerms = picks.terms || terms || "net-30"

    for (const l of lines) {
      const past = lineFor(l.item.value)
      if (past && past.rate === l.rate)
        await api.think(
          `${l.item.label}: ${money(l.rate!)}/${l.item.unit}, the rate on ${past.poNo}.`
        )
      else if (past && l.rate)
        await api.think(
          `${l.item.label}: ${money(l.rate)}/${l.item.unit}, ${l.rate > past.rate ? "up" : "down"} from ${money(past.rate)} on ${past.poNo}.`
        )
    }

    const poNo = nextPoNumber(s.orders.orders)
    const form = buildOrder({
      vendorId: v.value,
      poNo,
      poDate: TODAY,
      leadDays: Math.max(0, differenceInCalendarDays(due, TODAY)),
      terms: chosenTerms,
      lines: lines.map((l) => ({
        itemId: l.item.value,
        qty: l.qty!,
        rate: l.rate!,
      })),
    })
    const deliverTo = findOption(godowns, form.deliverToId ?? "")?.label
    const prep = await api.step(`Preparing ${poNo}`, undefined, "prepare")
    prep(`${poNo} · ${money(orderTotals(form).total)} · to ${deliverTo}`)
    return offerOrder(api, form)
  },
}

/** "Raise PO/26-27/0047": a draft becomes an open order. */
export const poRaiseDraft: NeoTask = {
  id: "po-raise-draft",
  title: "Raise a draft purchase order",
  match: (p, ctx) => {
    if (SALES.test(p)) return 0
    if (!has(p, /\b(raise|finali[sz]e|submit|issue|release)\b/i)) return 0
    const s = stores()
    const named = poNoIn(p)
    const po = named
      ? s.orders.orders.find((o) => o.poNo === named)
      : ctx.itemKind === "po" && ctx.itemId
        ? s.orders.get(ctx.itemId)
        : undefined
    return po?.state === "draft" ? 70 : 0
  },
  run: async (api) => {
    if (!(await allowed(api, "po.edit", "raise purchase orders")))
      return "Not allowed"
    const po = await whichOrder(api, {
      fits: (o) => o.state === "draft",
      none: "There are no draft orders",
    })
    if (!po) return "No order"
    const form = { ...po.order }
    const check = await api.step(
      `Checking ${po.poNo} is complete`,
      undefined,
      "check"
    )
    const parsed = purchaseOrderSchema.safeParse(form)
    if (!parsed.success) {
      check(`${po.poNo} is missing something`)
      const issues = [...new Set(parsed.error.issues.map((i) => i.message))]
      await api.say(
        `${po.poNo} can't be raised yet: ${issues.slice(0, 3).join("; ").toLowerCase()}. Open it to fill ${issues.length === 1 ? "that" : "those"} in.`,
        [poLink(po)]
      )
      return "Draft incomplete"
    }
    check(`${po.poNo} is complete`)
    const choice = await api.card({ kind: "order", id: po.id }, [
      { id: "raise", label: `Raise ${po.poNo}`, primary: true, risk: "commit" },
      { id: "cancel", label: "Keep as draft" },
    ])
    if (choice !== "raise") {
      await api.say(`${po.poNo} stays a draft.`)
      return "Kept as draft"
    }
    stores().orders.save(po.id, parsed.data, "open")
    api.touch([po.id])
    await settle()
    await api.say(
      `Raised **${po.poNo}** for ${vendorName(po.vendorId)}, ${money(orderTotals(form).total)}, delivery by ${day(po.expectedDate)}. It isn't in Tally yet.`,
      [poLink(po)]
    )
    api.suggest([`Sync ${po.poNo} to Tally`, `Record receipt for ${po.poNo}`])
    return `Raised ${po.poNo}`
  },
}

/** "Move delivery of PO 43 to 5 Dec", "make it 30,000 kg", "rate 110". */
export const poEdit: NeoTask = {
  id: "po-edit",
  title: "Change a purchase order",
  match: (p, ctx) => {
    if (SALES.test(p)) return 0
    if (
      !has(
        p,
        /\b(change|edit|update|move|push|postpone|prepone|set|increase|reduce|make it|revise|extend)\b/i
      )
    )
      return 0
    if (!(poNoIn(p) || ctx.itemKind === "po")) return 0
    return has(
      p,
      /\b(qty|quantity|rate|price|date|delivery|deliver|arrive|due|kg|tonnes?|nos)\b/i
    ) || parseDate(p)
      ? 65
      : 0
  },
  run: async (api) => {
    if (!(await allowed(api, "po.edit", "change purchase orders")))
      return "Not allowed"
    const s = stores()
    const po = await whichOrder(api, {
      fits: (o) => o.state === "open" || o.state === "draft",
      none: "There's no open order to change",
    })
    if (!po) return "No order"
    if (po.state !== "open" && po.state !== "draft") {
      await api.say(
        `${po.poNo} is ${poStatusText(po)}, so it can't be changed.`,
        [poLink(po)]
      )
      return "Can't change"
    }
    const read = await api.step(`${po.poNo}`, undefined, "read")
    read(`${po.poNo} · ${vendorName(po.vendorId)} · ${money(po.amount)}`)

    const lines = orderLines(po.order).map((l) => ({ ...l }))
    const changes: string[] = []
    const date =
      dateAfter(api.prompt, /\b(to|by|until|till|delivery|deliver|arrive)\b/) ||
      parseDate(api.prompt)
    const named = parseLines(api.prompt)
    named.forEach((n) => {
      const line = lines.find((l) => l.itemId === n.item.value)
      if (!line) return
      if (n.qty && n.qty !== num(line.qty)) {
        changes.push(
          `${n.item.label}: ${qty(num(line.qty), n.item.unit)} → ${qty(n.qty, n.item.unit)}`
        )
        line.qty = String(n.qty)
      }
      if (n.rate && n.rate !== num(line.rate)) {
        changes.push(
          `${n.item.label}: rate ${money(num(line.rate))} → ${money(n.rate)}`
        )
        line.rate = n.rate.toFixed(2)
      }
    })
    // One line, no item named: "make it 30,000 kg", "rate 110".
    if (!named.length && lines.length === 1) {
      const master = findOption(itemMasters, lines[0].itemId)
      const q =
        /\b(?:qty|quantity|make it|to)\s*([\d][\d,]*(?:\.\d+)?)\s*(kg|tonnes?|t|mt|nos)?\b/i.exec(
          api.prompt
        )
      if (
        q &&
        !/\d{1,2}\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(
          api.prompt.slice(q.index)
        )
      ) {
        let n = num(q[1].replace(/,/g, ""))
        if (q[2] && /^(tonnes?|t|mt)$/i.test(q[2]) && master?.unit === "kg")
          n *= 1000
        if (n && n !== num(lines[0].qty)) {
          changes.push(
            `${master?.label}: ${qty(num(lines[0].qty), master?.unit)} → ${qty(n, master?.unit)}`
          )
          lines[0].qty = String(n)
        }
      }
      const r =
        /\b(?:rate|price)\s*(?:to|of)?\s*₹?\s*([\d][\d,]*(?:\.\d+)?)/i.exec(
          api.prompt
        )
      if (r) {
        const n = num(r[1].replace(/,/g, ""))
        if (n && n !== num(lines[0].rate)) {
          changes.push(
            `${master?.label}: rate ${money(num(lines[0].rate))} → ${money(n)}`
          )
          lines[0].rate = n.toFixed(2)
        }
      }
    }
    lines.forEach((l) => {
      l.amount = itemAmount(l)
    })
    let expectedDate = po.order.expectedDate as Date | undefined
    if (date && (!expectedDate || date.getTime() !== expectedDate.getTime())) {
      changes.push(`Delivery by ${day(expectedDate)} → ${day(date)}`)
      expectedDate = date
    }
    if (!changes.length) {
      await api.say(
        `I couldn't tell what to change on ${po.poNo}. Say the new quantity, rate or delivery date, e.g. “move ${po.poNo} to 5 Dec”.`
      )
      return "Nothing to change"
    }
    const next = {
      ...po.order,
      expectedDate,
      items: lines,
    } as PurchaseOrderForm
    const issues = editIssues(po, s.orders.links, next)
    if (issues.length) {
      await api.say(
        `That change can't be made: ${issues.map((i) => i.message).join("; ")}.`,
        [poLink(po)]
      )
      return "Not allowed by receipts"
    }
    const parsed = purchaseOrderSchema.safeParse(next)
    if (!parsed.success) {
      await api.say(
        `That change can't be saved: ${parsed.error.issues[0].message.toLowerCase()}.`
      )
      return "Invalid change"
    }
    for (const c of changes) await api.think(c)
    const before = po.order
    const choice = await api.card(
      { kind: "order", draft: { doc: "po", form: next, baseId: po.id } },
      [
        { id: "save", label: "Save changes", primary: true, risk: "draft" },
        { id: "cancel", label: "Don't change" },
      ]
    )
    if (choice !== "save") {
      await api.say(`${po.poNo} is unchanged.`)
      return "Unchanged"
    }
    const state = po.state === "draft" ? "draft" : "open"
    s.orders.save(po.id, parsed.data, state)
    api.touch([po.id])
    await settle()
    // Undo only while nobody has saved, received or billed against it since.
    const saved = stores().orders.get(po.id)
    const activity = stores().orders.links.filter(
      (l) => l.to.docId === po.id
    ).length
    api.onUndo(() => {
      const now = stores().orders.get(po.id)
      const later = stores().orders.links.filter(
        (l) => l.to.docId === po.id
      ).length
      if (
        !now ||
        now.lastEditedAt !== saved?.lastEditedAt ||
        later !== activity
      )
        return { reversed: [], skipped: [po.poNo] }
      stores().orders.save(po.id, before as PurchaseOrderForm, state)
      return { reversed: [po.poNo], skipped: [] }
    })
    await api.say(
      `Saved ${po.poNo}: ${changes.join("; ")}.${po.state === "open" ? " A changed order goes to Tally again on the next sync." : ""}`,
      [poLink(po)]
    )
    api.suggest(
      po.state === "open" ? [`Sync ${po.poNo} to Tally`] : [`Raise ${po.poNo}`]
    )
    return `Changed ${po.poNo}`
  },
}

/** "Duplicate PO 41", "repeat the last order from Gokul". */
export const poDuplicate: NeoTask = {
  id: "po-duplicate",
  title: "Duplicate a purchase order",
  match: (p) =>
    !SALES.test(p) &&
    has(p, /\b(duplicate|repeat|copy|re-?order|same .*again|order again)\b/i)
      ? 65
      : 0,
  run: async (api) => {
    if (!(await allowed(api, "po.edit", "raise purchase orders")))
      return "Not allowed"
    const s = stores()
    let po: PurchaseOrder | undefined
    if (
      !poNoIn(api.prompt) &&
      /\blast\b/i.test(api.prompt) &&
      findVendor(api.prompt)
    )
      po = lastOrderFor(s.orders.orders, findVendor(api.prompt)!.value)?.po
    po ??= await whichOrder(api, {
      fits: (o) => o.state !== "draft",
      none: "There are no orders to copy",
      question: "Which order should I copy?",
    })
    if (!po) return "No order"
    const read = await api.step(`${po.poNo}`, undefined, "read")
    read(`${po.poNo} · ${vendorName(po.vendorId)} · ${money(po.amount)}`)
    const lead =
      po.poDate && po.expectedDate
        ? differenceInCalendarDays(po.expectedDate, po.poDate)
        : 10
    const poNo = nextPoNumber(s.orders.orders)
    const date = dateAfter(api.prompt, /\b(by|deliver|delivery|arrive)\b/)
    const form: DefaultValues<PurchaseOrderForm> = {
      ...po.order,
      poNo,
      poDate: TODAY,
      expectedDate: date ?? addDays(TODAY, lead),
      // New lines: receipts and bills link to the copy's own line ids.
      items: orderLines(po.order).map((l) => ({ ...l, lineId: undefined })),
    }
    await api.think(
      `Same lines, rates and terms as ${po.poNo}; delivery ${date ? "as you said" : `${lead} days out, as last time`}.`
    )
    return offerOrder(api, form)
  },
}

/** "Put PO 43 on hold: vendor revising the price". */
export const poHold: NeoTask = {
  id: "po-hold",
  title: "Put a purchase order on hold",
  match: (p) =>
    !SALES.test(p) &&
    has(p, /\b(on hold|hold\b|pause)/i) &&
    !has(p, /\b(off hold|take .* off|resume|release|unhold)\b/i)
      ? 65
      : 0,
  run: async (api) => {
    if (!(await allowed(api, "po.close", "put orders on hold")))
      return "Not allowed"
    const po = await whichOrder(api, {
      fits: (o) => o.state === "open",
      none: "There's no open order to hold",
      question: "Which order should go on hold?",
    })
    if (!po) return "No order"
    if (po.state !== "open") {
      await api.say(
        `${po.poNo} is ${poStatusText(po)}; only an open order can go on hold.`,
        [poLink(po)]
      )
      return "Can't hold"
    }
    let reason = reasonIn(api.prompt.replace(po.poNo, ""))
    if (!reason) {
      const { choice, picks, notes } = await decide(
        api,
        `Put ${po.poNo} on hold`,
        [
          {
            id: "reason",
            header: "Reason",
            question: `Why is ${po.poNo} on hold?`,
            why: "Optional. It shows on the order for whoever opens it next.",
            options: [
              { id: "none", label: "No reason needed" },
              {
                id: "Vendor is revising the price",
                label: "Vendor is revising the price",
              },
              {
                id: "Waiting on budget approval",
                label: "Waiting on budget approval",
              },
            ],
            recommended: "none",
            other: { fallback: "custom", placeholder: "Your reason" },
          },
        ],
        [
          {
            id: "hold",
            label: `Put ${po.poNo} on hold`,
            primary: true,
            risk: "draft",
          },
          { id: "cancel", label: "Cancel" },
        ]
      )
      if (choice !== "hold") {
        await api.say(`${po.poNo} stays open.`)
        return "Not held"
      }
      reason =
        picks.reason === "custom"
          ? notes.reason
          : picks.reason === "none"
            ? ""
            : picks.reason
    } else {
      const choice = await api.card({ kind: "order", id: po.id }, [
        {
          id: "hold",
          label: `Put ${po.poNo} on hold`,
          primary: true,
          risk: "draft",
        },
        { id: "cancel", label: "Cancel" },
      ])
      if (choice !== "hold") {
        await api.say(`${po.poNo} stays open.`)
        return "Not held"
      }
    }
    stores().orders.hold(po.id, reason ?? "")
    api.touch([po.id])
    api.onUndo(() => {
      const now = stores().orders.get(po.id)
      if (now?.state !== "on-hold") return { reversed: [], skipped: [po.poNo] }
      stores().orders.resume(po.id)
      return { reversed: [po.poNo], skipped: [] }
    })
    await settle()
    await api.say(
      `${po.poNo} is on hold${reason ? `: ${reason.charAt(0).toLowerCase()}${reason.slice(1)}` : ""}. Nothing can be received against it until it's taken off hold.`,
      [poLink(po)]
    )
    api.suggest([`Take ${po.poNo} off hold`])
    return `Held ${po.poNo}`
  },
}

/** "Take PO 43 off hold". */
export const poResume: NeoTask = {
  id: "po-resume",
  title: "Take a purchase order off hold",
  match: (p) =>
    !SALES.test(p) && has(p, /\b(off hold|resume|release|unhold|reopen)\b/i)
      ? 66
      : 0,
  run: async (api) => {
    if (!(await allowed(api, "po.close", "take orders off hold")))
      return "Not allowed"
    const po = await whichOrder(api, {
      fits: (o) => o.state === "on-hold",
      none: "No orders are on hold",
    })
    if (!po) return "No order"
    if (po.state !== "on-hold") {
      await api.say(`${po.poNo} isn't on hold; it's ${poStatusText(po)}.`, [
        poLink(po),
      ])
      return "Not on hold"
    }
    const reason = po.holdReason
    const choice = await api.card({ kind: "order", id: po.id }, [
      {
        id: "resume",
        label: `Take ${po.poNo} off hold`,
        primary: true,
        risk: "draft",
      },
      { id: "cancel", label: "Keep on hold" },
    ])
    if (choice !== "resume") {
      await api.say(`${po.poNo} stays on hold.`)
      return "Kept on hold"
    }
    stores().orders.resume(po.id)
    api.touch([po.id])
    api.onUndo(() => {
      const now = stores().orders.get(po.id)
      if (now?.state !== "open") return { reversed: [], skipped: [po.poNo] }
      stores().orders.hold(po.id, reason ?? "")
      return { reversed: [po.poNo], skipped: [] }
    })
    await settle()
    await api.say(
      `${po.poNo} is open again: ${poStatusText(stores().orders.get(po.id)!)}.`,
      [poLink(po)]
    )
    api.suggest([`Record receipt for ${po.poNo}`, `Status of ${po.poNo}`])
    return `Resumed ${po.poNo}`
  },
}

/** "Close PO 41 short, vendor can't supply the rest". */
export const poCloseShort: NeoTask = {
  id: "po-close-short",
  title: "Close a purchase order short",
  match: (p) =>
    !SALES.test(p) &&
    has(
      p,
      /\b(close\b.*\bshort|short.?close|pre.?close|close the rest|close the balance)/i
    )
      ? 70
      : 0,
  run: async (api) => {
    if (!(await allowed(api, "po.close", "close orders short")))
      return "Not allowed"
    const s = stores()
    const po = await whichOrder(api, {
      fits: (o) => canShortClose(o, s.orders.links),
      none: "No orders can be closed short: nothing part-received is open",
    })
    if (!po) return "No order"
    if (!canShortClose(po, s.orders.links)) {
      await api.say(
        hasActivity(po, s.orders.links)
          ? `${po.poNo} is ${poStatusText(po)}, so there's nothing left to close.`
          : `Nothing has been received or billed on ${po.poNo}, so there's nothing to close short. Cancel it instead.`,
        [poLink(po)]
      )
      if (!hasActivity(po, s.orders.links)) api.suggest([`Cancel ${po.poNo}`])
      return "Can't close short"
    }
    const lines = orderLines(po.order)
    const quantities = lineQuantities(po, s.orders.links)
    const closing = preClosed(po, s.orders.links)
    const table = [
      "| Item | Ordered | In | Closing |",
      "|---|---:|---:|---:|",
      ...lines.map((l, i) => {
        const unit = findOption(itemMasters, l.itemId)?.unit
        return `| ${findOption(itemMasters, l.itemId)?.label} | ${qty(quantities[i].ordered, unit)} | ${qty(Math.max(quantities[i].received, quantities[i].billed), unit)} | ${qty(closing[i], unit)} |`
      }),
    ].join("\n")
    let reason = reasonIn(api.prompt.replace(po.poNo, ""))
    await api.say(
      `Closing ${po.poNo} short cancels what hasn't come in. In Tally the rest is pre-closed.\n\n${table}`
    )
    const { choice, picks, notes } = await decide(
      api,
      `Close ${po.poNo} short`,
      reason
        ? [
            {
              id: "reason",
              question: "Reason",
              options: [{ id: "given", label: reason }],
              recommended: "given",
              settled: "as you said",
            },
          ]
        : [
            {
              id: "reason",
              header: "Reason",
              question: `Why close ${po.poNo} short?`,
              why: "A reason is required; it stays on the order.",
              options: [
                {
                  id: "Vendor can't supply the rest",
                  label: "Vendor can't supply the rest",
                },
                {
                  id: "We don't need the rest",
                  label: "We don't need the rest",
                },
                {
                  id: "Rate changed; ordering the rest separately",
                  label: "Rate changed; ordering the rest separately",
                },
              ],
              recommended: "",
              other: { fallback: "custom", placeholder: "Your reason" },
            },
          ],
      [
        {
          id: "close",
          label: `Close ${po.poNo} short`,
          primary: true,
          risk: "commit",
        },
        { id: "cancel", label: "Keep it open" },
      ]
    )
    if (choice !== "close") {
      await api.say(`${po.poNo} stays open.`)
      return "Kept open"
    }
    reason = reason ?? (picks.reason === "custom" ? notes.reason : picks.reason)
    s.orders.shortClose(po.id, reason ?? "")
    api.touch([po.id])
    await settle()
    await api.say(
      `Closed **${po.poNo}** short: ${reason?.charAt(0).toLowerCase()}${reason?.slice(1)}. It goes to Tally on the next sync.`,
      [poLink(po)]
    )
    api.suggest([`Sync ${po.poNo} to Tally`])
    return `Closed ${po.poNo} short`
  },
}

/** "Cancel PO 45, ordered by mistake". */
export const poCancel: NeoTask = {
  id: "po-cancel",
  title: "Cancel a purchase order",
  match: (p, ctx) =>
    !SALES.test(p) &&
    has(p, /\b(cancel|call off|scrap|delete)\b/i) &&
    (poNoIn(p) ||
      ctx.itemKind === "po" ||
      has(p, /\b(po|purchase order|order)\b/i))
      ? 62
      : 0,
  run: async (api) => {
    const s = stores()
    const po = await whichOrder(api, {
      fits: (o) => o.state === "draft" || canCancel(o, s.orders.links),
      none: "No orders can be cancelled: every open one has goods or bills against it",
      question: "Which order should I cancel?",
    })
    if (!po) return "No order"
    // A draft is deleted, as on the list.
    if (po.state === "draft") {
      if (!(await allowed(api, "po.edit", "delete draft orders")))
        return "Not allowed"
      const choice = await api.card({ kind: "order", id: po.id }, [
        {
          id: "delete",
          label: `Delete draft ${po.poNo}`,
          primary: true,
          risk: "commit",
        },
        { id: "cancel", label: "Keep it" },
      ])
      if (choice !== "delete") {
        await api.say(`${po.poNo} stays a draft.`)
        return "Kept"
      }
      s.orders.remove([po.id])
      api.touch([po.id])
      await api.say(
        `Deleted the draft ${po.poNo}. Drafts never reach Tally, so there's nothing to undo there.`
      )
      return `Deleted ${po.poNo}`
    }
    if (!(await allowed(api, "po.close", "cancel orders"))) return "Not allowed"
    if (!canCancel(po, s.orders.links)) {
      await api.say(
        hasActivity(po, s.orders.links)
          ? `${po.poNo} has goods or bills against it, so it can't be cancelled. Close it short to stop the rest.`
          : `${po.poNo} is ${poStatusText(po)}; only an open order can be cancelled.`,
        [poLink(po)]
      )
      if (hasActivity(po, s.orders.links))
        api.suggest([`Close ${po.poNo} short`])
      return "Can't cancel"
    }
    const given = reasonIn(api.prompt.replace(po.poNo, ""))
    const { choice, picks, notes } = await decide(
      api,
      `Cancel ${po.poNo}`,
      given
        ? [
            {
              id: "reason",
              question: "Reason",
              options: [{ id: "given", label: given }],
              recommended: "given",
              settled: "as you said",
            },
          ]
        : [
            {
              id: "reason",
              header: "Reason",
              question: `Why cancel ${po.poNo}?`,
              why: "A reason is required; it stays on the order.",
              options: [
                { id: "Ordered by mistake", label: "Ordered by mistake" },
                { id: "Vendor can't supply", label: "Vendor can't supply" },
                {
                  id: "Found a better rate elsewhere",
                  label: "Found a better rate elsewhere",
                },
              ],
              recommended: "",
              other: { fallback: "custom", placeholder: "Your reason" },
            },
          ],
      [
        {
          id: "cancel-po",
          label: `Cancel ${po.poNo}`,
          primary: true,
          risk: "commit",
        },
        { id: "cancel", label: "Keep it" },
      ]
    )
    if (choice !== "cancel-po") {
      await api.say(`${po.poNo} stays open.`)
      return "Kept"
    }
    const reason =
      given ?? (picks.reason === "custom" ? notes.reason : picks.reason)
    s.orders.cancel(po.id, reason ?? "")
    api.touch([po.id])
    await settle()
    await api.say(
      `Cancelled **${po.poNo}**: ${reason?.charAt(0).toLowerCase()}${reason?.slice(1)}.${po.syncStatus === "synced" ? " Tally still has it open until the next sync." : ""}`,
      [poLink(po)]
    )
    if (po.syncStatus === "synced") api.suggest([`Sync ${po.poNo} to Tally`])
    return `Cancelled ${po.poNo}`
  },
}
