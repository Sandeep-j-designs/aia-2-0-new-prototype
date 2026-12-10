import { Suspense } from "react"
import type { Metadata } from "next"

import { VoucherScreen } from "@/components/purchases/voucher-screen"
import { seedPurchaseBills } from "@/lib/purchases/bills"

export const metadata: Metadata = { title: "Purchase Voucher" }

// The static GitHub Pages build pre-renders the seeded bills.
export function generateStaticParams() {
  return seedPurchaseBills.map(({ id }) => ({ id }))
}

export default async function PurchaseVoucherPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  // The bill lives in the client-side store (DEV: fetch it here instead).
  return (
    <Suspense>
      <VoucherScreen key={id} id={id} />
    </Suspense>
  )
}
