import type { Metadata } from "next"

import { ReceiptScreen } from "@/components/purchase-orders/receipt-screen"

export const metadata: Metadata = { title: "Record Receipt" }

export default async function RecordReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  // The order lives in the client-side store (DEV: fetch it here instead).
  return <ReceiptScreen key={id} id={id} />
}
