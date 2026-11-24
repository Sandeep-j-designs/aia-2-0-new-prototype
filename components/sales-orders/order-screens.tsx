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
import {
  customers,
  salesItems,
  salesLedgers,
} from "@/lib/sales-orders/masters"
import { SalesOrderFormScreen } from "./order-form"
import { OrderView } from "./order-view"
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
    router.push(`/sales-orders/${so.id}`)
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
            It may have been a draft that was deleted. Sales Orders lists
            every order that&apos;s still around.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild variant="outline">
            <Link href="/sales-orders">Back to Sales Orders</Link>
          </Button>
        </EmptyContent>
      </Empty>
    )

  const editing =
    so.state === "draft" || (so.state === "open" && params.get("edit") === "1")
  if (!editing) return <OrderView so={so} />

  const draft = so.state === "draft"
  return (
    <SalesMasters>
      <SalesOrderFormScreen
        key={so.id}
        title={draft ? "Draft Sales Order" : "Edit Sales Order"}
        detail={so.soNo}
        defaultValues={so.order}
        backHref={
          draft ? "/sales-orders?tab=draft" : `/sales-orders/${so.id}`
        }
        backLabel={draft ? "Back to Sales Orders" : `Back to ${so.soNo}`}
        deleteTitle={
          draft ? `Delete draft ${so.soNo}?` : "Discard your changes?"
        }
        deleteDescription={
          draft
            ? "It's removed from Sales Orders. This can't be undone."
            : "The order stays as it was before you started editing."
        }
        onDelete={() => {
          if (!draft) return router.push(`/sales-orders/${so.id}`)
          setFrozen(so)
          store.remove([so.id])
          toast(`Deleted ${so.soNo}`, { closeButton: true })
          router.push("/sales-orders?tab=draft")
        }}
        submitLabel={draft ? "Confirm order" : "Save changes"}
        banner={
          !draft && so.documents.length > 0 ? (
            <Alert variant="warning">
              <TriangleAlertIcon />
              <AlertTitle>
                Goods have already been dispatched against this order
              </AlertTitle>
              <AlertDescription>
                Keep the lines that were dispatched or invoiced. Changing their
                item or cutting the quantity below what&apos;s gone out breaks
                the match with those delivery notes and invoices.
              </AlertDescription>
            </Alert>
          ) : undefined
        }
        onSubmit={(order) => {
          store.save(so.id, order, "open")
          toast.success(
            draft ? `${order.soNo} confirmed` : `${order.soNo} saved`,
            {
              description:
                so.syncStatus === "synced" || draft
                  ? "Sync it to Tally to update the order there."
                  : undefined,
            }
          )
          router.push(`/sales-orders/${so.id}`)
        }}
        onSaveDraft={
          draft
            ? (order) => {
                store.save(so.id, order, "draft")
                toast(`${order.soNo} saved`)
                router.push("/sales-orders?tab=draft")
              }
            : undefined
        }
      />
    </SalesMasters>
  )
}

/** The form's line tables and party picker read the sales masters. */
function SalesMasters({ children }: { children: React.ReactNode }) {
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
