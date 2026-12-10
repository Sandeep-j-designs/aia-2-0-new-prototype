"use client"

import * as React from "react"

import { CURRENT_USER, type Editor } from "@/lib/purchases/bills"
import { findOption } from "@/lib/options"
import { items as itemMasters } from "@/lib/purchase-voucher/masters"
import { linkId, type LineLink } from "@/lib/purchase-orders/links"
import {
  canCancel,
  canShortClose,
  orderTotals,
  poId,
  seedProcurement,
  type OrderState,
  type PurchaseOrder,
} from "@/lib/purchase-orders/orders"
import { billLinks, type Pair } from "@/lib/purchase-orders/matching"
import { type ReceiptForm } from "@/lib/purchase-orders/receipt"
import { grnId, type ReceiptNote } from "@/lib/purchase-orders/receipt-notes"
import type { PurchaseOrderForm } from "@/lib/purchase-orders/schema"
import type { PurchaseVoucher } from "@/lib/purchase-voucher/schema"

/** How long the prototype pretends Tally takes to answer. */
const SYNC_MS = 1800

/** The Linde stock item fails in Tally until it's fixed (demo). */
const LINDE_ERROR =
  "Tally says the stock item “Nitrogen gas cylinder” has no unit set."

type Procurement = {
  orders: PurchaseOrder[]
  receipts: ReceiptNote[]
  /** Line-level links between receipt notes, bills and orders. */
  links: LineLink[]
  get: (id: string) => PurchaseOrder | undefined
  getReceipt: (id: string) => ReceiptNote | undefined
  /** A new order: open on Save, or a draft. Returns it with its id. */
  create: (order: PurchaseOrderForm, state: "open" | "draft") => PurchaseOrder
  /** Saves edits; a draft saved for real becomes open. */
  save: (id: string, order: PurchaseOrderForm, state: "open" | "draft") => void
  cancel: (id: string, reason: string) => void
  /** Closes a part-done order; what's left is pre-closed in Tally. */
  shortClose: (id: string, reason: string) => void
  hold: (id: string, reason: string) => void
  resume: (id: string) => void
  remove: (ids: string[]) => void
  /**
   * Records a receipt note. `rows` are the PO lines the form's lines are
   * for, in order: one order's, or a vendor's across several.
   */
  receive: (
    vendorId: string,
    rows: { po: PurchaseOrder; poLineId: string; itemId: string }[],
    receipt: ReceiptForm
  ) => ReceiptNote
  /**
   * An approved bill's links: replaces whatever it linked before. Each
   * line goes to the order it's paired with; no pairs means an unordered
   * purchase, so it just unlinks.
   */
  linkBill: (
    bill: { id: string; voucherNo: string; date: Date },
    voucher: PurchaseVoucher,
    pairs: Record<number, Pair>
  ) => void
  /** A deleted bill gives its quantities back to the order. */
  unlinkBill: (billId: string) => void
  /** Resolves with the orders Tally refused. */
  sync: (ids: string[]) => Promise<PurchaseOrder[]>
  /** Resolves with the receipt notes Tally refused. */
  syncReceipts: (ids: string[]) => Promise<ReceiptNote[]>
}

const OrdersContext = React.createContext<Procurement | null>(null)

let lineCounter = 0

/**
 * Gives every item line a stable id, so links survive edits. New lines and
 * lines copied with Duplicate row (which carry the original's id) get a
 * fresh one.
 */
function withLineIds(order: PurchaseOrderForm): PurchaseOrderForm {
  const seen = new Set<string>()
  return {
    ...order,
    items: order.items.map((line) => {
      if (line.lineId && !seen.has(line.lineId)) {
        seen.add(line.lineId)
        return line
      }
      const lineId = `line-${Date.now().toString(36)}-${lineCounter++}`
      seen.add(lineId)
      return { ...line, lineId }
    }),
  }
}

