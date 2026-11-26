import { addDays, differenceInCalendarDays } from "date-fns"
import type { DefaultValues } from "react-hook-form"

import { findOption } from "@/lib/options"
import { itemAmount } from "@/lib/purchase-voucher/totals"
import { TODAY } from "@/lib/purchases/bills"
import { customers, salesItems } from "@/lib/sales-orders/masters"
import {
  buildOrder,
  canCancel,
  customerName,
  nextSoNumber,
  orderLines,
  orderTotals,
  statusOf,
  type SalesOrder,
} from "@/lib/sales-orders/orders"
import {
  paymentTerms,
  salesOrderSchema,
  type SalesOrderForm,
} from "@/lib/sales-orders/schema"
import { settle, stores } from "../../bridge"
import {
  dateAfter,
  day,
  findCustomer,
  has,
  lastSalesOrderFor,
  money,
  parseDate,
  parseLines,
  qty,
  soNoIn,
  type ParsedLine,
} from "../../records"
import type { NeoOption, NeoTask, NeoTaskApi } from "../../types"
import { decide, reasonIn, soLink, whichSalesOrder } from "../shared"

const num = (value: unknown) => Number(value) || 0

/** A request about the sales side: a customer, an SO, dispatch. */
const SALES = /\b(sales order|so\b|so\/|customer|dispatch|ship)/i
const isSales = (p: string) => SALES.test(p) || !!findCustomer(p)

/** What the customer has bought before, most recent first. */
function boughtBy(customerId: string) {
  const seen = new Map<string, { qty: number; rate: number; soNo: string }>()
  stores()
    .sales.orders.filter(
      (so) => so.customerId === customerId && so.state !== "draft"
    )
    .sort((a, b) => (b.soDate?.getTime() ?? 0) - (a.soDate?.getTime() ?? 0))
    .forEach((so) =>
      orderLines(so.order).forEach((line) => {
        if (!seen.has(line.itemId))
          seen.set(line.itemId, {
            qty: num(line.qty),
            rate: num(line.rate),
            soNo: so.soNo,
          })
      })
    )
  return seen
}

async function offerSalesOrder(
  api: NeoTaskApi,
  form: DefaultValues<SalesOrderForm>
) {
  const s = stores()
  const parsed = salesOrderSchema.safeParse(form)
  if (!parsed.success) {
    await api.say(
      `I couldn't prepare a complete order: ${parsed.error.issues[0].message.toLowerCase()}. Nothing was saved.`
    )
    return "Couldn't prepare"
  }
  const choice = await api.card(
    { kind: "sales-order", draft: { doc: "so", form } },
    [
      {
        id: "raise",
        label: `Raise ${form.soNo}`,
        primary: true,
        risk: "commit",
      },
      { id: "draft", label: "Save as draft", risk: "draft" },
      { id: "cancel", label: "Don't raise" },
    ]
  )
  if (choice === "cancel") {
    await api.say("Not raised. Nothing was saved.")
    return "Not raised"
  }
  const state = choice === "raise" ? "open" : "draft"
  const so = s.sales.create(parsed.data, state)
  api.touch([so.id])
  api.onUndo(() => {
    const now = stores().sales.get(so.id)
    if (!now || now.documents.length || now.syncStatus === "synced")
      return { reversed: [], skipped: [so.soNo] }
    stores().sales.remove([so.id])
    return { reversed: [so.soNo], skipped: [] }
  })
  await settle()
  const what = orderLines(form)
    .map(
      (l) =>
        `${qty(num(l.qty), findOption(salesItems, l.itemId)?.unit)} ${findOption(salesItems, l.itemId)?.label}`
    )
    .join(" and ")
  await api.say(
    state === "open"
      ? `Raised **${so.soNo}** for ${customerName(so.customerId)}: ${what}, **${money(so.amount)}**, ship by ${day(so.expectedDate)}. It isn't in Tally yet.`
      : `Saved **${so.soNo}** as a draft for ${customerName(so.customerId)}: ${what}, ${money(so.amount)}.`,
    [soLink(so)]
  )
  api.show({ kind: "sales-order", id: so.id }, { open: false })
  api.suggest(
    state === "open"
      ? [`Sync ${so.soNo} to Tally`, `Status of ${so.soNo}`]
      : [`Status of ${so.soNo}`]
  )
  return state === "open" ? `Raised ${so.soNo}` : `Saved ${so.soNo}`
}

