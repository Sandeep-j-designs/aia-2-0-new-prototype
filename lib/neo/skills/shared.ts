import { can, roleLabel, type Permission } from "@/lib/rbac"
import { canReceive } from "@/lib/purchase-orders/receipt"
import {
  statusOf,
  vendorName,
  type PurchaseOrder,
} from "@/lib/purchase-orders/orders"
import {
  customerName,
  statusOf as soStatusOf,
  type SalesOrder,
} from "@/lib/sales-orders/orders"
import { stores } from "../bridge"
import { applies, OTHER } from "../decisions"
import {
  day,
  findCustomer,
  findPo,
  findSo,
  findVendor,
  has,
  hrefOf,
  money,
  poNoIn,
  soNoIn,
} from "../records"
import type {
  NeoAction,
  NeoContext,
  NeoDecisionItem,
  NeoItemKind,
  NeoRef,
  NeoTaskApi,
} from "../types"

/**
 * Ask everything at once: one decision sheet with Neo's picks filled in and
 * what the books settle folded away, confirmed by one button. Returns the
 * button and the answers.
 *
 * `items` take `recommended` as their starting pick. A one-option question
 * is not a question: leave it out and say what Neo did instead.
 */
export const decide = async (
  api: NeoTaskApi,
  title: string,
  items: Omit<NeoDecisionItem, "pick">[],
  actions: NeoAction[]
) => {
  const card = {
    kind: "decisions" as const,
    title,
    items: items.map((i) => ({ ...i, pick: i.recommended })),
  }
  // Neo says what it is asking and why, in the thread, before the card
  // opens in the prompt box: the card is where you answer.
  const asked = card.items.filter((i) => !i.settled && applies(card, i))
  const pick = (i: (typeof asked)[number]) =>
    i.options.find((o) => o.id === i.recommended)?.label
  const ending = (i: (typeof asked)[number]) =>
    pick(i)
      ? `I'd go with **${pick(i)}**; change it if that's not right.`
      : "Pick the one that fits."
  if (asked.length === 1)
    await api.say(
      `I need one thing from you before I go on: **${asked[0].question}** ${asked[0].why ? `${asked[0].why} ` : ""}${ending(asked[0])}`
    )
  else if (asked.length > 1)
    await api.say(
      `I have ${asked.length} questions before I go on.\n\n${asked
        .map(
          (i, n) =>
            `${n + 1}. **${i.question}** ${i.why ? `${i.why} ` : ""}${ending(i)}`
        )
        .join(
          "\n"
        )}\n\nMy picks are filled in. Change any that look wrong, or choose **Decide all** to take them as they are.`
    )
  const choice = await api.card(card, actions)
  // "Something else" hands the task its fallback pick and your words.
  const picks: Record<string, string> = {}
  const notes: Record<string, string> = {}
  for (const i of card.items) {
    if (i.pick === OTHER) {
      // Without a fallback the words are all there is: the pick stays empty.
      picks[i.id] = i.other?.fallback ?? ""
      if (i.note?.trim()) notes[i.id] = i.note.trim()
    } else picks[i.id] = i.pick
  }
  return { choice, picks, notes }
}

/** Who can, in the PRD's words, for "ask someone who can". */
const WHO: Record<Permission, string> = {
  "po.edit": "A Purchaser, Purchase Manager or Admin",
  "po.close": "A Purchase Manager or Admin",
  "grn.edit": "Store, a Purchase Manager or an Admin",
  "purchase.edit": "An Accountant, Purchase Manager or Admin",
  "links.confirm": "Anyone except a Viewer",
  sync: "An Accountant, Purchase Manager or Admin",
}

/**
 * Neo does only what the signed-in role may (P2P PRD RBAC); the screens
 * hide what a role can't do, and Neo says so instead.
 */
export async function allowed(
  api: NeoTaskApi,
  permission: Permission,
  doing: string
) {
  const role = stores().role
  if (can(role, permission)) return true
  await api.say(
    `You're signed in as **${roleLabel(role)}**, and that role can't ${doing}. ${WHO[permission]} can. Nothing was changed.`
  )
  api.suggest(["What needs me today?"])
  return false
}

export const poLink = (po: PurchaseOrder): NeoRef => ({
  label: `Open ${po.poNo}`,
  href: hrefOf.po(po.id),
})
export const soLink = (so: SalesOrder): NeoRef => ({
  label: `Open ${so.soNo}`,
  href: hrefOf.so(so.id),
})

const PO_STATUS: Record<string, string> = {
  draft: "draft",
  "awaiting-goods": "awaiting goods",
  "awaiting-bill": "awaiting bill",
  done: "done",
  "on-hold": "on hold",
  "short-closed": "short-closed",
  cancelled: "cancelled",
}
export const poStatusText = (po: PurchaseOrder) =>
  PO_STATUS[statusOf(po, stores().orders.links)]

