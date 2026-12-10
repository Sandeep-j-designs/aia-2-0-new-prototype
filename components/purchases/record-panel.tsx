"use client"

import * as React from "react"
import { toast } from "sonner"

import { formatINR } from "@/lib/format"
import type { PurchaseBill } from "@/lib/purchases/bills"
import { Trash2Icon } from "@/components/icons"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { MastersProvider } from "@/components/purchase-voucher/masters-provider"
import { PurchaseVoucherForm } from "@/components/purchase-voucher/purchase-voucher-form"
import {
  LineOrderCell,
  LineQtyAllowance,
  OrderMatchCard,
  resolveMatch,
  withMatch,
} from "@/components/purchase-orders/order-match-card"
import { useOrders } from "@/components/purchase-orders/orders-provider"
import {
  RecordPanel as RecordFrame,
  SyncTool,
  ToolButton,
  useRecordEditing,
} from "@/components/record/record-panel"
import { BillDocument } from "./bill-document"
import { useBills } from "./bills-provider"
import { DotLabel } from "./statuses"

const FORM_ID = "record-panel-form"

/**
 * An approved bill, docked beside All bills (the shared record panel). The
 * voucher reads through its own form, flattened; Edit gives the controls
 * back in place, and on the expanded panel brings the bill in beside it.
 */
export function RecordPanel({
  bill,
  rows,
  onOpen,
  onClose,
  onDelete,
  expanded,
  onExpandedChange,
}: {
  bill: PurchaseBill
  /** All bills' rows, in the order the table shows them. */
  rows: PurchaseBill[]
  onOpen: (bill: PurchaseBill) => void
  /** Back to the table at full width. */
  onClose: () => void
  onDelete: (bill: PurchaseBill) => void
  expanded: boolean
  onExpandedChange: (expanded: boolean) => void
}) {
  const store = useBills()
  const orders = useOrders()
  const [confirming, setConfirming] = React.useState(false)
  const hasDocument = Boolean(bill.file)
  const edit = useRecordEditing({
    recordId: bill.id,
    expanded,
    onExpandedChange,
    hasDocument,
  })
  const at = rows.findIndex((row) => row.id === bill.id)

  return (
    <RecordFrame
      label="Approved voucher"
      noun="bill"
      at={at}
      count={rows.length}
      onStep={(by) => onOpen(rows[at + by])}
      onClose={onClose}
      expanded={expanded}
      onExpandedChange={onExpandedChange}
      editing={edit.editing}
      onEdit={edit.startEdit}
      onCancelEdit={edit.cancelEdit}
      formId={FORM_ID}
      tools={
        <>
          <ToolButton
            label="Delete bill"
            danger
            onClick={() => setConfirming(true)}
          >
            <Trash2Icon />
          </ToolButton>
          <SyncTool status={bill.syncStatus} error={bill.syncError} />
        </>
      }
      document={hasDocument ? <BillDocument bill={bill} /> : undefined}
    >
      <MastersProvider>
        <PurchaseVoucherForm
          key={bill.id}
          resetKey={edit.version}
          embedded
          reading={!edit.editing}
          formId={FORM_ID}
          defaultValues={bill.voucher}
          intro={
            // The record's name over its form; on Edit it crossfades into
            // the mode bar in the same slot.
            <header className="flex items-center gap-3 border-b pb-5">
              <h1 className="truncate text-heading-xlarge font-light">
                {bill.voucherNo}
              </h1>
              <DotLabel tone="success">Approved</DotLabel>
              <span className="ml-auto text-heading-medium tabular-nums">
                {formatINR(bill.amount)}
              </span>
            </header>
          }
          matching={<OrderMatchCard billId={bill.id} />}
          qtyAllowance={(index) => (
            <LineQtyAllowance index={index} billId={bill.id} />
          )}
          orderCell={(index) => (
            <LineOrderCell index={index} billId={bill.id} />
          )}
          onSubmit={(voucher) => {
            // An edit re-links: the flags show on the card as it's edited,
            // so saving doesn't ask again.
            const match = resolveMatch(orders, voucher, bill.id)
            const linked = withMatch(voucher, match)
            store.approve(bill.id, linked)
            orders.linkBill(
              { id: bill.id, voucherNo: linked.voucherNo, date: linked.billDate },
              linked,
              match.pairs
            )
            edit.leaveEdit()
            toast.success(`${voucher.voucherNo} saved`, {
              description:
                bill.syncStatus === "synced"
                  ? "Sync it to Tally again to update the voucher there."
                  : "Ready to sync to Tally.",
            })
          }}
        />
      </MastersProvider>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {bill.voucherNo}?</AlertDialogTitle>
            <AlertDialogDescription>
              It&apos;s removed from Purchases. This can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => onDelete(bill)}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </RecordFrame>
  )
}
