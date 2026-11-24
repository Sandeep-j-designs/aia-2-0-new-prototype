import { Suspense } from "react"
import type { Metadata } from "next"

import { AppShell } from "@/components/purchases/app-shell"
import { ReceiptsPage } from "@/components/purchase-orders/receipts-page"

export const metadata: Metadata = { title: "Receipt Notes" }

export default function Page() {
  return (
    <AppShell>
      {/* The tab comes from the URL. */}
      <Suspense>
        <ReceiptsPage />
      </Suspense>
    </AppShell>
  )
}