/**
 * The purchase order a request means: the number it names, the order on
 * screen, or — when it names a vendor or nothing — one of the orders that
 * fit, asked as a numbered question.
 */
export async function whichOrder(
  api: NeoTaskApi,
  {
    fits = () => true,
    none,
    question = "Which order?",
  }: {
    fits?: (po: PurchaseOrder) => boolean
    /** Said when no order fits. */
    none: string
    question?: string
  }
): Promise<PurchaseOrder | undefined> {
  const s = stores()
  const named = poNoIn(api.prompt)
  if (named) {
    const po = findPo(s.orders.orders, named)
    if (!po) await api.say(`There's no ${named} in your purchase orders.`)
    return po
  }
  if (api.context.itemKind === "po" && api.context.itemId) {
    const po = s.orders.get(api.context.itemId)
    if (po) return po
  }
  const vendor = findVendor(api.prompt)
  const candidates = s.orders.orders
    .filter((po) => (!vendor || po.vendorId === vendor.value) && fits(po))
    .sort((a, b) => (b.poDate?.getTime() ?? 0) - (a.poDate?.getTime() ?? 0))
  if (!candidates.length) {
    await api.say(vendor ? `${none} for ${vendor.label}.` : `${none}.`)
    return undefined
  }
  if (candidates.length === 1) return candidates[0]
  const shown = candidates.slice(0, 6)
  const id = await api.ask(
    `${question}${candidates.length > shown.length ? `\nThe ${shown.length} most recent of ${candidates.length}; name another by its PO number.` : ""}`,
    shown.map((po) => ({
      id: po.id,
      label: `${po.poNo} · ${vendorName(po.vendorId)}`,
      hint: `${money(po.amount)} · delivery by ${day(po.expectedDate)} · ${poStatusText(po)}`,
    }))
  )
  return s.orders.get(id)
}

/** The same for sales orders. */
export async function whichSalesOrder(
  api: NeoTaskApi,
  {
    fits = () => true,
    none,
    question = "Which sales order?",
  }: { fits?: (so: SalesOrder) => boolean; none: string; question?: string }
): Promise<SalesOrder | undefined> {
  const s = stores()
  const named = soNoIn(api.prompt)
  if (named) {
    const so = findSo(s.sales.orders, named)
    if (!so) await api.say(`There's no ${named} in your sales orders.`)
    return so
  }
  if (api.context.itemKind === "so" && api.context.itemId) {
    const so = s.sales.get(api.context.itemId)
    if (so) return so
  }
  const customer = findCustomer(api.prompt)
  const candidates = s.sales.orders
    .filter((so) => (!customer || so.customerId === customer.value) && fits(so))
    .sort((a, b) => (b.soDate?.getTime() ?? 0) - (a.soDate?.getTime() ?? 0))
  if (!candidates.length) {
    await api.say(customer ? `${none} for ${customer.label}.` : `${none}.`)
    return undefined
  }
  if (candidates.length === 1) return candidates[0]
  const shown = candidates.slice(0, 6)
  const id = await api.ask(
    question,
    shown.map((so) => ({
      id: so.id,
      label: `${so.soNo} · ${customerName(so.customerId)}`,
      hint: `${money(so.amount)} · ship by ${day(so.expectedDate)} · ${soStatusOf(so)}`,
    }))
  )
  return s.sales.get(id)
}

/** Orders that can take goods in: open, with something still to arrive. */
export const receivable = (po: PurchaseOrder) =>
  canReceive(po, stores().orders.links)

/**
 * A reason in the request's own words: "… because the vendor is out of
 * stock", "… — rate under review", "reason: duplicate".
 */
export function reasonIn(text: string) {
  const m =
    /(?:\bbecause\b|\bas\b|\breason:?|\bdue to\b|\s[—–-]\s|:\s)(.+)$/i.exec(
      text
    )
  const reason = m?.[1]?.trim().replace(/[.]$/, "")
  return reason && reason.length > 3
    ? reason.charAt(0).toUpperCase() + reason.slice(1)
    : undefined
}

const STATUS_WORDS =
  /\b(status|where|how is|how's|show|details|what'?s happening|progress|stand)\b/i

/**
 * "Status of …", for a skill's own records: strongest when the request
 * names one by number, a little weaker when it means the one on screen,
 * so a number typed over another kind of record still wins.
 */
export function statusMatch(
  prompt: string,
  context: NeoContext,
  named: (text: string) => string | undefined,
  kinds: NeoItemKind[]
) {
  if (!has(prompt, STATUS_WORDS)) return 0
  if (named(prompt)) return 64
  if (context.itemId && context.itemKind && kinds.includes(context.itemKind))
    return 63
  return 0
}
