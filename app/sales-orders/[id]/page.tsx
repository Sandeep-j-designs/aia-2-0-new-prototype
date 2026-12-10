import { Suspense } from "react"
import type { Metadata } from "next"

import { OrderScreen } from "@/components/sales-orders/order-screens"
import { seedSalesOrders } from "@/lib/sales-orders/orders"

export const metadata: Metadata = { title: "Sales Order" }

// The static GitHub Pages build pre-renders the seeded orders.
export function generateStaticParams() {
  return seedSalesOrders().map(({ id }) => ({ id }))
}

export default async function SalesOrderPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  // The order lives in the client-side store (DEV: fetch it here instead).
  return (
    <Suspense>
      <OrderScreen key={id} id={id} />
    </Suspense>
  )
}
