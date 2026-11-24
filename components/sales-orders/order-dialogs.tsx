"use client"

import * as React from "react"

import type { SalesOrder } from "@/lib/sales-orders/orders"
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

/** Only drafts can be deleted; a confirmed order is cancelled instead. */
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
            {count === 1 ? "It's" : "They're"} removed from Sales Orders.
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
 * Calling off an order nothing has gone out against. The reason is required
 * and stays on the order's history (closing is always deliberate).
 */
export function CancelOrderDialog({
  so,
  onConfirm,
  onOpenChange,
}: {
  so: SalesOrder | null
  onConfirm: (reason: string) => void
  onOpenChange: (open: boolean) => void
}) {
  const [reason, setReason] = React.useState("")
  const [tried, setTried] = React.useState(false)
  const missing = reason.trim() === ""

  return (
    <Dialog
      open={so !== null}
      onOpenChange={(open) => {
        if (!open) {
          setReason("")
          setTried(false)
        }
        onOpenChange(open)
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
            <DialogTitle>Cancel {so?.soNo}?</DialogTitle>
            <DialogDescription>
              Nothing has been dispatched or invoiced against it. Let the customer
              know; the order stays in the list as Cancelled.
            </DialogDescription>
          </DialogHeader>
          <Field data-invalid={tried && missing ? true : undefined}>
            <FieldLabel htmlFor="cancel-reason">Reason</FieldLabel>
            <Textarea
              id="cancel-reason"
              autoFocus
              rows={3}
              value={reason}
              aria-invalid={tried && missing ? true : undefined}
              placeholder="e.g. Customer moved the order to another depot"
              onChange={(event) => setReason(event.target.value)}
            />
            {tried && missing && (
              <FieldError>Say why it&apos;s cancelled</FieldError>
            )}
          </Field>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Keep order
            </Button>
            <Button type="submit" variant="destructive">
              Cancel order
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