// DEV: replace the in-memory lists with the purchase order, receipt note and
// link APIs.
export function OrdersProvider({ children }: { children: React.ReactNode }) {
  const [seed] = React.useState(seedProcurement)
  const [orders, setOrders] = React.useState(seed.orders)
  const [receipts, setReceipts] = React.useState(seed.receipts)
  const [links, setLinks] = React.useState(seed.links)
  const ordersRef = React.useRef(orders)
  const receiptsRef = React.useRef(receipts)
  React.useEffect(() => {
    ordersRef.current = orders
    receiptsRef.current = receipts
  }, [orders, receipts])

  const patch = React.useCallback(
    (ids: string[], change: (po: PurchaseOrder) => Partial<PurchaseOrder>) =>
      setOrders((list) =>
        list.map((po) => (ids.includes(po.id) ? { ...po, ...change(po) } : po))
      ),
    []
  )
  const patchReceipts = React.useCallback(
    (ids: string[], change: (grn: ReceiptNote) => Partial<ReceiptNote>) =>
      setReceipts((list) =>
        list.map((grn) =>
          ids.includes(grn.id) ? { ...grn, ...change(grn) } : grn
        )
      ),
    []
  )

  const value = React.useMemo<Procurement>(() => {
    const event = (text: string, by: Editor = CURRENT_USER) => ({
      at: new Date(),
      by,
      text,
    })
    const fromForm = (order: PurchaseOrderForm) => ({
      poNo: order.poNo,
      vendorId: order.vendorId,
      poDate: order.poDate,
      expectedDate: order.expectedDate,
      amount: orderTotals(order).total,
      order,
      lastEditedBy: CURRENT_USER,
      lastEditedAt: new Date(),
    })
    const savedText = (before: OrderState | null, after: "open" | "draft") =>
      after === "draft"
        ? before === null
          ? "Saved as a draft"
          : "Draft updated"
        : before === "open"
          ? "Order changed"
          : "Raised"

    /** Pretends to send to Tally; the Linde stock item always fails. */
    function pretendSync<T extends { id: string; vendorId: string }>(
      ids: string[],
      current: () => T[],
      mark: (ids: string[], change: (doc: T) => Partial<T>) => void,
      syncedText: (doc: T) => string
    ) {
      mark(ids, () => ({ syncStatus: "syncing", syncError: undefined }) as unknown as Partial<T>)
      return new Promise<T[]>((resolve) =>
        setTimeout(() => {
          const failing = ids.filter(
            (id) =>
              current().find((doc) => doc.id === id)?.vendorId ===
              "linde-india"
          )
          mark(
            failing,
            () => ({ syncStatus: "failed", syncError: LINDE_ERROR }) as unknown as Partial<T>
          )
          mark(
            ids.filter((id) => !failing.includes(id)),
            (doc) =>
              ({
                syncStatus: "synced",
                history: [
                  event(syncedText(doc)),
                  ...(doc as unknown as { history: unknown[] }).history,
                ],
              }) as unknown as Partial<T>
          )
          resolve(current().filter((doc) => failing.includes(doc.id)))
        }, SYNC_MS)
      )
    }

    return {
      orders,
      receipts,
      links,
      get: (id) => orders.find((po) => po.id === id),
      getReceipt: (id) => receipts.find((grn) => grn.id === id),
      create: (form, state) => {
        const order = withLineIds(form)
        const po: PurchaseOrder = {
          id: `${poId(order.poNo)}-${Date.now()}`,
          state,
          raisedBy: CURRENT_USER,
          syncStatus: "not-synced",
          rev: 1,
          history: [event(savedText(null, state))],
          ...fromForm(order),
        }
        setOrders((list) => [po, ...list])
        return po
      },
      save: (id, form, state) =>
        patch([id], (po) => ({
          ...fromForm(withLineIds(form)),
          state,
          rev: po.state === "draft" ? po.rev : po.rev + 1,
          // A changed order has to go to Tally again.
          syncStatus: "not-synced",
          syncError: undefined,
          history: [event(savedText(po.state, state)), ...po.history],
        })),
      cancel: (id, reason) =>
        patch([id], (po) =>
          canCancel(po, links)
            ? {
                state: "cancelled",
                cancelReason: reason,
                syncStatus:
                  po.syncStatus === "synced" ? "not-synced" : po.syncStatus,
                lastEditedBy: CURRENT_USER,
                lastEditedAt: new Date(),
                history: [event(`Cancelled: ${reason}`), ...po.history],
              }
            : {}
        ),
      shortClose: (id, reason) =>
        patch([id], (po) =>
          canShortClose(po, links)
            ? {
                state: "short-closed",
                closeReason: reason,
                syncStatus:
                  po.syncStatus === "synced" ? "not-synced" : po.syncStatus,
                lastEditedBy: CURRENT_USER,
                lastEditedAt: new Date(),
                history: [event(`Closed short: ${reason}`), ...po.history],
              }
            : {}
        ),
      hold: (id, reason) =>
        patch([id], (po) =>
          po.state === "open"
            ? {
                state: "on-hold",
                holdReason: reason || undefined,
                lastEditedBy: CURRENT_USER,
                lastEditedAt: new Date(),
                history: [
                  event(reason ? `Put on hold: ${reason}` : "Put on hold"),
                  ...po.history,
                ],
              }
            : {}
        ),
      resume: (id) =>
        patch([id], (po) =>
          po.state === "on-hold"
            ? {
                state: "open",
                holdReason: undefined,
                lastEditedBy: CURRENT_USER,
                lastEditedAt: new Date(),
                history: [event("Taken off hold"), ...po.history],
              }
            : {}
        ),
      remove: (ids) =>
        setOrders((list) => list.filter((po) => !ids.includes(po.id))),
      receive: (vendorId, rows, receipt) => {
        const id = grnId(receipt.receiptNo)
        const counted = receipt.lines.flatMap((line, index) => {
          const accepted = Number(line.accepted) || 0
          const rejected = Number(line.rejected) || 0
          const row = rows[index]
          if (!row || (accepted === 0 && rejected === 0)) return []
          return [{ row, accepted, rejected, reason: line.reason.trim() }]
        })
        const orderNos = [...new Set(counted.map((c) => c.row.po.poNo))]
        const grn: ReceiptNote = {
          id,
          grnNo: receipt.receiptNo,
          date: receipt.receiptDate,
          vendorId,
          godownId: receipt.godownId,
          challanNo: receipt.challanNo.trim() || undefined,
          challanDate: receipt.challanDate,
          vehicleNo: receipt.vehicleNo.trim() || undefined,
          notes: receipt.notes.trim() || undefined,
          lines: counted.map((line, index) => ({
            lineId: `${id}-l${index + 1}`,
            itemId: line.row.itemId,
            received: line.accepted + line.rejected,
            accepted: line.accepted,
            rejected: line.rejected,
            reason: line.rejected > 0 ? line.reason : undefined,
          })),
          recordedBy: CURRENT_USER,
          syncStatus: "not-synced",
          rev: 1,
          history: [event(`Received against ${orderNos.join(", ")}`)],
        }
        // Every counted line links to its PO line, but only accepted goods
        // fulfil it: a line turned back entirely links with 0, so the
        // receipt note still shows on the order.
        const newLinks: LineLink[] = counted.map((line, index) => ({
          id: linkId(),
          from: {
            kind: "grn",
            docId: id,
            docNo: grn.grnNo,
            lineId: grn.lines[index].lineId,
          },
          to: {
            kind: "po",
            docId: line.row.po.id,
            docNo: line.row.po.poNo,
            lineId: line.row.poLineId,
          },
          qty: line.accepted,
          date: grn.date,
        }))
        setReceipts((list) => [grn, ...list])
        setLinks((list) => [...list, ...newLinks])
        const byOrder = new Map<string, typeof counted>()
        counted.forEach((line) =>
          byOrder.set(line.row.po.id, [
            ...(byOrder.get(line.row.po.id) ?? []),
            line,
          ])
        )
        byOrder.forEach((lines, orderId) => {
          const rejected = lines.filter((line) => line.rejected > 0)
          patch([orderId], (order) => ({
            lastEditedBy: CURRENT_USER,
            lastEditedAt: new Date(),
            history: [
              event(
                rejected.length
                  ? `Goods received on ${grn.grnNo}, ${rejected
                      .map(
                        (line) =>
                          `${line.rejected.toLocaleString("en-IN")} ${
                            findOption(itemMasters, line.row.itemId)?.unit ??
                            ""
                          } rejected`
                      )
                      .join(", ")}`
                  : `Goods received on ${grn.grnNo}`
              ),
              ...order.history,
            ],
          }))
        })
        return grn
      },
      linkBill: (bill, voucher, pairs) => {
        const before = links.filter((link) => link.from.docId === bill.id)
        const kept = links.filter((link) => link.from.docId !== bill.id)
        const ids = new Set(Object.values(pairs).map((p) => p.orderId))
        const pos = orders.filter((o) => ids.has(o.id))
        const added = billLinks(bill, pos, receipts, kept, voucher, pairs).map(
          (link) => ({ ...link, id: linkId() })
        )
        setLinks([...kept, ...added])
        // A first link writes each order's and receipt note's history.
        if (before.length === 0 && pos.length) {
          patch(
            pos.map((po) => po.id),
            (order) => ({
              history: [event(`Billed on ${bill.voucherNo}`), ...order.history],
            })
          )
          const grns = [
            ...new Set(
              added.filter((l) => l.to.kind === "grn").map((l) => l.to.docId)
            ),
          ]
          patchReceipts(grns, (grn) => ({
            history: [event(`Billed on ${bill.voucherNo}`), ...grn.history],
          }))
        }
      },
      unlinkBill: (billId) =>
        setLinks((list) => list.filter((link) => link.from.docId !== billId)),
      sync: (ids) => {
        // Drafts never go to Tally; Tally keeps orders, not drafts.
        const sending = ordersRef.current
          .filter((po) => ids.includes(po.id) && po.state !== "draft")
          .map((po) => po.id)
        return pretendSync(
          sending,
          () => ordersRef.current,
          patch,
          () => "Synced to Tally as a Purchase Order"
        )
      },
      syncReceipts: (ids) =>
        pretendSync(
          ids,
          () => receiptsRef.current,
          patchReceipts,
          // Rejected goods post as Rejections Out on the same tracking no.
          (grn) =>
            grn.lines.some((line) => line.rejected > 0)
              ? "Synced to Tally as a Receipt Note, with Rejections Out"
              : "Synced to Tally as a Receipt Note"
        ),
    }
  }, [orders, receipts, links, patch, patchReceipts])

  return (
    <OrdersContext.Provider value={value}>{children}</OrdersContext.Provider>
  )
}

export function useOrders() {
  const context = React.useContext(OrdersContext)
  if (!context) throw new Error("useOrders needs an OrdersProvider above it")
  return context
}
