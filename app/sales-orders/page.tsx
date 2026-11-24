import { Suspense } from "react"
import type { Metadata } from "next"

import { AppShell } from "@/components/purchases/app-shell"
import { OrdersPage } from "@/components/sales-orders/orders-page"

export const metadata: Metadata = { title: "Sales Orders" }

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
