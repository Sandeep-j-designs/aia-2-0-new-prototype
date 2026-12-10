"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import { nextSoNumber } from "@/lib/sales-orders/orders"
import { STANDARD_TERMS as SO_TERMS } from "@/lib/sales-orders/orders"
import {
  incomingDuplicate,
  KIND_LABEL,
  type IncomingOrder,
} from "@/lib/voucher-desk/documents"
import { TriangleAlertIcon } from "@/components/icons"
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
import { Spinner } from "@/components/ui/spinner"
import { MastersProvider } from "@/components/purchase-voucher/masters-provider"
import { PurchaseOrderFormScreen } from "@/components/purchase-orders/order-form"
import { useOrders } from "@/components/purchase-orders/orders-provider"
import { SalesOrderFormScreen } from "@/components/sales-orders/order-form"
import { SalesMasters } from "@/components/sales-orders/order-screens"
import { useSalesOrders } from "@/components/sales-orders/orders-provider"
import { useCan, useCannotSay } from "@/components/rbac/role-provider"
import { useDesk } from "./desk-provider"
import { OrderDocument } from "./order-document"
import { DeskPager, PostAs, useNextInQueue } from "./review-header"

const BACK = "/inbox?tab=review"

/**
 * An order that came in as a document, under review: the document beside
 * the order's own form, Post as in the title, the desk's pager, Approve &
 * Next. Approving creates the order in Purchase Orders or Sales Orders.
 */
