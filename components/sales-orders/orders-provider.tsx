"use client"

import * as React from "react"

import { CURRENT_USER, type Editor } from "@/lib/purchases/bills"
import {
  orderTotals,
  soId,
  seedSalesOrders,
  SYNC_ERROR,
  type OrderState,
  type SalesOrder,
} from "@/lib/sales-orders/orders"
import type { SalesOrderForm } from "@/lib/sales-orders/schema"

/** How long the prototype pretends Tally takes to answer. */
const SYNC_MS = 1800

type Orders = {
  orders: SalesOrder[]
  get: (id: string) => SalesOrder | undefined
  /** A new order: open on Save, or a draft. Returns it with its id. */
  create: (order: SalesOrderForm, state: "open" | "draft") => SalesOrder
  /** Saves edits; a draft saved for real becomes open. */
  save: (id: string, order: SalesOrderForm, state: "open" | "draft") => void
  cancel: (id: string, reason: string) => void
  remove: (ids: string[]) => void
  /** Resolves with the orders Tally refused. */
  sync: (ids: string[]) => Promise<SalesOrder[]>
}

const SalesOrdersContext = React.createContext<Orders | null>(null)

// DEV: replace the in-memory list with the sales orders API.
export function SalesOrdersProvider({ children }: { children: React.ReactNode }) {
  const [orders, setOrders] = React.useState(seedSalesOrders)
  const ordersRef = React.useRef(orders)
  React.useEffect(() => {
    ordersRef.current = orders
  }, [orders])

  const patch = React.useCallback(
    (ids: string[], change: (so: SalesOrder) => Partial<SalesOrder>) =>
      setOrders((list) =>
        list.map((so) => (ids.includes(so.id) ? { ...so, ...change(so) } : so))
      ),
    []
  )

  const value = React.useMemo<Orders>(() => {
    const event = (text: string, by: Editor = CURRENT_USER) => ({
      at: new Date(),
      by,
      text,
    })
    const fromForm = (order: SalesOrderForm) => ({
      soNo: order.soNo,
      customerId: order.customerId,
      soDate: order.soDate,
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
          : "Confirmed and sent to the customer"

    return {
      orders,
      get: (id) => orders.find((so) => so.id === id),
      create: (order, state) => {
        const so: SalesOrder = {
          id: `${soId(order.soNo)}-${Date.now()}`,
          state,
          raisedBy: CURRENT_USER,
          syncStatus: "not-synced",
          documents: [],
          history: [event(savedText(null, state))],
          ...fromForm(order),
        }
        setOrders((list) => [so, ...list])
        return so
      },
      save: (id, order, state) =>
        patch([id], (so) => ({
          ...fromForm(order),
          state,
          // A changed order has to go to Tally again.
          syncStatus: "not-synced",
          syncError: undefined,
          history: [event(savedText(so.state, state)), ...so.history],
        })),
      cancel: (id, reason) =>
        patch([id], (so) => ({
          state: "cancelled",
          cancelReason: reason,
          syncStatus: so.syncStatus === "synced" ? "not-synced" : so.syncStatus,
          lastEditedBy: CURRENT_USER,
          lastEditedAt: new Date(),
          history: [event(`Cancelled: ${reason}`), ...so.history],
        })),
      remove: (ids) =>
        setOrders((list) => list.filter((so) => !ids.includes(so.id))),
      sync: (ids) => {
        // Drafts never go to Tally; Tally keeps orders, not drafts.
        const sending = ordersRef.current
          .filter((so) => ids.includes(so.id) && so.state !== "draft")
          .map((so) => so.id)
        patch(sending, () => ({ syncStatus: "syncing", syncError: undefined }))
        return new Promise((resolve) =>
          setTimeout(() => {
            // Jubilant's orders fail until its ledger is fixed (demo).
            const failing = sending.filter(
              (id) =>
                ordersRef.current.find((so) => so.id === id)?.customerId ===
                "jubilant"
            )
            patch(failing, () => ({
              syncStatus: "failed",
              syncError: SYNC_ERROR,
            }))
            patch(
              sending.filter((id) => !failing.includes(id)),
              (so) => ({
                syncStatus: "synced",
                history: [
                  event("Synced to Tally as a Sales Order"),
                  ...so.history,
                ],
              })
            )
            resolve(ordersRef.current.filter((so) => failing.includes(so.id)))
          }, SYNC_MS)
        )
      },
    }
  }, [orders, patch])

  return (
    <SalesOrdersContext.Provider value={value}>{children}</SalesOrdersContext.Provider>
  )
}

export function useSalesOrders() {
  const context = React.useContext(SalesOrdersContext)
  if (!context) throw new Error("useSalesOrders needs a SalesOrdersProvider above it")
  return context
}
