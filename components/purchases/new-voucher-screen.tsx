"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import type { PurchaseVoucher } from "@/lib/purchase-voucher/schema"
import { worstSeverity } from "@/lib/purchase-orders/matching"
import {
  DifferencesDialog,
  OrderMatchCard,
  resolveMatch,
  withMatch,
  type Match,
} from "@/components/purchase-orders/order-match-card"
import { useOrders } from "@/components/purchase-orders/orders-provider"
import { NotAllowed } from "@/components/purchase-orders/order-screens"
import { useCan } from "@/components/rbac/role-provider"
import { MastersProvider } from "@/components/purchase-voucher/masters-provider"
import { PurchaseVoucherForm } from "@/components/purchase-voucher/purchase-voucher-form"
import { useBills } from "./bills-provider"

/** Create bill: a voucher typed in from scratch, posted on Approve. */
export function NewVoucherScreen() {
  const router = useRouter()
  const store = useBills()
  const orders = useOrders()
  const mayCreate = useCan("purchase.edit")
  const [pending, setPending] = React.useState<{
    voucher: PurchaseVoucher
    match: Match
  } | null>(null)

  function approve(voucher: PurchaseVoucher, match: Match) {
    const linked = withMatch(voucher, match)
    const bill = store.create(linked)
    orders.linkBill(
      { id: bill.id, voucherNo: linked.voucherNo, date: linked.billDate },
      linked,
      linked.orderId,
      match.pairs
    )
    toast.success(`${voucher.voucherNo} approved`, {
      description: match.po
        ? `Linked to ${match.po.poNo}. Ready to sync to Tally.`
        : "Ready to sync to Tally.",
    })
    router.push("/purchases")
  }

  if (!mayCreate) return <NotAllowed what="create bills" back="/purchases" />

  return (
    <MastersProvider>
      <PurchaseVoucherForm
        title="New Purchase Voucher"
        onDelete={() => router.push("/purchases")}
        matching={<OrderMatchCard />}
        onSubmit={(voucher) => {
          const match = resolveMatch(orders, voucher)
          if (worstSeverity(match.checks)) setPending({ voucher, match })
          else approve(voucher, match)
        }}
      />
      <DifferencesDialog
        match={pending?.match ?? null}
        open={pending !== null}
        onOpenChange={(open) => !open && setPending(null)}
        onConfirm={() => pending && approve(pending.voucher, pending.match)}
      />
    </MastersProvider>
  )
}
