"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { toast } from "sonner"

import { TODAY } from "@/lib/purchases/bills"
import {
  nextPoNumber,
  STANDARD_TERMS,
  type PurchaseOrder,
} from "@/lib/purchase-orders/orders"
import type { PurchaseOrderForm } from "@/lib/purchase-orders/schema"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
import { MastersProvider } from "@/components/purchase-voucher/masters-provider"
import { PurchaseOrderFormScreen } from "./order-form"
import { useOrders } from "./orders-provider"
import { useCan } from "@/components/rbac/role-provider"

/** Create purchase order, or Duplicate (?from=) with a fresh number and date. */
export function NewOrderScreen() {
  const router = useRouter()
  const params = useSearchParams()
  const store = useOrders()
  const mayEdit = useCan("po.edit")
  // Worked out once: the number mustn't move while someone types.
  const [defaults] = React.useState(() => {
    const source = store.get(params.get("from") ?? "")
    const fresh = { poNo: nextPoNumber(store.orders), poDate: TODAY }
    if (source) return { ...source.order, ...fresh, expectedDate: undefined }
    return {
      ...fresh,
      branchId: "ka",
      destinationState: "29",
      terms: STANDARD_TERMS,
    }
  })

  function done(po: PurchaseOrder) {
    router.push(`/purchase-orders?id=${po.id}`)
  }

  if (!mayEdit) return <NotAllowed what="raise purchase orders" />

  return (
    <MastersProvider>
      <PurchaseOrderFormScreen
        title="New Purchase Order"
        defaultValues={defaults}
        deleteTitle="Discard this order?"
        deleteDescription="Nothing you've entered is kept. This can't be undone."
        onDelete={() => router.push("/purchase-orders")}
        submitLabel="Raise order"
        onSubmit={(order) => {
          const po = store.create(order, "open")
          toast.success(`${order.poNo} raised`, {
            description: "Send it to the vendor, then sync it to Tally.",
          })
          done(po)
        }}
        onSaveDraft={(order) => {
          store.create(order as PurchaseOrderForm, "draft")
          toast(`${order.poNo} saved as a draft`)
          router.push("/purchase-orders?tab=draft")
        }}
      />
    </MastersProvider>
  )
}

/**
 * One order's own page: a draft, in its form. Every other order reads in
 * the record panel beside Purchase Orders (order-view), and edits there.
 */
export function OrderScreen({ id }: { id: string }) {
  const router = useRouter()
  const params = useSearchParams()
  const store = useOrders()
  const mayEdit = useCan("po.edit")
  // Deleting removes the order before the next route arrives; hold the
  // screen as it was so it doesn't flash "not here".
  const [frozen, setFrozen] = React.useState<PurchaseOrder | null>(null)
  const po = frozen ?? store.get(id)

  if (!po)
    return (
      <Empty className="h-svh">
        <EmptyHeader>
          <EmptyTitle>This order isn&apos;t here any more</EmptyTitle>
          <EmptyDescription>
            It may have been a draft that was deleted. Purchase Orders lists
            every order that&apos;s still around.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild variant="outline">
            <Link href="/purchase-orders">Back to Purchase Orders</Link>
          </Button>
        </EmptyContent>
      </Empty>
    )

  // Only a draft opens on its own page; every other order reads in the
  // record panel beside Purchase Orders, and an old link goes there.
  if (!(mayEdit && po.state === "draft"))
    return <ToRecord id={po.id} edit={params.get("edit") === "1"} />

  return (
    <MastersProvider>
      <PurchaseOrderFormScreen
        key={po.id}
        title="Draft Purchase Order"
        detail={po.poNo}
        defaultValues={po.order}
        backHref="/purchase-orders?tab=draft"
        backLabel="Back to Purchase Orders"
        deleteTitle={`Delete draft ${po.poNo}?`}
        deleteDescription="It's removed from Purchase Orders. This can't be undone."
        onDelete={() => {
          setFrozen(po)
          store.remove([po.id])
          toast(`Deleted ${po.poNo}`, { closeButton: true })
          router.push("/purchase-orders?tab=draft")
        }}
        submitLabel="Raise order"
        onSubmit={(order) => {
          store.save(po.id, order, "open")
          toast.success(`${order.poNo} raised`, {
            description: "Sync it to Tally to update the order there.",
          })
          router.push(`/purchase-orders?id=${po.id}`)
        }}
        onSaveDraft={(order) => {
          store.save(po.id, order, "draft")
          toast(`${order.poNo} saved`)
          router.push("/purchase-orders?tab=draft")
        }}
      />
    </MastersProvider>
  )
}

function ToRecord({ id, edit }: { id: string; edit: boolean }) {
  const router = useRouter()
  React.useEffect(() => {
    router.replace(`/purchase-orders?id=${id}${edit ? "&edit=1" : ""}`)
  }, [router, id, edit])
  return null
}

/** A role that can't do this here (P2P PRD RBAC). */
export function NotAllowed({
  what,
  back = "/purchase-orders",
}: {
  what: string
  back?: string
}) {
  return (
    <Empty className="h-svh">
      <EmptyHeader>
        <EmptyTitle>Your role can&apos;t {what}</EmptyTitle>
        <EmptyDescription>
          Ask an admin or purchase manager, or switch role from the avatar menu
          in this prototype.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button asChild variant="outline">
          <Link href={back}>Go back</Link>
        </Button>
      </EmptyContent>
    </Empty>
  )
}
