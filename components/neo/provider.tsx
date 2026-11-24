"use client"

import * as React from "react"

import { setNeoStores } from "@/lib/neo/bridge"
import { useOrders } from "@/components/purchase-orders/orders-provider"
import { useBills } from "@/components/purchases/bills-provider"
import { useRole } from "@/components/rbac/role-provider"
import { useSalesOrders } from "@/components/sales-orders/orders-provider"
import { useNeoRuntime, type NeoRuntime } from "./use-neo-runtime"

export const NeoContext = React.createContext<NeoRuntime | null>(null)

/**
 * Neo lives above the routes: a run started on the PO list has to survive
 * opening the order it raised. It sits inside the stores' providers, so
 * its tasks read and write the same orders, receipt notes and bills the
 * screens do (through lib/neo/bridge).
 */
export function NeoProvider({ children }: { children: React.ReactNode }) {
  const orders = useOrders()
  const bills = useBills()
  const sales = useSalesOrders()
  const role = useRole()
  // Set while rendering, before the children read it, so a task and the
  // chat below always see the latest stores.
  setNeoStores({ orders, bills, sales, role })
  const runtime = useNeoRuntime()
  return <NeoContext.Provider value={runtime}>{children}</NeoContext.Provider>
}

/** Neo's runtime, from anywhere under NeoProvider. */
export const useNeo = () => {
  const neo = React.useContext(NeoContext)
  if (!neo) throw new Error("useNeo needs a NeoProvider above it")
  return neo
}

/** The same, or null outside the provider. */
export const useOptionalNeo = () => React.useContext(NeoContext)