/** "Sales order for Britannia: 2,000 sunflower 15 L tins at 1,950, ship by 5 Dec". */
export const soCreate: NeoTask = {
  id: "so-create",
  title: "Create a sales order",
  match: (p) => {
    if (!isSales(p)) return 0
    if (has(p, /\b(duplicate|repeat|copy|again|cancel|status|sync|late)\b/i))
      return 0
    if (soNoIn(p) && !has(p, /\bnew\b/i)) return 0
    if (
      has(
        p,
        /\b(create|raise|new|make|book|take|enter|prepare)\b.*\b(so|sales order|order)\b/i
      )
    )
      return 62
    if (
      findCustomer(p) &&
      parseLines(p, true).length &&
      has(p, /\b(order|wants|needs|buying)\b/i)
    )
      return 55
    return 0
  },
  run: async (api) => {
    const s = stores()
    const read = await api.step("Your request", undefined, "read")
    let customer = findCustomer(api.prompt)
    let lines: ParsedLine[] = parseLines(api.prompt, true)
    read(
      [customer?.label, lines.map((l) => l.item.label).join(", ")]
        .filter(Boolean)
        .join(" · ") || "Your request"
    )

    if (!customer) {
      const { choice, picks, notes } = await decide(
        api,
        "Before I prepare the order",
        [
          {
            id: "customer",
            header: "Customer",
            question: "Which customer is this order from?",
            options: customers
              .slice(0, 5)
              .map((c) => ({ id: c.value, label: c.label })),
            recommended: "",
            other: { fallback: "", placeholder: "The customer's name" },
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
      customer = picks.customer
        ? customers.find((c) => c.value === picks.customer)
        : findCustomer(notes.customer ?? "")
      if (!customer) {
        await api.say(
          "That customer isn't in your masters. Add them from the sales order form, then ask me again."
        )
        return "Unknown customer"
      }
    }
    const c = customer
    const lookup = await api.step(
      `Past orders from ${c.label}`,
      undefined,
      "lookup"
    )
    const bought = boughtBy(c.value)
    const last = lastSalesOrderFor(s.sales.orders, c.value)
    lookup(
      last
        ? `Last order ${last.so.soNo}, ${day(last.so.soDate)}`
        : `No past orders from ${c.label}`
    )

    const items: Parameters<typeof decide>[2] = []
    if (!lines.length) {
      const options: NeoOption[] = [...bought.entries()]
        .slice(0, 4)
        .map(([itemId, x]) => {
          const master = findOption(salesItems, itemId)!
          return {
            id: itemId,
            label: master.label,
            hint: `Last ${qty(x.qty, master.unit)} at ${money(x.rate)} on ${x.soNo}`,
          }
        })
      if (!options.length)
        salesItems
          .slice(0, 4)
          .forEach((m) => options.push({ id: m.value, label: m.label }))
      items.push({
        id: "item",
        header: "Item",
        question: `What is ${c.label.split(" ")[0]} ordering?`,
        options,
        recommended: bought.size ? options[0].id : "",
      })
      items.push({
        id: "qty",
        header: "Quantity",
        question: "How much?",
        options: [...bought.entries()].slice(0, 3).map(([itemId, x]) => ({
          id: String(x.qty),
          label: qty(x.qty, findOption(salesItems, itemId)?.unit),
          hint: `Same as ${x.soNo}`,
        })),
        recommended: bought.size ? String([...bought.values()][0].qty) : "",
        other: { fallback: "", placeholder: "Quantity" },
      })
    }
    lines
      .filter((l) => !l.qty)
      .forEach((l) => {
        const past = bought.get(l.item.value)
        items.push({
          id: `qty:${l.item.value}`,
          header: "Quantity",
          question: `How much ${l.item.label}?`,
          options: past
            ? [
                {
                  id: String(past.qty),
                  label: qty(past.qty, l.item.unit),
                  hint: `Same as ${past.soNo}`,
                },
              ]
            : [],
          recommended: past ? String(past.qty) : "",
          other: { fallback: "", placeholder: `Quantity in ${l.item.unit}` },
        })
      })
    lines
      .filter((l) => !l.rate && !bought.get(l.item.value))
      .forEach((l) =>
        items.push({
          id: `rate:${l.item.value}`,
          header: "Rate",
          question: `What rate for ${l.item.label}, per ${l.item.unit}?`,
          options: [],
          recommended: "",
          other: { fallback: "", placeholder: `₹ per ${l.item.unit}` },
        })
      )
    const lead = last?.lead ?? 7
    const date =
      dateAfter(api.prompt, /\b(by|ship|dispatch|deliver|before)\b/) ||
      parseDate(api.prompt)
    if (!date)
      items.push({
        id: "date",
        header: "Ship by",
        question: "When does it need to ship?",
        options: [
          {
            id: String(lead),
            label: `${day(addDays(TODAY, lead))}, in ${lead} days`,
            hint: last?.lead ? `As on ${last.so.soNo}` : undefined,
          },
          { id: "3", label: `${day(addDays(TODAY, 3))}, in 3 days` },
          { id: "14", label: `${day(addDays(TODAY, 14))}, in 2 weeks` },
        ],
        recommended: String(lead),
      })
    let picks: Record<string, string> = {}
    let notes: Record<string, string> = {}
    if (items.length) {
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
    if (!lines.length) {
      const master = findOption(salesItems, picks.item)
      if (!master) {
        await api.say("I need an item for the order. Nothing was saved.")
        return "No item"
      }
      lines = [
        {
          item: master,
          qty:
            num((picks.qty || notes.qty || "").replace(/,/g, "")) || undefined,
        },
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
        bought.get(l.item.value)?.rate ??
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
    const due = date ?? addDays(TODAY, num(picks.date) || lead)
    const soNo = nextSoNumber(s.sales.orders)
    const customerPoRef =
      /\b(?:their|customer'?s?)\s*po\s*(?:no\.?|#)?\s*([A-Z0-9/-]+)/i.exec(
        api.prompt
      )?.[1]
    const form = buildOrder({
      customerId: c.value,
      soNo,
      soDate: TODAY,
      leadDays: Math.max(0, differenceInCalendarDays(due, TODAY)),
      terms: last?.terms ?? "net-30",
      customerPoRef,
      lines: lines.map((l) => ({
        itemId: l.item.value,
        qty: l.qty!,
        rate: l.rate!,
      })),
    })
    const prep = await api.step(`Preparing ${soNo}`, undefined, "prepare")
    prep(`${soNo} · ${money(orderTotals(form).total)}`)
    return offerSalesOrder(api, form)
  },
}

/** "Move SO 12 to 8 Dec", "make it 2,500 tins". */
export const soEdit: NeoTask = {
  id: "so-edit",
  title: "Change a sales order",
  match: (p, ctx) =>
    (soNoIn(p) || ctx.itemKind === "so") &&
    has(
      p,
      /\b(change|edit|update|move|push|set|increase|reduce|make it|revise)\b/i
    )
      ? 66
      : 0,
  run: async (api) => {
    const s = stores()
    const so = await whichSalesOrder(api, {
      fits: (o) => o.state !== "cancelled",
      none: "There's no open sales order to change",
    })
    if (!so) return "No order"
    if (so.state === "cancelled" || statusOf(so) === "closed") {
      await api.say(`${so.soNo} is ${statusOf(so)}, so it can't be changed.`, [
        soLink(so),
      ])
      return "Can't change"
    }
    const lines = orderLines(so.order).map((l) => ({ ...l }))
    const changes: string[] = []
    parseLines(api.prompt, true).forEach((n) => {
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
    if (lines.length === 1 && !changes.length) {
      const m = /\b(?:qty|quantity|make it)\s*([\d][\d,]*)/i.exec(api.prompt)
      const master = findOption(salesItems, lines[0].itemId)
      if (m) {
        const n = num(m[1].replace(/,/g, ""))
        changes.push(
          `${master?.label}: ${qty(num(lines[0].qty), master?.unit)} → ${qty(n, master?.unit)}`
        )
        lines[0].qty = String(n)
      }
    }
    lines.forEach((l) => (l.amount = itemAmount(l)))
    let expectedDate = so.order.expectedDate as Date | undefined
    const date =
      dateAfter(api.prompt, /\b(to|by|ship|dispatch)\b/) ||
      parseDate(api.prompt)
    if (date && date.getTime() !== expectedDate?.getTime()) {
      changes.push(`Ship by ${day(expectedDate)} → ${day(date)}`)
      expectedDate = date
    }
    if (!changes.length) {
      await api.say(
        `I couldn't tell what to change on ${so.soNo}. Say the new quantity, rate or ship-by date.`
      )
      return "Nothing to change"
    }
    const next = { ...so.order, expectedDate, items: lines } as SalesOrderForm
    const parsed = salesOrderSchema.safeParse(next)
    if (!parsed.success) {
      await api.say(
        `That change can't be saved: ${parsed.error.issues[0].message.toLowerCase()}.`
      )
      return "Invalid"
    }
    for (const c of changes) await api.think(c)
    const choice = await api.card(
      { kind: "sales-order", draft: { doc: "so", form: next, baseId: so.id } },
      [
        { id: "save", label: "Save changes", primary: true, risk: "draft" },
        { id: "cancel", label: "Don't change" },
      ]
    )
    if (choice !== "save") {
      await api.say(`${so.soNo} is unchanged.`)
      return "Unchanged"
    }
    const before = so.order
    const state = so.state === "draft" ? "draft" : "open"
    s.sales.save(so.id, parsed.data, state)
    api.touch([so.id])
    api.onUndo(() => {
      if (!stores().sales.get(so.id))
        return { reversed: [], skipped: [so.soNo] }
      stores().sales.save(so.id, before as SalesOrderForm, state)
      return { reversed: [so.soNo], skipped: [] }
    })
    await settle()
    await api.say(`Saved ${so.soNo}: ${changes.join("; ")}.`, [soLink(so)])
    api.suggest([`Sync ${so.soNo} to Tally`])
    return `Changed ${so.soNo}`
  },
}

/** "Repeat Britannia's last order", "duplicate SO 9". */
export const soDuplicate: NeoTask = {
  id: "so-duplicate",
  title: "Duplicate a sales order",
  match: (p) =>
    isSales(p) && has(p, /\b(duplicate|repeat|copy|again)\b/i) ? 66 : 0,
  run: async (api) => {
    const s = stores()
    let so: SalesOrder | undefined
    const customer = findCustomer(api.prompt)
    if (!soNoIn(api.prompt) && customer && /\blast\b/i.test(api.prompt))
      so = lastSalesOrderFor(s.sales.orders, customer.value)?.so
    so ??= await whichSalesOrder(api, {
      fits: (o) => o.state !== "draft",
      none: "There are no sales orders to copy",
      question: "Which order should I copy?",
    })
    if (!so) return "No order"
    const lead =
      so.soDate && so.expectedDate
        ? differenceInCalendarDays(so.expectedDate, so.soDate)
        : 7
    await api.think(
      `Same lines, rates and terms as ${so.soNo}; ship ${lead} days out, as last time.`
    )
    return offerSalesOrder(api, {
      ...so.order,
      soNo: nextSoNumber(s.sales.orders),
      soDate: TODAY,
      expectedDate: addDays(TODAY, lead),
    })
  },
}

/** "Cancel SO 14, customer withdrew the order". */
export const soCancel: NeoTask = {
  id: "so-cancel",
  title: "Cancel a sales order",
  match: (p, ctx) =>
    has(p, /\b(cancel|call off)\b/i) &&
    (soNoIn(p) || ctx.itemKind === "so" || isSales(p))
      ? 66
      : 0,
  run: async (api) => {
    const s = stores()
    const so = await whichSalesOrder(api, {
      fits: canCancel,
      none: "No sales orders can be cancelled: every open one has been dispatched or invoiced",
      question: "Which order should I cancel?",
    })
    if (!so) return "No order"
    if (!canCancel(so)) {
      await api.say(
        so.documents.length
          ? `${so.soNo} has delivery notes or invoices against it, so it can't be cancelled.`
          : `${so.soNo} is ${statusOf(so)}; only an open order can be cancelled.`,
        [soLink(so)]
      )
      return "Can't cancel"
    }
    const given = reasonIn(api.prompt.replace(so.soNo, ""))
    const { choice, picks, notes } = await decide(
      api,
      `Cancel ${so.soNo}`,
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
              question: `Why cancel ${so.soNo}?`,
              why: "A reason is required; it stays on the order.",
              options: [
                {
                  id: "Customer withdrew the order",
                  label: "Customer withdrew the order",
                },
                { id: "Entered by mistake", label: "Entered by mistake" },
                {
                  id: "We can't supply in time",
                  label: "We can't supply in time",
                },
              ],
              recommended: "",
              other: { fallback: "custom", placeholder: "Your reason" },
            },
          ],
      [
        {
          id: "cancel-so",
          label: `Cancel ${so.soNo}`,
          primary: true,
          risk: "commit",
        },
        { id: "cancel", label: "Keep it" },
      ]
    )
    if (choice !== "cancel-so") {
      await api.say(`${so.soNo} stays open.`)
      return "Kept"
    }
    const reason =
      given ?? (picks.reason === "custom" ? notes.reason : picks.reason)
    s.sales.cancel(so.id, reason ?? "")
    api.touch([so.id])
    await settle()
    await api.say(
      `Cancelled **${so.soNo}**: ${reason?.charAt(0).toLowerCase()}${reason?.slice(1)}.`,
      [soLink(so)]
    )
    return `Cancelled ${so.soNo}`
  },
}

export { paymentTerms }
