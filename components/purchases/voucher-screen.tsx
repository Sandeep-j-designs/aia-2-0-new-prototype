"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { toast } from "sonner"

import { inNeedsReview, type PurchaseBill } from "@/lib/purchases/bills"
import type { PurchaseVoucher } from "@/lib/purchase-voucher/schema"
import { worstSeverity } from "@/lib/purchase-orders/matching"
import { reviewState } from "@/lib/purchases/table"
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  CircleAlertIcon,
  TriangleAlertIcon,
} from "@/components/icons"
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
import { PurchaseVoucherForm } from "@/components/purchase-voucher/purchase-voucher-form"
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
import { useCan, useCannotSay } from "@/components/rbac/role-provider"
import { REASON } from "@/lib/voucher-desk/documents"
import { useDesk } from "@/components/voucher-desk/desk-provider"
import {
  DeskPager,
  PostAs,
  useNextInQueue,
} from "@/components/voucher-desk/review-header"
import { BillDocument } from "./bill-document"
import { useBills } from "./bills-provider"

/** The list a bill was opened from, as its tab names it. */
const LIST_NAMES: Record<string, string> = {
  all: "All bills",
  review: "Needs review",
  uploads: "Bill uploads",
}

/** Bills waiting for review, in the order Needs review lists them. */
function reviewQueue(bills: PurchaseBill[]) {
  return bills
    .filter((bill) => inNeedsReview(bill) && bill.status !== "extracting")
    .sort((a, b) => b.receivedAt.getTime() - a.receivedAt.getTime())
}

/**
 * One bill. Under review: full screen, the document beside the form, a
 * pager through the queue and Approve & next. Posted: the voucher, with the
 * document a click away.
 */
