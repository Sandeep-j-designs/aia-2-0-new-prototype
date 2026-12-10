// The Purchases Map: every vendor's orders, receipt notes, bills and their
// payments on one canvas, laid out left to right in fixed columns (vendor →
// purchase orders → receipt notes → bills → payments) and joined the way
// the goods and money moved. A document appears once, so a receipt note
// that covers two orders sits where both branches meet. Positions are
// worked out here, in canvas units, so the page only draws.
//
// Each card says what's still open on it (lib/purchase-orders/pipeline):
// what's left to receive and bill, how long a missing step has waited, and
// a bill's differences from its order. Vendors with nothing to look at fold
// to one summary row, so the map stays readable with real numbers.
// DEV: the map is built from the same documents and links as the lists.

import type { PurchaseBill } from "@/lib/purchases/bills"
import type { LineLink } from "./links"
import { ordersByRef, suggestOrders } from "./matching"
import { statusOf, type PurchaseOrder } from "./orders"
import {
  AGE,
  billChecks,
  billNote,
  daysSince,
  n,
  orderLeft,
  payment,
  plural,
  receiptLeft,
  unitOf,
  voucherOf,
  type BillNote,
} from "./pipeline"
import { receiptStatus, type ReceiptNote } from "./receipt-notes"
import { traceOrder, type TraceLine } from "./register"

export const SIZE = {
  /** Document cards: number, status, what's left. */
  w: 200,
  h: 68,
  /** Missing steps, folded groups and payments. */
  small: 40,
  /** One PO line inside an opened order card. */
  line: 32,
  vendorW: 184,
  payW: 128,
  /** Room for the branches, and their quantity labels, between columns. */
  colGap: 80,
  /** Between cards in a column. */
  gap: 12,
  /** Between one chain and the next of the same vendor. */
  chainGap: 28,
  /** Between vendors. */
  vendorGap: 36,
}

/** Left edge of each column: vendor, orders, receipt notes, bills, payments. */
export const COLUMN_X = [
  0,
  SIZE.vendorW + SIZE.colGap,
  SIZE.vendorW + SIZE.colGap * 2 + SIZE.w,
  SIZE.vendorW + SIZE.colGap * 3 + SIZE.w * 2,
  SIZE.vendorW + SIZE.colGap * 4 + SIZE.w * 3,
]

export const COLUMN_W = [SIZE.vendorW, SIZE.w, SIZE.w, SIZE.w, SIZE.payW]

export const COLUMN_LABELS = [
  "Vendor",
  "Purchase orders",
  "Receipt notes",
  "Bills",
  "Payments",
]

type Box = {
  id: string
  x: number
  y: number
  w: number
  h: number
  vendorId: string
  /** The chain it belongs to: what focus keeps and the rest dims. */
  group: string
}

export type MapNode = Box &
  (
    | {
        kind: "vendor"
        open: number
        ordered: number
        /** Folded to one summary row. */
        collapsed: boolean
        /** Something under it needs a person. */
        attention: boolean
      }
    | {
        kind: "po"
        po: PurchaseOrder
        lines: TraceLine[]
        opened: boolean
        /** "2,000 nos to receive · 1,000 to bill". */
        left: string
      }
    | { kind: "grn"; grn: ReceiptNote; left: string }
    | { kind: "bill"; bill: PurchaseBill; review: boolean; note: BillNote }
    | {
        kind: "pay"
        bill: PurchaseBill
        text: string
        tone: "done" | "quiet" | "wait"
      }
    | { kind: "gap"; text: string; tone: "wait" | "quiet" | "over" }
    | { kind: "fold"; count: number }
    /** A lane through a column for a branch that skips it. */
    | { kind: "via"; text: string; tone: EdgeTone }
    /** A folded vendor's one line per column. */
    | { kind: "summary"; text: string; column: number }
  )

/**
 * plain: the step happened. wait: a step is missing and is the next thing
 * to do, or a bill came ahead of the goods. over: billed past what came in.
 * quiet: structure (vendor to order) or waiting on someone else.
 */
export type EdgeTone = "plain" | "wait" | "over" | "quiet"

