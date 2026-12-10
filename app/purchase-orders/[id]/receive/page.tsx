import type { Metadata } from "next"

import { ReceiptScreen } from "@/components/purchase-orders/receipt-screen"
import { seedProcurement } from "@/lib/purchase-orders/orders"

export const metadata: Metadata = { title: "Record Receipt" }

// The static GitHub Pages build pre-renders the seeded orders.
export function generateStaticParams() {
  return seedProcurement().orders.map(({ id }) => ({ id }))
}

export default async function RecordReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  // The order lives in the client-side store (DEV: fetch it here instead).
  return <ReceiptScreen key={id} id={id} />
}
