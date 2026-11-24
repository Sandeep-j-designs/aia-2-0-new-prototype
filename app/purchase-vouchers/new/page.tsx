import type { Metadata } from "next"

import { NewVoucherScreen } from "@/components/purchases/new-voucher-screen"

export const metadata: Metadata = {
  title: "New Purchase Voucher",
}

export default function NewPurchaseVoucherPage() {
  return <NewVoucherScreen />
}