export type MapEdge = {
  id: string
  from: string
  to: string
  x1: number
  y1: number
  x2: number
  y2: number
  tone: EdgeTone
  dashed: boolean
  label?: string
  group: string
}

export type PurchasesMap = {
  nodes: MapNode[]
  edges: MapEdge[]
  width: number
  height: number
}

export type MapShow = "attention" | "all"

const ENDED = new Set(["done", "short-closed", "cancelled"])

export function buildMap({
  orders,
  receipts,
  links,
  bills,
  show,
  opened,
  unfolded,
  vendorOpen,
}: {
  orders: PurchaseOrder[]
  receipts: ReceiptNote[]
  links: LineLink[]
  bills: PurchaseBill[]
  show: MapShow
  /** Order cards opened into their lines. */
  opened: Set<string>
  /** Vendors whose finished orders are drawn even under Needs attention. */
  unfolded: Set<string>
  /** Vendors someone opened or folded by hand, over the default. */
  vendorOpen: Map<string, boolean>
}): PurchasesMap {
  const nodes: MapNode[] = []
  const edges: MapEdge[] = []
  const vendors = [...new Set(orders.map((po) => po.vendorId))]
  const clusters = vendors.map((vendorId) => {
    const vendorOrders = orders.filter((po) => po.vendorId === vendorId)
    const draw = (folding: boolean) =>
      buildVendor(vendorId, {
        orders: vendorOrders,
        receipts,
        links,
        bills,
        folding,
        opened,
      })
    const full = draw(show === "attention" && !unfolded.has(vendorId))
    // Under Needs attention a vendor with nothing to do folds to one row;
    // Everything draws every vendor out.
    const open =
      vendorOpen.get(vendorId) ?? (show === "all" || full.severity <= 1)
    if (open) return full
    // The row counts every document, finished chains included.
    return { ...collapseVendor(vendorId, draw(false), vendorOrders, links), severity: full.severity }
  })
  // Red first, then amber, then the rest; newest order first within each.
  clusters.sort((a, b) => a.severity - b.severity || b.latest - a.latest)
  let top = 0
  for (const cluster of clusters) {
    for (const node of cluster.nodes) nodes.push({ ...node, y: node.y + top })
    for (const edge of cluster.edges)
      edges.push({ ...edge, y1: edge.y1 + top, y2: edge.y2 + top })
    top += cluster.height + SIZE.vendorGap
  }
  return {
    nodes,
    edges,
    width: COLUMN_X[4] + SIZE.payW,
    height: Math.max(0, top - SIZE.vendorGap),
  }
}

type Cluster = ReturnType<typeof buildVendor>

/** A vendor folded to one row: how many of each document, nothing more. */
function collapseVendor(
  vendorId: string,
  full: Cluster,
  orders: PurchaseOrder[],
  links: LineLink[]
): Cluster {
  const of = <K extends MapNode["kind"]>(kind: K) =>
    full.nodes.filter(
      (node): node is Extract<MapNode, { kind: K }> => node.kind === kind
    )
  const vendor = of("vendor")[0]
  const open = orders.filter(
    (po) => !ENDED.has(statusOf(po, links)) && po.state !== "draft"
  ).length
  const drafts = orders.filter((po) => po.state === "draft").length
  const grns = of("grn").length
  const bills = of("bill").length
  const pays = of("pay")
  const unpaid = pays.filter((p) => p.bill.paymentStatus !== "paid").length
  const texts = [
    [
      plural(orders.length, "order"),
      open ? `${open} open` : drafts ? plural(drafts, "draft") : "",
    ]
      .filter(Boolean)
      .join(" · "),
    grns ? plural(grns, "receipt note") : "No receipt notes",
    bills ? plural(bills, "bill") : "No bills",
    unpaid ? `${unpaid} unpaid` : pays.length ? "All paid" : "—",
  ]
  const group = `${vendorId}:summary`
  const y = (SIZE.h - SIZE.small) / 2
  const summaries: MapNode[] = texts.map((text, i) => ({
    id: `summary:${vendorId}:${i + 1}`,
    kind: "summary",
    text,
    column: i + 1,
    vendorId,
    group,
    x: COLUMN_X[i + 1],
    y,
    w: COLUMN_W[i + 1],
    h: SIZE.small,
  }))
  const head: MapNode = { ...vendor, y: 0, collapsed: true }
  const chain = [head, ...summaries]
  const edges: MapEdge[] = chain.slice(1).map((node, i) => {
    const prev = chain[i]
    return {
      id: `${prev.id}>${node.id}`,
      from: prev.id,
      to: node.id,
      tone: "quiet",
      dashed: false,
      group,
      x1: prev.x + prev.w,
      y1: prev.y + prev.h / 2,
      x2: node.x,
      y2: node.y + node.h / 2,
    }
  })
  return { ...full, nodes: chain, edges, height: SIZE.h }
}

