"use client"

import * as React from "react"

import type { PurchaseOrder } from "@/lib/purchase-orders/orders"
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
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Textarea } from "@/components/ui/textarea"

/** Only drafts can be deleted; a raised order is cancelled instead. */
export function DeleteOrdersDialog({
  names,
  onConfirm,
  onOpenChange,
}: {
  /** PO nos.; none = closed. */
  names: string[] | null
  onConfirm: () => void
  onOpenChange: (open: boolean) => void
}) {
  const count = names?.length ?? 0
  return (
    <AlertDialog open={count > 0} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {count === 1
              ? `Delete draft ${names![0]}?`
              : `Delete ${count} drafts?`}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {count === 1 ? "It's" : "They're"} removed from Purchase Orders.
            This can&apos;t be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={onConfirm}>
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/**
 * One dialog for ending or pausing an order with a reason: cancel, close
 * short, put on hold. Closing is always deliberate, so the reason stays on
 * the order's history; a hold's reason is optional.
 */
export function ReasonDialog({
  open,
  title,
  description,
  label = "Reason",
  placeholder,
  optional,
  confirmLabel,
  keepLabel,
  destructive,
  missingText = "Say why",
  onConfirm,
  onOpenChange,
  children,
}: {
  open: boolean
  title: string
  description: string
  label?: string
  placeholder: string
  optional?: boolean
  confirmLabel: string
  keepLabel: string
  destructive?: boolean
  missingText?: string
  onConfirm: (reason: string) => void
  onOpenChange: (open: boolean) => void
  /** Between the description and the reason: what the action leaves. */
  children?: React.ReactNode
}) {
  const [reason, setReason] = React.useState("")
  const [tried, setTried] = React.useState(false)
  const missing = !optional && reason.trim() === ""

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setReason("")
          setTried(false)
        }
        onOpenChange(next)
      }}
    >
      <DialogContent className="sm:max-w-md">
        <form
          noValidate
          className="contents"
          onSubmit={(event) => {
            event.preventDefault()
            setTried(true)
            if (missing) return
            onConfirm(reason.trim())
            setReason("")
            setTried(false)
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          {children}
          <Field data-invalid={tried && missing ? true : undefined}>
            <FieldLabel htmlFor="order-reason">
              {label}
              {optional && (
                <span className="text-body-small text-muted-foreground">
                  Optional
                </span>
              )}
            </FieldLabel>
            <Textarea
              id="order-reason"
              autoFocus
              rows={3}
              value={reason}
              aria-invalid={tried && missing ? true : undefined}
              placeholder={placeholder}
              onChange={(event) => setReason(event.target.value)}
            />
            {tried && missing && <FieldError>{missingText}</FieldError>}
          </Field>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              {keepLabel}
            </Button>
            <Button
              type="submit"
              variant={destructive ? "destructive" : "default"}
            >
              {confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** Calling off an order nothing has come in against. */
export function CancelOrderDialog({
  po,
  onConfirm,
  onOpenChange,
}: {
  po: PurchaseOrder | null
  onConfirm: (reason: string) => void
  onOpenChange: (open: boolean) => void
}) {
  return (
    <ReasonDialog
      open={po !== null}
      title={`Cancel ${po?.poNo ?? ""}?`}
      description="Nothing has been received or billed against it. Let the vendor know; the order stays in the list as Cancelled."
      placeholder="e.g. Vendor can't deliver by the date"
      missingText="Say why it's cancelled"
      keepLabel="Keep order"
      confirmLabel="Cancel order"
      destructive
      onConfirm={onConfirm}
      onOpenChange={onOpenChange}
    />
  )
}

/** Short-close: part came, the rest won't. Tally pre-closes the rest. */
export function ShortCloseDialog({
  po,
  remaining,
  onConfirm,
  onOpenChange,
}: {
  po: PurchaseOrder | null
  /** What's left per line, already worded: "4,000 kg crude palm oil". */
  remaining: string[]
  onConfirm: (reason: string) => void
  onOpenChange: (open: boolean) => void
}) {
  return (
    <ReasonDialog
      open={po !== null}
      title={`Close ${po?.poNo ?? ""} short?`}
      description="What's still to come is cancelled and the order closes. Receipt notes and bills already against it stay linked."
      placeholder="e.g. Vendor can't supply the rest this season"
      missingText="Say why it's closed short"
      keepLabel="Keep open"
      confirmLabel="Close short"
      onConfirm={onConfirm}
      onOpenChange={onOpenChange}
    >
      {remaining.length > 0 && (
        <p className="text-body-medium">
          <span className="text-label">Won&apos;t come: </span>
          {remaining.join(", ")}
        </p>
      )}
    </ReasonDialog>
  )
}

export function HoldDialog({
  po,
  onConfirm,
  onOpenChange,
}: {
  po: PurchaseOrder | null
  onConfirm: (reason: string) => void
  onOpenChange: (open: boolean) => void
}) {
  return (
    <ReasonDialog
      open={po !== null}
      title={`Put ${po?.poNo ?? ""} on hold?`}
      description="Nothing can be received against it until it's taken off hold. Bills can still be linked."
      placeholder="e.g. Waiting on the vendor's revised quote"
      optional
      keepLabel="Keep open"
      confirmLabel="Put on hold"
      onConfirm={onConfirm}
      onOpenChange={onOpenChange}
    />
  )
}
