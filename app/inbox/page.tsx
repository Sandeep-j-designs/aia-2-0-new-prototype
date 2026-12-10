import { Suspense } from "react"
import type { Metadata } from "next"

import { AppShell } from "@/components/purchases/app-shell"
import { DeskPage } from "@/components/voucher-desk/desk-page"

export const metadata: Metadata = { title: "Voucher Desk" }

export default function Page() {
  return (
    <AppShell>
      {/* The tab comes from the URL. */}
      <Suspense>
        <DeskPage />
      </Suspense>
    </AppShell>
  )
}