function buildVendor(
  vendorId: string,
  {
    orders,
    receipts,
    links,
    bills,
    folding,
    opened,
  }: {
    orders: PurchaseOrder[]
    receipts: ReceiptNote[]
    links: LineLink[]
    bills: PurchaseBill[]
    folding: boolean
    opened: Set<string>
  }
) {
  // Chains: documents joined by any link, plus bills in review that quote
  // an order (they aren't linked until they're approved).
  const parent = new Map<string, string>()
  const find = (id: string): string => {
    const p = parent.get(id) ?? id
    if (p === id) return id
    const root = find(p)
    parent.set(id, root)
    return root
  }
  const join = (a: string, b: string) => parent.set(find(a), find(b))
  const ids = new Set(orders.map((po) => po.id))
  const mine = links.filter((l) => ids.has(l.to.docId))
  const grnIds = new Set(
    mine.filter((l) => l.from.kind === "grn").map((l) => l.from.docId)
  )
  const chainLinks = links.filter(
    (l) => ids.has(l.to.docId) || grnIds.has(l.to.docId)
  )
  chainLinks.forEach((l) => join(l.from.docId, l.to.docId))
  const reviews = bills
    .filter((bill) => bill.status === "review" && bill.vendorId === vendorId)
    .flatMap((bill) => {
      const quoted = ordersByRef(orders, vendorId, bill.voucher.poNo)
      quoted.forEach((po) => join(bill.id, po.id))
      return quoted.length ? [{ bill, quoted }] : []
    })
  // Does this vendor's goods come in on receipt notes? Then a bill with no
  // receipt note is early; otherwise it's a 2-way match, which is fine.
  const usesReceipts = grnIds.size > 0

  const byChain = new Map<string, PurchaseOrder[]>()
  for (const po of orders) {
    const root = find(po.id)
    byChain.set(root, [...(byChain.get(root) ?? []), po])
  }
  const chains = [...byChain.entries()].map(([root, pos]) => ({
    root,
    pos: pos.sort((a, b) => b.poNo.localeCompare(a.poNo)),
  }))
  const finished = (chain: (typeof chains)[number]) =>
    chain.pos.every((po) => ENDED.has(statusOf(po, links))) &&
    !reviews.some((r) => find(r.bill.id) === chain.root)
  const shown = chains.filter((chain) => !(folding && finished(chain)))
  const folded = chains.length - shown.length
  shown.sort((a, b) => b.pos[0].poNo.localeCompare(a.pos[0].poNo))

  const nodes: MapNode[] = []
  const edges: MapEdge[] = []
  let severity = 2
  let top = 0

  // A bill and the payment beside it.
  const billNode = (
    bill: PurchaseBill,
    review: boolean,
    box: Omit<Box, "id" | "h">,
    quoted: PurchaseOrder[] = []
  ): MapNode => {
    const checks = billChecks(bill, links, orders, quoted)
    const own = links.filter((l) => l.from.docId === bill.id)
    const note = billNote(bill, checks, {
      po: review ? quoted.length > 0 : own.some((l) => l.to.kind === "po"),
      grn: own.some((l) => l.to.kind === "grn"),
    })
    if (note.tone === "red") severity = 0
    else if (note.tone === "amber") severity = Math.min(severity, 1)
    return {
      ...box,
      id: bill.id,
      kind: "bill",
      bill,
      review,
      note,
      x: COLUMN_X[3],
      h: SIZE.h,
    }
  }
  const payNode = (bill: PurchaseBill, group: string): MapNode => {
    const p = payment(bill)
    return {
      id: `pay:${bill.id}`,
      kind: "pay",
      bill,
      text: p.text,
      tone: p.tone,
      vendorId,
      group,
      x: COLUMN_X[4],
      y: 0,
      w: SIZE.payW,
      h: SIZE.small,
    }
  }

  for (const chain of shown) {
    const group = `${vendorId}:${chain.root}`
    const box = { vendorId, group, w: SIZE.w, x: 0, y: 0 }
    const poNodes: MapNode[] = chain.pos.map((po) => {
      const lines = traceOrder(po, links, receipts)
      const isOpen = opened.has(po.id)
      return {
        ...box,
        id: po.id,
        kind: "po",
        po,
        lines,
        opened: isOpen,
        left: orderLeft(po, links),
        x: COLUMN_X[1],
        h: SIZE.h + (isOpen ? lines.length * SIZE.line + 8 : 0),
      }
    })
    const poOf = (id: string) => chain.pos.find((po) => po.id === id)
    const inChain = chainLinks.filter((l) => find(l.from.docId) === chain.root)

    // Lines billed past what came in, so their branches turn red.
    const over = new Map<string, { qty: number; unit: string }>()
    for (const node of poNodes)
      if (node.kind === "po")
        node.lines.forEach((line) => {
          if (!line.over) return
          over.set(`${node.id}:${line.lineId}`, {
            qty: line.over.qty,
            unit: unitOf(line.itemId),
          })
          if (line.over.severity === "red") severity = 0
          else severity = Math.min(severity, 1)
        })
    const lineIndex = (poId: string, lineId: string) => {
      const node = poNodes.find((p) => p.id === poId)
      return node?.kind === "po" && node.opened
        ? node.lines.findIndex((l) => l.lineId === lineId)
        : -1
    }

    // Middle column: receipt notes, and orders with nothing against them.
    const grnNodes: MapNode[] = [
      ...new Set(
        inChain.filter((l) => l.from.kind === "grn").map((l) => l.from.docId)
      ),
    ].flatMap((id) => {
      const grn = receipts.find((r) => r.id === id)
      return grn
        ? [
            {
              ...box,
              id,
              kind: "grn" as const,
              grn,
              left: receiptLeft(grn, links, orders),
              x: COLUMN_X[2],
              h: SIZE.h,
            },
          ]
        : []
    })
    const gapsMid: MapNode[] = chain.pos.flatMap((po) => {
      if (inChain.some((l) => l.to.docId === po.id)) return []
      if (reviews.some((r) => r.quoted.includes(po)) && po.state !== "draft")
        return []
      const status = statusOf(po, links)
      if (status === "cancelled" || status === "short-closed") return []
      // Goods not in yet: late against the delivery date turns amber.
      const late = po.expectedDate ? daysSince(po.expectedDate) : undefined
      let text = "Not raised yet"
      let tone: "quiet" | "wait" = "quiet"
      if (po.state !== "draft") {
        text = "Nothing received yet"
        if (late !== undefined && late > 0) {
          text = `Nothing received · ${plural(late, "day")} late`
          tone = "wait"
          severity = Math.min(severity, 1)
        } else if (late !== undefined)
          text = `Nothing received · due ${late === 0 ? "today" : `in ${plural(-late, "day")}`}`
      }
      return [
        {
          ...box,
          id: `gap:po:${po.id}`,
          kind: "gap" as const,
          text,
          tone,
          x: COLUMN_X[2],
          h: SIZE.small,
        },
      ]
    })

    // Right column: approved bills, bills in review, receipts not billed.
    const billIds = [
      ...new Set(
        inChain.filter((l) => l.from.kind === "bill").map((l) => l.from.docId)
      ),
    ]
    const billNodes: MapNode[] = [
      ...billIds.flatMap((id) => {
        const bill = bills.find((b) => b.id === id)
        return bill ? [billNode(bill, false, box)] : []
      }),
      ...reviews
        .filter((r) => find(r.bill.id) === chain.root)
        .map((r) => {
          severity = Math.min(severity, 1)
          return billNode(r.bill, true, box, r.quoted)
        }),
    ]
    const gapsRight: MapNode[] = grnNodes.flatMap((node) => {
      if (
        node.kind !== "grn" ||
        receiptStatus(node.grn, links) !== "awaiting-bill"
      )
        return []
      severity = Math.min(severity, 1)
      const age = daysSince(node.grn.date)
      return [
        {
          ...box,
          id: `gap:grn:${node.id}`,
          kind: "gap" as const,
          text: `No bill yet · ${age <= 0 ? "today" : plural(age, "day")}`,
          tone: age >= AGE.late ? ("over" as const) : ("wait" as const),
          x: COLUMN_X[3],
          h: SIZE.small,
        },
      ]
    })
    // Payments: one per approved bill, from Tally's payment vouchers.
    const payNodes: MapNode[] = billNodes.flatMap((node) =>
      node.kind === "bill" && !node.review ? [payNode(node.bill, group)] : []
    )

    // Branches, before positions: endpoints are filled in after layout.
    type Draft = Omit<MapEdge, "x1" | "y1" | "x2" | "y2"> & {
      line: number
      qty: number
      units: Set<string>
    }
    const drafts = new Map<string, Draft>()
    const add = (
      from: string,
      to: string,
      line: number,
      tone: EdgeTone,
      dashed: boolean,
      qty = 0,
      unit = "",
      label?: string
    ) => {
      const id = `${from}>${to}#${line}`
      const seen = drafts.get(id)
      if (seen) {
        seen.qty += qty
        if (qty) seen.units.add(unit)
        if (tone === "over") seen.tone = "over"
        if (label) seen.label = label
        return
      }
      drafts.set(id, {
        id,
        from,
        to,
        line,
        tone,
        dashed,
        group,
        qty,
        units: new Set(qty ? [unit] : []),
        label,
      })
    }
    const unitAt = (poId: string, lineId: string) => {
      const node = poNodes.find((p) => p.id === poId)
      const line =
        node?.kind === "po"
          ? node.lines.find((l) => l.lineId === lineId)
          : undefined
      return poOf(poId) && line ? unitOf(line.itemId) : ""
    }
    // A branch that skips the receipt-note column runs through a lane of
    // its own there, so it never passes behind a receipt note.
    const vias: MapNode[] = []
    const viaQty = new Map<string, { qty: number; units: Set<string> }>()
    const lane = (
      from: string,
      to: string,
      line: number,
      tone: EdgeTone,
      qty: number,
      unit: string,
      text: string
    ) => {
      const id = `via:${from}>${to}#${line}`
      if (!vias.some((v) => v.id === id))
        vias.push({
          ...box,
          id,
          kind: "via",
          text,
          tone,
          x: COLUMN_X[2],
          h: 24,
        })
      const via = vias.find((v) => v.id === id)!
      if (via.kind === "via" && tone === "over") via.tone = "over"
      const seen = viaQty.get(id) ?? { qty: 0, units: new Set<string>() }
      seen.qty += qty
      if (qty) seen.units.add(unit)
      viaQty.set(id, seen)
      add(from, id, line, tone, true)
      add(id, to, -1, tone, true)
    }
    for (const l of inChain) {
      if (l.from.kind === "grn" && l.to.kind === "po")
        add(
          l.to.docId,
          l.from.docId,
          lineIndex(l.to.docId, l.to.lineId),
          "plain",
          false,
          l.qty,
          unitAt(l.to.docId, l.to.lineId)
        )
      if (l.from.kind === "bill" && l.to.kind === "grn") {
        // The PO line behind the receipt line, for the colour.
        const behind = inChain.find(
          (g) => g.from.docId === l.to.docId && g.from.lineId === l.to.lineId
        )
        const key = behind ? `${behind.to.docId}:${behind.to.lineId}` : ""
        add(
          l.to.docId,
          l.from.docId,
          -1,
          over.has(key) ? "over" : "plain",
          false,
          l.qty,
          behind ? unitAt(behind.to.docId, behind.to.lineId) : ""
        )
      }
      if (l.from.kind === "bill" && l.to.kind === "po") {
        const viaGrn = inChain.some(
          (g) =>
            g.from.docId === l.from.docId &&
            g.from.lineId === l.from.lineId &&
            g.to.kind === "grn"
        )
        if (viaGrn) continue
        const key = `${l.to.docId}:${l.to.lineId}`
        // Early only where receipt notes are the vendor's habit; a vendor
        // that never sends goods through one is matched 2-way, on purpose.
        const early = usesReceipts
        if (early || over.has(key)) severity = Math.min(severity, 1)
        lane(
          l.to.docId,
          l.from.docId,
          lineIndex(l.to.docId, l.to.lineId),
          over.has(key) ? "over" : early ? "wait" : "quiet",
          l.qty,
          unitAt(l.to.docId, l.to.lineId),
          early ? "no receipt yet" : "2-way match"
        )
      }
    }
    for (const r of reviews)
      if (find(r.bill.id) === chain.root)
        r.quoted.forEach((po) =>
          lane(po.id, r.bill.id, -1, "quiet", 0, "", "in review")
        )
    for (const gap of gapsMid)
      add(gap.id.replace("gap:po:", ""), gap.id, -1, "quiet", true)
    for (const gap of gapsRight)
      add(
        gap.id.replace("gap:grn:", ""),
        gap.id,
        -1,
        gap.kind === "gap" && gap.tone === "over" ? "over" : "wait",
        true
      )
    for (const pay of payNodes)
      if (pay.kind === "pay")
        add(
          pay.bill.id,
          pay.id,
          -1,
          pay.tone === "done" ? "plain" : pay.tone === "wait" ? "wait" : "quiet",
          pay.tone !== "done"
        )

    // Every branch that carried goods says how much: with its unit when
    // it's one item, as a bare figure on an opened order's line branches.
    for (const draft of drafts.values()) {
      if (!draft.qty || draft.to.startsWith("via:")) continue
      if (draft.line >= 0) {
        draft.label = `${n(draft.qty)}${draft.label ? ` · ${draft.label}` : ""}`
        continue
      }
      if (draft.units.size === 1)
        draft.label = `${n(draft.qty)} ${[...draft.units][0]}`.trim()
    }
    for (const via of vias) {
      const seen = viaQty.get(via.id)
      if (via.kind === "via" && seen?.qty && seen.units.size === 1)
        via.text = `${n(seen.qty)} ${[...seen.units][0]} · ${via.text}`
    }
    for (const [key, o] of over) {
      const poId = key.split(":")[0]
      const via = vias.find(
        (v) =>
          v.kind === "via" &&
          v.tone === "over" &&
          v.id.startsWith(`via:${poId}>`)
      )
      if (via?.kind === "via") {
        via.text = `+${n(o.qty)} ${o.unit} over`.replace("  ", " ")
        continue
      }
      const edge = [...drafts.values()].find(
        (d) =>
          d.tone === "over" &&
          (d.from === poId ||
            inChain.some((g) => g.from.docId === d.from && g.to.docId === poId))
      )
      if (edge) edge.label = `+${n(o.qty)} ${o.unit} over`.replace("  ", " ")
    }

    // Positions: orders stacked, each later column pulled toward what
    // feeds it, then the orders pulled back toward what they feed.
    const anchor = (node: MapNode, line: number) =>
      line >= 0
        ? node.y + SIZE.h + line * SIZE.line + SIZE.line / 2
        : node.y + node.h / 2
    const all = [
      ...poNodes,
      ...grnNodes,
      ...gapsMid,
      ...vias,
      ...billNodes,
      ...gapsRight,
      ...payNodes,
    ]
    const get = (id: string) => all.find((node) => node.id === id)!
    const list = [...drafts.values()]
    const fed = (node: MapNode) => {
      const into = list.filter((d) => d.to === node.id)
      return into.length
        ? into.reduce((s, d) => s + anchor(get(d.from), d.line), 0) /
            into.length
        : Infinity
    }
    const feeds = (node: MapNode) => {
      const out = list.filter((d) => d.from === node.id)
      return out.length
        ? out.reduce((s, d) => s + get(d.to).y + get(d.to).h / 2, 0) /
            out.length
        : node.y + node.h / 2
    }
    let y = 0
    for (const node of poNodes) {
      node.y = y
      y += node.h + SIZE.gap
    }
    const mid = [...grnNodes, ...gapsMid, ...vias]
    const right = [...billNodes, ...gapsRight]
    for (let pass = 0; pass < 2; pass++) {
      settle(mid, fed)
      settle(right, fed)
      settle(payNodes, fed)
      if (pass === 0) settle(poNodes, feeds)
    }
    const minY = Math.min(...all.map((node) => node.y))
    all.forEach((node) => (node.y += top - minY))
    const bottom = Math.max(...all.map((node) => node.y + node.h))

    nodes.push(...all)
    edges.push(...place(list, get, anchor))
    top = bottom + SIZE.chainGap
  }

  // Bills from this vendor that no order holds yet: in review with no PO
  // quoted, or approved without anyone deciding, where an open order
  // carries their items. They run from the vendor through a lane in the
  // order column that says which order they look like. A bill marked not
  // ordered is a normal purchase and stays off the map (PRD).
  const linked = new Set(links.map((l) => l.from.docId))
  const quotedIds = new Set(reviews.map((r) => r.bill.id))
  const loose = bills
    .filter(
      (bill) =>
        bill.vendorId === vendorId &&
        !linked.has(bill.id) &&
        !quotedIds.has(bill.id) &&
        (bill.status === "review" ||
          (bill.status === "approved" && bill.voucher.orderIds === undefined))
    )
    .map((bill) => ({
      bill,
      // An order raised after the bill can't be what it billed.
      like: suggestOrders(orders, links, voucherOf(bill), 3).find(
        (s) =>
          !s.po.poDate ||
          !bill.billDate ||
          s.po.poDate.getTime() <= bill.billDate.getTime()
      )?.po,
    }))
    .filter(({ bill, like }) => bill.status === "review" || like)
    .sort(
      (a, b) =>
        (b.bill.billDate?.getTime() ?? 0) - (a.bill.billDate?.getTime() ?? 0)
    )
  const LOOSE_MAX = 3
  const looseVias: MapNode[] = []
  for (const { bill, like } of loose.slice(0, LOOSE_MAX)) {
    severity = Math.min(severity, 1)
    const group = `${vendorId}:loose:${bill.id}`
    const box = { vendorId, group, w: SIZE.w, x: 0, y: top }
    const via: MapNode = {
      ...box,
      id: `via:loose:${bill.id}`,
      kind: "via",
      text: like ? `no PO · looks like ${like.poNo.split("/").at(-1)}` : "no PO linked",
      tone: like ? "wait" : "quiet",
      x: COLUMN_X[1],
      y: top + (SIZE.h - 24) / 2,
      h: 24,
    }
    const node = billNode(bill, bill.status === "review", box)
    node.y = top
    // Approved, but nobody said which order (or that there was none).
    if (node.kind === "bill" && !node.review)
      node.note = { text: "No order linked", tone: "amber", detail: [] }
    const pay = bill.status === "approved" ? payNode(bill, group) : undefined
    if (pay) pay.y = top + (SIZE.h - SIZE.small) / 2
    const row = [via, node, ...(pay ? [pay] : [])]
    nodes.push(...row)
    looseVias.push(via)
    const get = (id: string) => row.find((r) => r.id === id)!
    const drafts = [
      { id: `${via.id}>${bill.id}`, from: via.id, to: bill.id, line: -1, tone: (like ? "wait" : "quiet") as EdgeTone, dashed: true, group },
      ...(pay
        ? [{ id: `${bill.id}>${pay.id}`, from: bill.id, to: pay.id, line: -1, tone: (pay.kind === "pay" && pay.tone === "done" ? "plain" : "quiet") as EdgeTone, dashed: pay.kind === "pay" && pay.tone !== "done", group }]
        : []),
    ]
    edges.push(...place(drafts, get, (node) => node.y + node.h / 2))
    top += SIZE.h + SIZE.gap
  }
  if (loose.length > LOOSE_MAX) {
    nodes.push({
      id: `gap:loose:${vendorId}`,
      kind: "gap",
      text: `+${loose.length - LOOSE_MAX} more bills without a PO`,
      tone: "quiet",
      vendorId,
      group: `${vendorId}:loose`,
      x: COLUMN_X[3],
      y: top,
      w: SIZE.w,
      h: SIZE.small,
    })
    top += SIZE.small + SIZE.gap
  }
  if (loose.length) top += SIZE.chainGap - SIZE.gap

  // Finished chains fold into one line under the open work.
  if (folded > 0) {
    nodes.push({
      id: `fold:${vendorId}`,
      kind: "fold",
      count: chains
        .filter((chain) => folding && finished(chain))
        .reduce((s, chain) => s + chain.pos.length, 0),
      vendorId,
      group: `${vendorId}:fold`,
      x: COLUMN_X[1],
      y: top,
      w: SIZE.w,
      h: SIZE.small,
    })
    top += SIZE.small + SIZE.chainGap
  }
  const height = Math.max(SIZE.h, top - SIZE.chainGap)

  // The vendor sits level with the middle of its orders.
  const level = [
    ...nodes.filter((node) => node.kind === "po" || node.kind === "fold"),
    ...looseVias,
  ]
  const centre = level.length
    ? (Math.min(...level.map((node) => node.y)) +
        Math.max(...level.map((node) => node.y + node.h))) /
      2
    : height / 2
  const open = orders.filter(
    (po) => !ENDED.has(statusOf(po, links)) && po.state !== "draft"
  )
  const vendor: MapNode = {
    id: `vendor:${vendorId}`,
    kind: "vendor",
    open: open.length,
    ordered: open.reduce((s, po) => s + po.amount, 0),
    collapsed: false,
    attention: severity <= 1,
    vendorId,
    group: vendorId,
    x: 0,
    y: centre - SIZE.h / 2,
    w: SIZE.vendorW,
    h: SIZE.h,
  }
  for (const node of level)
    edges.push({
      id: `${vendor.id}>${node.id}`,
      from: vendor.id,
      to: node.id,
      tone: node.kind === "via" ? node.tone : "quiet",
      dashed: node.kind === "via",
      group: node.group,
      x1: vendor.x + vendor.w,
      y1: centre,
      x2: node.x,
      y2: node.kind === "po" ? node.y + SIZE.h / 2 : node.y + node.h / 2,
    })

  return {
    nodes: [vendor, ...nodes],
    edges,
    height,
    severity,
    latest: Math.max(...orders.map((po) => po.poDate?.getTime() ?? 0)),
  }
}