export function VoucherScreen({ id }: { id: string }) {
  const router = useRouter()
  const params = useSearchParams()
  const store = useBills()
  const orders = useOrders()
  const desk = useDesk()
  const nextInDesk = useNextInQueue(`bill:${id}`)
  const mayApprove = useCan("purchase.edit")
  const cannot = useCannotSay()
  // A bill with differences from its order, waiting on one more look.
  const [pending, setPending] = React.useState<{
    voucher: PurchaseVoucher
    match: Match
  } | null>(null)
  // Approving or deleting changes the bill before the next route arrives;
  // hold the screen as it was so it doesn't flash the posted voucher.
  const [frozen, setFrozen] = React.useState<PurchaseBill | null>(null)
  const bill = frozen ?? store.get(id)
  const from =
    params.get("from") ?? (bill?.status === "approved" ? "all" : "review")
  // Opened from Voucher Desk: its queue, its pager, back to it.
  const inDesk = from === "desk"
  const back = inDesk
    ? "/inbox?tab=review"
    : from === "all"
      ? "/purchases"
      : `/purchases?tab=${from}`

  if (!bill || bill.status === "deleted")
    return (
      <Gone
        back={back}
        desk={inDesk}
        title="This bill isn't here any more"
        description="It may have been deleted. Purchases lists every bill that's still open or posted."
      />
    )

  if (bill.status === "extracting")
    return (
      <Gone
        back={back}
        desk={inDesk}
        title="Still reading this bill"
        description={
          bill.file?.blob
            ? "It opens for review as soon as it's read, usually within half a minute."
            : "It opens for review as soon as it's read, usually in a few seconds."
        }
        busy
      />
    )

  const reviewing = bill.status !== "approved"
  const queue = reviewQueue(store.bills)
  const position = queue.findIndex((b) => b.id === bill.id)
  const goTo = (target?: PurchaseBill) =>
    router.push(target ? `/purchase-vouchers/${target.id}?from=${from}` : back)
  // The next document to look at; in the desk it may be an order.
  const goNext = (fallback?: PurchaseBill) => {
    if (!inDesk) return goTo(fallback)
    const next = nextInDesk()
    router.push(next ? next.href : back)
  }

  const remove = () => {
    // The next bill to look at, worked out before this one leaves the queue.
    const next = reviewing
      ? (queue[position + 1] ?? queue[position - 1])
      : undefined
    setFrozen(bill)
    store.remove([bill.id])
    toast(`Deleted ${bill.voucherNo || bill.file?.name}`, { closeButton: true })
    goNext(next)
  }

  // A posted bill reads as a record beside All bills now; an old link to its
  // own page goes there.
  if (!reviewing) return <ToRecord id={bill.id} />

  function approve(voucher: PurchaseVoucher, match: Match) {
    const linked = withMatch(voucher, match)
    const next = queue[position + 1] ?? queue[position - 1]
    setFrozen(bill!)
    store.approve(bill!.id, linked)
    orders.linkBill(
      { id: bill!.id, voucherNo: linked.voucherNo, date: linked.billDate },
      linked,
      match.pairs
    )
    setPending(null)
    toast.success(`${voucher.voucherNo} approved`, {
      description: match.po
        ? `Linked to ${match.orders.map((o) => o.poNo).join(", ")}. Ready to sync to Tally.`
        : "Unordered purchase. Ready to sync to Tally.",
      closeButton: true,
    })
    goNext(next && next.id !== bill!.id ? next : undefined)
  }

  const state = reviewState(bill)
  const banner =
    state === "duplicate" ? (
      <Alert variant="warning">
        <TriangleAlertIcon />
        <AlertTitle>Possible duplicate: approval is held</AlertTitle>
        <AlertDescription>
          {bill.duplicateOf} already has supplier invoice {bill.invoiceNo} from
          this vendor. Delete this copy, or correct the supplier invoice no. if
          it&apos;s a different bill.
        </AlertDescription>
        <AlertAction>
          <Button type="button" variant="outline" size="sm" asChild>
            <Link
              href={`/purchase-vouchers/${bill.duplicateOf!.toLowerCase().replace(/\//g, "-")}?from=${from}`}
            >
              View {bill.duplicateOf}
            </Link>
          </Button>
        </AlertAction>
      </Alert>
    ) : state === "failed" ? (
      <Alert variant="destructive">
        <CircleAlertIcon />
        <AlertTitle>We couldn&apos;t read this bill</AlertTitle>
        <AlertDescription>
          {bill.readError
            ? `${bill.readError} Fill the voucher in from the document, or read it again.`
            : "The photo is too blurred. Fill the voucher in from the document, or read it again from a clearer copy."}
        </AlertDescription>
        <AlertAction>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => store.retry(bill.id)}
          >
            Read again
          </Button>
        </AlertAction>
      </Alert>
    ) : null

  return (
    <MastersProvider>
      <PurchaseVoucherForm
        // Read again replaces what was read: start the form over.
        key={`${bill.id}-${bill.status}`}
        defaultValues={bill.voucher}
        title="Purchase Voucher"
        heading={
          inDesk ? (
            <PostAs
              rowKey={`bill:${bill.id}`}
              kind="purchase"
              reason={REASON.purchase}
            />
          ) : undefined
        }
        detail={bill.voucherNo}
        backHref={back}
        backLabel={inDesk ? "Back to Voucher Desk" : undefined}
        banner={banner}
        document={<BillDocument bill={bill} />}
        submitLabel={
          (inDesk ? desk.queue.length : queue.length) > 1
            ? "Approve & Next"
            : "Approve"
        }
        submitBlocked={mayApprove ? undefined : cannot("approve bills")}
        actions={
          inDesk ? (
            <DeskPager rowKey={`bill:${bill.id}`} />
          ) : (
            position >= 0 && (
              // One object, as in AIA 2.0's review bar: the position is what you
              // read, the arrows what you reach for; the list it walks is named
              // so two doors never read as two queues.
              <div className="mr-2 flex items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Previous bill"
                  className="text-icon hover:text-foreground disabled:opacity-40"
                  disabled={position <= 0}
                  onClick={() => goTo(queue[position - 1])}
                >
                  <ChevronLeftIcon />
                </Button>
                <span className="text-body-small-strong whitespace-nowrap text-foreground tabular-nums">
                  Bills {position + 1} of {queue.length}
                  <span className="font-normal text-label">
                    {" · "}Purchases › {LIST_NAMES[from] ?? "Needs review"}
                  </span>
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Next bill"
                  className="text-icon hover:text-foreground disabled:opacity-40"
                  disabled={position >= queue.length - 1}
                  onClick={() => goTo(queue[position + 1])}
                >
                  <ChevronRightIcon />
                </Button>
              </div>
            )
          )
        }
        onDelete={remove}
        deleteTitle={`Delete ${bill.file?.name ?? bill.voucherNo}?`}
        deleteDescription={
          inDesk
            ? "It's removed from Voucher Desk and Purchases. This can't be undone."
            : "It's removed from Purchases. This can't be undone."
        }
        matching={<OrderMatchCard billId={bill.id} />}
        qtyAllowance={(index) => (
          <LineQtyAllowance index={index} billId={bill.id} />
        )}
        orderCell={(index) => <LineOrderCell index={index} billId={bill.id} />}
        onSubmit={(voucher) => {
          if (state === "duplicate" && voucher.invoiceNo === bill.invoiceNo) {
            toast.error("Held as a possible duplicate", {
              description: `Invoice ${bill.invoiceNo} is already on ${bill.duplicateOf}. Correct the supplier invoice no. or delete this copy.`,
            })
            return
          }
          const match = resolveMatch(orders, voucher, bill.id)
          // Differences don't hold the bill; they get one look first.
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

function ToRecord({ id }: { id: string }) {
  const router = useRouter()
  React.useEffect(() => {
    router.replace(`/purchases?id=${id}`)
  }, [router, id])
  return null
}

function Gone({
  back,
  desk,
  title,
  description,
  busy,
}: {
  back: string
  desk?: boolean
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
          <Link href={back}>
            {desk ? "Back to Voucher Desk" : "Back to Purchases"}
          </Link>
        </Button>
      </EmptyContent>
    </Empty>
  )
}
