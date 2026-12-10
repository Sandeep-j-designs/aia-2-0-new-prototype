import { Suspense } from "react"
import type { Metadata } from "next"

import { OrderReviewScreen } from "@/components/voucher-desk/order-review-screen"
import { seedIncomingOrders } from "@/lib/voucher-desk/documents"

export const metadata: Metadata = { title: "Voucher Desk" }

// The static GitHub Pages build pre-renders the seeded documents.
export function generateStaticParams() {
  return seedIncomingOrders.map(({ id }) => ({ id }))
}

export default async function DeskDocumentPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  // The document lives in the client-side store (DEV: fetch it here instead).
  return (
    <Suspense>
      <OrderReviewScreen key={id} id={id} />
    </Suspense>
  )
}
