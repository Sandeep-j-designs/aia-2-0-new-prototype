import type { Metadata } from "next"

import { NewReceiptScreen } from "@/components/purchase-orders/receipt-screen"

export const metadata: Metadata = { title: "Record Receipt" }

export default function NewReceiptNotePage() {
  return <NewReceiptScreen />
}
