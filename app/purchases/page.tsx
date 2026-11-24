import { Suspense } from "react"
import type { Metadata } from "next"

import { AppShell } from "@/components/purchases/app-shell"
import { PurchasesPage } from "@/components/purchases/purchases-page"

export const metadata: Metadata = { title: "Purchases" }

export default function Page() {
  return (
    <AppShell>
      {/* The tab comes from the URL. */}
      <Suspense>
        <PurchasesPage />
      </Suspense>
    </AppShell>
  )
}
