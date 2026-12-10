import type { Metadata } from "next"
import { Suspense } from "react"

import { NewVoucherScreen } from "@/components/purchases/new-voucher-screen"

export const metadata: Metadata = {
  title: "New Purchase Voucher",
}

export default function NewPurchaseVoucherPage() {
  // ?po= is read on the client.
  return (
    <Suspense>
      <NewVoucherScreen />
    </Suspense>
  )
}
