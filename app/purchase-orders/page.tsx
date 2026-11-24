import { Suspense } from "react"
import type { Metadata } from "next"

import { AppShell } from "@/components/purchases/app-shell"
import { OrdersPage } from "@/components/purchase-orders/orders-page"

export const metadata: Metadata = { title: "Purchase Orders" }

export default function Page() {
  return (
    <AppShell>
      {/* The tab comes from the URL. */}
      <Suspense>
        <OrdersPage />
      </Suspense>
    </AppShell>
  )
}
