import { Suspense } from "react"
import type { Metadata } from "next"

import { OrderScreen } from "@/components/sales-orders/order-screens"

export const metadata: Metadata = { title: "Sales Order" }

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
