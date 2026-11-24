import type { useOrders } from "@/components/purchase-orders/orders-provider"
import type { useBills } from "@/components/purchases/bills-provider"
import type { useSalesOrders } from "@/components/sales-orders/orders-provider"
import type { Role } from "@/lib/rbac"

/**
 * Neo's tasks run outside React: a run is a straight-line script that
 * awaits the user between steps. They reach the same stores the screens use
 * through this bridge, which `NeoProvider` refreshes on every render, so a
 * task always reads the latest orders, receipt notes and bills.
 *
 * DEV: the stores are in-memory providers today; with a backend, tasks call
 * the same endpoints the screens do.
 */
export type NeoStores = {
  orders: ReturnType<typeof useOrders>
  bills: ReturnType<typeof useBills>
  sales: ReturnType<typeof useSalesOrders>
  role: Role
}

let current: NeoStores | null = null

export const setNeoStores = (stores: NeoStores) => {
  current = stores
}

export const stores = (): NeoStores => {
  if (!current) throw new Error("Neo's stores aren't mounted yet")
  return current
}

/** Lets a write reach the stores before the next read. */
export const settle = () =>
  new Promise<void>((resolve) => window.setTimeout(resolve, 30))