export function OrderReviewScreen({ id }: { id: string }) {
  const router = useRouter()
  const desk = useDesk()
  const orders = useOrders()
  const salesOrders = useSalesOrders()
  const mayApprovePo = useCan("po.edit")
  const cannot = useCannotSay()
  // Approving or deleting changes the document before the next route
  // arrives; hold the screen as it was so it doesn't flash.
  const [frozen, setFrozen] = React.useState<IncomingOrder | null>(null)
  const doc = frozen ?? desk.getDoc(id)
  const rowKey = `doc:${id}`
  const nextRow = useNextInQueue(rowKey)
  // Ours, not the customer's: given once, so it doesn't move while typing.
  const [soNo] = React.useState(() => nextSoNumber(salesOrders.orders))

  if (!doc || doc.status === "deleted")
    return (
      <Gone
        title="This document isn't here any more"
        description="It may have been deleted, or posted as something else. Voucher Desk lists every document still to review."
      />
    )
  if (doc.status === "extracting")
    return (
      <Gone
        busy
        title="Reading this document"
        description="It opens for review as soon as it's read, usually in a few seconds."
      />
    )
  if (doc.status === "approved" && doc.created)
    return (
      <ToRecord
        href={
          doc.kind === "purchase-order"
            ? `/purchase-orders?id=${doc.created.id}`
            : `/sales-orders?id=${doc.created.id}`
        }
      />
    )

  const duplicate = incomingDuplicate(doc, orders.orders, salesOrders.orders)
  const multiple = desk.queue.length > 1
  const goNext = () => {
    const next = nextRow()
    router.push(next ? next.href : BACK)
  }

  function remove() {
    setFrozen(doc!)
    const next = nextRow()
    desk.removeDoc(doc!.id)
    toast(`Deleted ${doc!.file.name}`, { closeButton: true })
    router.push(next ? next.href : BACK)
  }

  const banner = duplicate && (
    <Alert variant="warning">
      <TriangleAlertIcon />
      <AlertTitle>Possible duplicate: approval is held</AlertTitle>
      <AlertDescription>
        {doc.kind === "purchase-order"
          ? `${duplicate.no} is already in Purchase Orders. This looks like another copy of it, such as the vendor's signed acknowledgement. Delete this copy, or correct the PO no. if it's a different order.`
          : `${duplicate.no} already carries customer PO ${doc.so?.customerPoRef}. Delete this copy, or correct the customer PO no. if it's a different order.`}
      </AlertDescription>
      <AlertAction>
        <Button type="button" variant="outline" size="sm" asChild>
          <Link
            href={
              doc.kind === "purchase-order"
                ? `/purchase-orders?id=${duplicate.id}`
                : `/sales-orders?id=${duplicate.id}`
            }
          >
            View {duplicate.no}
          </Link>
        </Button>
      </AlertAction>
    </Alert>
  )

  const header = {
    title: KIND_LABEL[doc.kind],
    heading: <PostAs rowKey={rowKey} kind={doc.kind} reason={doc.reason} />,
    backHref: BACK,
    backLabel: "Back to Voucher Desk",
    banner,
    document: <OrderDocument doc={doc} duplicate={Boolean(duplicate)} />,
    actions: <DeskPager rowKey={rowKey} />,
    submitLabel: multiple ? "Approve & Next" : "Approve",
    onDelete: remove,
    deleteTitle: `Delete ${doc.file.name}?`,
    deleteDescription:
      "It's removed from Voucher Desk and nothing is created. This can't be undone.",
  }

  if (doc.kind === "purchase-order")
    return (
      <MastersProvider>
        <PurchaseOrderFormScreen
          key={`${doc.id}-${doc.kind}`}
          {...header}
          defaultValues={doc.po}
          submitBlocked={
            mayApprovePo ? undefined : cannot("raise purchase orders")
          }
          onSubmit={(order) => {
            const held = incomingDuplicate(
              { ...doc, po: order },
              orders.orders,
              salesOrders.orders
            )
            if (held) {
              toast.error("Held as a possible duplicate", {
                description: `${held.no} is already in Purchase Orders. Correct the PO no. or delete this copy.`,
              })
              return
            }
            setFrozen(doc)
            const po = orders.create(order, "open")
            desk.approveDoc(doc.id, { id: po.id, no: po.poNo })
            toast.success(`${po.poNo} added to Purchase Orders`, {
              description:
                "Awaiting goods. Sync it to Tally when you're ready.",
              closeButton: true,
              action: {
                label: "View",
                onClick: () => router.push(`/purchase-orders?id=${po.id}`),
              },
            })
            goNext()
          }}
        />
      </MastersProvider>
    )

  return (
    <SalesMasters>
      <SalesOrderFormScreen
        key={`${doc.id}-${doc.kind}`}
        {...header}
        defaultValues={{
          terms: SO_TERMS,
          ...doc.so,
          soNo: (doc.so?.soNo as string) || soNo,
        }}
        onSubmit={(order) => {
          const held = incomingDuplicate(
            { ...doc, so: order },
            orders.orders,
            salesOrders.orders
          )
          if (held) {
            toast.error("Held as a possible duplicate", {
              description: `${held.no} already carries this customer PO. Correct the customer PO no. or delete this copy.`,
            })
            return
          }
          setFrozen(doc)
          const so = salesOrders.create(order, "open")
          desk.approveDoc(doc.id, { id: so.id, no: so.soNo })
          toast.success(`${so.soNo} added to Sales Orders`, {
            description: `Confirmed against customer PO ${order.customerPoRef || "—"}. Sync it to Tally when you're ready.`,
            closeButton: true,
            action: {
              label: "View",
              onClick: () => router.push(`/sales-orders?id=${so.id}`),
            },
          })
          goNext()
        }}
      />
    </SalesMasters>
  )
}

function ToRecord({ href }: { href: string }) {
  const router = useRouter()
  React.useEffect(() => {
    router.replace(href)
  }, [router, href])
  return null
}

export function Gone({
  title,
  description,
  busy,
}: {
  title: string
  description: string
  busy?: boolean
}) {
  return (
    <Empty className="h-svh">
      <EmptyHeader>
        {busy && <Spinner className="mb-2 size-5 text-icon" />}
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button variant="outline" asChild>
          <Link href={BACK}>Back to Voucher Desk</Link>
        </Button>
      </EmptyContent>
    </Empty>
  )
}
