"use client"

import * as React from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { toast } from "sonner"

import type { PurchaseVoucher } from "@/lib/purchase-voucher/schema"
import { billFromOrder } from "@/lib/purchase-orders/bill-from-order"
import { worstSeverity } from "@/lib/purchase-orders/matching"
import {
  DifferencesDialog,
  LineOrderCell,
  LineQtyAllowance,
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

/**
 * Create bill: a voucher typed in from scratch, posted on Approve. With
 * ?po=, it starts from that order's lines still to bill (Convert to Bill).
 */
export function NewVoucherScreen() {
  const router = useRouter()
  const store = useBills()
  const orders = useOrders()
  const fromId = useSearchParams().get("po")
  // Read once: the form owns the values after the first render.
  const [fromOrder] = React.useState(() => {
    const po = orders.orders.find((o) => o.id === fromId)
    return po ? { po, values: billFromOrder(po, orders.links) } : null
  })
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
      match.pairs
    )
    toast.success(`${voucher.voucherNo} approved`, {
      description: match.po
        ? `Linked to ${match.orders.map((o) => o.poNo).join(", ")}. Ready to sync to Tally.`
        : "Ready to sync to Tally.",
    })
    router.push(
      fromOrder ? `/purchase-orders?id=${fromOrder.po.id}` : "/purchases"
    )
  }

  if (!mayCreate) return <NotAllowed what="create bills" back="/purchases" />

  return (
    <MastersProvider>
      <PurchaseVoucherForm
        title={
          fromOrder
            ? `New Purchase Voucher from ${fromOrder.po.poNo}`
            : "New Purchase Voucher"
        }
        defaultValues={fromOrder?.values}
        onDelete={() => router.push("/purchases")}
        matching={<OrderMatchCard appendLines />}
        qtyAllowance={(index) => (
          <LineQtyAllowance index={index} />
        )}
        orderCell={(index) => <LineOrderCell index={index} />}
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
