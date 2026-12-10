import type { Metadata } from "next"

import { ReceiptNoteScreen } from "@/components/purchase-orders/receipt-view"
import { seedProcurement } from "@/lib/purchase-orders/orders"

export const metadata: Metadata = { title: "Receipt Note" }

// The static GitHub Pages build pre-renders the seeded receipt notes.
export function generateStaticParams() {
  return seedProcurement().receipts.map(({ id }) => ({ id }))
}

export default async function ReceiptNotePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  // The receipt note lives in the client-side store (DEV: fetch it here).
  return <ReceiptNoteScreen key={id} id={id} />
}
