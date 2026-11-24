"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { toast } from "sonner"

import { TODAY } from "@/lib/purchases/bills"
import {
  nextSoNumber,
  STANDARD_TERMS,
  type SalesOrder,
} from "@/lib/sales-orders/orders"
import type { SalesOrderForm } from "@/lib/sales-orders/schema"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
import { MastersProvider } from "@/components/purchase-voucher/masters-provider"
import { customers, salesItems, salesLedgers } from "@/lib/sales-orders/masters"
import { SalesOrderFormScreen } from "./order-form"
import { useSalesOrders } from "./orders-provider"

/** Create sales order, or Duplicate (?from=) with a fresh number and date. */
export function NewOrderScreen() {
  const router = useRouter()
  const params = useSearchParams()
  const store = useSalesOrders()
  // Worked out once: the number mustn't move while someone types.
  const [defaults] = React.useState(() => {
    const source = store.get(params.get("from") ?? "")
    const fresh = { soNo: nextSoNumber(store.orders), soDate: TODAY }
    if (source) return { ...source.order, ...fresh, expectedDate: undefined }
    return {
      ...fresh,
      branchId: "ka",
      sourceState: "29",
      terms: STANDARD_TERMS,
    }
  })

  function done(so: SalesOrder) {
    router.push(`/sales-orders?id=${so.id}`)
  }

  return (
    <SalesMasters>
      <SalesOrderFormScreen
        title="New Sales Order"
        defaultValues={defaults}
        deleteTitle="Discard this order?"
        deleteDescription="Nothing you've entered is kept. This can't be undone."
        onDelete={() => router.push("/sales-orders")}
        submitLabel="Confirm order"
        onSubmit={(order) => {
          const so = store.create(order, "open")
          toast.success(`${order.soNo} confirmed`, {
            description: "Send it to the customer, then sync it to Tally.",
          })
          done(so)
        }}
        onSaveDraft={(order) => {
          store.create(order as SalesOrderForm, "draft")
          toast(`${order.soNo} saved as a draft`)
          router.push("/sales-orders?tab=draft")
        }}
      />
    </SalesMasters>
  )
}

/**
 * One order. A draft opens in the form; an open order shows its page and
 * goes to the form on Edit (?edit=1); closed and cancelled ones are read-only.
 */
export function OrderScreen({ id }: { id: string }) {
  const router = useRouter()
  const params = useSearchParams()
  const store = useSalesOrders()
  // Deleting removes the order before the next route arrives; hold the
  // screen as it was so it doesn't flash "not here".
  const [frozen, setFrozen] = React.useState<SalesOrder | null>(null)
  const so = frozen ?? store.get(id)

  if (!so)
    return (
      <Empty className="h-svh">
        <EmptyHeader>
          <EmptyTitle>This order isn&apos;t here any more</EmptyTitle>
          <EmptyDescription>
            It may have been a draft that was deleted. Sales Orders lists every
            order that&apos;s still around.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild variant="outline">
            <Link href="/sales-orders">Back to Sales Orders</Link>
          </Button>
        </EmptyContent>
      </Empty>
    )

  // Only a draft opens on its own page; every other order reads in the
  // record panel beside Sales Orders, and an old link goes there.
  if (so.state !== "draft")
    return <ToRecord id={so.id} edit={params.get("edit") === "1"} />

  return (
    <SalesMasters>
      <SalesOrderFormScreen
        key={so.id}
        title="Draft Sales Order"
        detail={so.soNo}
        defaultValues={so.order}
        backHref="/sales-orders?tab=draft"
        backLabel="Back to Sales Orders"
        deleteTitle={`Delete draft ${so.soNo}?`}
        deleteDescription="It's removed from Sales Orders. This can't be undone."
        onDelete={() => {
          setFrozen(so)
          store.remove([so.id])
          toast(`Deleted ${so.soNo}`, { closeButton: true })
          router.push("/sales-orders?tab=draft")
        }}
        submitLabel="Confirm order"
        onSubmit={(order) => {
          store.save(so.id, order, "open")
          toast.success(`${order.soNo} confirmed`, {
            description: "Sync it to Tally to update the order there.",
          })
          router.push(`/sales-orders?id=${so.id}`)
        }}
        onSaveDraft={(order) => {
          store.save(so.id, order, "draft")
          toast(`${order.soNo} saved`)
          router.push("/sales-orders?tab=draft")
        }}
      />
    </SalesMasters>
  )
}

function ToRecord({ id, edit }: { id: string; edit: boolean }) {
  const router = useRouter()
  React.useEffect(() => {
    router.replace(`/sales-orders?id=${id}${edit ? "&edit=1" : ""}`)
  }, [router, id, edit])
  return null
}

/** The form's line tables and party picker read the sales masters. */
export function SalesMasters({ children }: { children: React.ReactNode }) {
  return (
    <MastersProvider
      vendors={customers}
      items={salesItems}
      ledgers={salesLedgers}
    >
      {children}
    </MastersProvider>
  )
}
