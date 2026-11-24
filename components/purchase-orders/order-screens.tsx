"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { toast } from "sonner"

import { TODAY } from "@/lib/purchases/bills"
import {
  editIssues,
  hasActivity,
  nextPoNumber,
  STANDARD_TERMS,
  type PurchaseOrder,
} from "@/lib/purchase-orders/orders"
import type { PurchaseOrderForm } from "@/lib/purchase-orders/schema"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
import { TriangleAlertIcon } from "@/components/icons"
import { MastersProvider } from "@/components/purchase-voucher/masters-provider"
import { PurchaseOrderFormScreen } from "./order-form"
import { OrderView } from "./order-view"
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
    router.push(`/purchase-orders/${po.id}`)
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
 * One order. A draft opens in the form; an open order shows its page and
 * goes to the form on Edit (?edit=1); closed and cancelled ones are read-only.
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

  const editing =
    mayEdit &&
    (po.state === "draft" || (po.state === "open" && params.get("edit") === "1"))
  if (!editing) return <OrderView po={po} />

  const draft = po.state === "draft"
  return (
    <MastersProvider>
      <PurchaseOrderFormScreen
        key={po.id}
        title={draft ? "Draft Purchase Order" : "Edit Purchase Order"}
        detail={po.poNo}
        defaultValues={po.order}
        backHref={
          draft ? "/purchase-orders?tab=draft" : `/purchase-orders/${po.id}`
        }
        backLabel={draft ? "Back to Purchase Orders" : `Back to ${po.poNo}`}
        deleteTitle={
          draft ? `Delete draft ${po.poNo}?` : "Discard your changes?"
        }
        deleteDescription={
          draft
            ? "It's removed from Purchase Orders. This can't be undone."
            : "The order stays as it was before you started editing."
        }
        onDelete={() => {
          if (!draft) return router.push(`/purchase-orders/${po.id}`)
          setFrozen(po)
          store.remove([po.id])
          toast(`Deleted ${po.poNo}`, { closeButton: true })
          router.push("/purchase-orders?tab=draft")
        }}
        submitLabel={draft ? "Raise order" : "Save changes"}
        checkLines={draft ? undefined : (order) => editIssues(po, store.links, order)}
        banner={
          !draft && hasActivity(po, store.links) ? (
            <Alert variant="warning">
              <TriangleAlertIcon />
              <AlertTitle>
                Goods have already come in against this order
              </AlertTitle>
              <AlertDescription>
                Keep the lines that were received or billed. Changing their item
                or cutting the quantity below what&apos;s arrived breaks the
                match with those receipt notes and bills.
              </AlertDescription>
            </Alert>
          ) : undefined
        }
        onSubmit={(order) => {
          store.save(po.id, order, "open")
          toast.success(
            draft ? `${order.poNo} raised` : `${order.poNo} saved`,
            {
              description:
                po.syncStatus === "synced" || draft
                  ? "Sync it to Tally to update the order there."
                  : undefined,
            }
          )
          router.push(`/purchase-orders/${po.id}`)
        }}
        onSaveDraft={
          draft
            ? (order) => {
                store.save(po.id, order, "draft")
                toast(`${order.poNo} saved`)
                router.push("/purchase-orders?tab=draft")
              }
            : undefined
        }
      />
    </MastersProvider>
  )
}

/** A role that can't do this here (P2P PRD RBAC). */
export function NotAllowed({ what, back = "/purchase-orders" }: { what: string; back?: string }) {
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