/** Stacks a column in the order its cards want to sit, without overlaps. */
function settle(column: MapNode[], want: (node: MapNode) => number) {
  const order = column
    .map((node, i) => ({ node, want: want(node), i }))
    .sort((a, b) => a.want - b.want || a.i - b.i)
  let floor = -Infinity
  for (const { node, want: center } of order) {
    const free = Number.isFinite(floor) ? floor : 0
    const y = Number.isFinite(center) ? center - node.h / 2 : free
    node.y = Number.isFinite(floor) ? Math.max(y, floor) : y
    floor = node.y + node.h + SIZE.gap
  }
  column.splice(0, column.length, ...order.map((o) => o.node))
}

/** Branch drafts to drawn edges, once their cards have positions. */
function place(
  list: (Omit<MapEdge, "x1" | "y1" | "x2" | "y2"> & { line: number })[],
  get: (id: string) => MapNode,
  anchor: (node: MapNode, line: number) => number
): MapEdge[] {
  return list.map((d) => {
    const a = get(d.from)
    const b = get(d.to)
    return {
      id: d.id,
      from: d.from,
      to: d.to,
      tone: d.tone,
      dashed: d.dashed,
      label: d.label,
      group: d.group,
      x1: a.x + a.w,
      y1: anchor(a, d.line),
      x2: b.x,
      y2: b.y + b.h / 2,
    }
  })
}

