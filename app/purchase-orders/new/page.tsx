import { Suspense } from "react"
import type { Metadata } from "next"

import { NewOrderScreen } from "@/components/purchase-orders/order-screens"

export const metadata: Metadata = { title: "New Purchase Order" }

export default function NewPurchaseOrderPage() {
  return (
    // Duplicate passes the source order in the URL.
    <Suspense>
      <NewOrderScreen />
    </Suspense>
  )
}
