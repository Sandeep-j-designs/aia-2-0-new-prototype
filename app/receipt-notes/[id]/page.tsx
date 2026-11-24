import type { Metadata } from "next"

import { ReceiptNoteScreen } from "@/components/purchase-orders/receipt-view"

export const metadata: Metadata = { title: "Receipt Note" }

export default async function ReceiptNotePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  // The receipt note lives in the client-side store (DEV: fetch it here).
  return <ReceiptNoteScreen key={id} id={id} />
}
