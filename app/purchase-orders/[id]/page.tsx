import { Suspense } from "react"
import type { Metadata } from "next"

import { OrderScreen } from "@/components/purchase-orders/order-screens"
import { seedProcurement } from "@/lib/purchase-orders/orders"

export const metadata: Metadata = { title: "Purchase Order" }

// The static GitHub Pages build pre-renders the seeded orders.
export function generateStaticParams() {
  return seedProcurement().orders.map(({ id }) => ({ id }))
}

export default async function PurchaseOrderPage({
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
