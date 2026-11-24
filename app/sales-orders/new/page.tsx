import { Suspense } from "react"
import type { Metadata } from "next"

import { NewOrderScreen } from "@/components/sales-orders/order-screens"

export const metadata: Metadata = { title: "New Sales Order" }

export default function NewSalesOrderPage() {
  return (
    // Duplicate passes the source order in the URL.
    <Suspense>
      <NewOrderScreen />
    </Suspense>
  )
}
