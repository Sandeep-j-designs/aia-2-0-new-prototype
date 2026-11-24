"use client"

import { useForm, useFormContext } from "react-hook-form"

import { gstRates, taxabilities } from "@/lib/purchase-voucher/masters"
import type { PurchaseVoucher } from "@/lib/purchase-voucher/schema"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { FieldGroup } from "@/components/ui/field"
import { FieldMarks } from "@/components/form/form-field"
import { SelectField } from "@/components/form/select-field"
import { TextField } from "@/components/form/text-field"

type Line = `items.${number}` | `ledgers.${number}`
type GstDetails = { hsn: string; taxability: string; gstRate: string }

type GstDetailsDialogProps = {
  /** The line being edited, e.g. `items.0`. */
  line: Line
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** HSN/SAC, taxability and rate for one line, edited off to the side. */
export function GstDetailsDialog({
  line,
  open,
  onOpenChange,
}: GstDetailsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>GST Rate and Related Details</DialogTitle>
          <DialogDescription>
            Applies to this line only; the master keeps its own.
          </DialogDescription>
        </DialogHeader>
        {/* Mounted only while open, so it starts from the line's values. */}
        <GstDetailsForm line={line} onSaved={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

function GstDetailsForm({
  line,
  onSaved,
}: {
  line: Line
  onSaved: () => void
}) {
  const voucher = useFormContext<PurchaseVoucher>()
  const [hsn, taxability, gstRate] = voucher.getValues([
    `${line}.hsn`,
    `${line}.taxability`,
    `${line}.gstRate`,
  ])
  const form = useForm<GstDetails>({
    defaultValues: { hsn, taxability, gstRate },
  })

  function save(details: GstDetails) {
    voucher.setValue(`${line}.hsn`, details.hsn)
    voucher.setValue(`${line}.taxability`, details.taxability)
    voucher.setValue(`${line}.gstRate`, details.gstRate)
    onSaved()
  }

  return (
    <>
      <FieldMarks mode="required">
        <form
          id="gst-details"
          noValidate
          onSubmit={(event) => {
            event.stopPropagation()
            form.handleSubmit(save)(event)
          }}
        >
          <FieldGroup className="grid gap-4 sm:grid-cols-2">
            <TextField
              control={form.control}
              name="hsn"
              label="HSN/SAC"
              placeholder="e.g. 1512"
              inputMode="numeric"
              maxLength={8}
              className="sm:col-span-2"
            />
            <SelectField
              control={form.control}
              name="taxability"
              label="Taxability"
              options={taxabilities}
            />
            <SelectField
              control={form.control}
              name="gstRate"
              label="GST Rate"
              options={gstRates}
            />
          </FieldGroup>
        </form>
      </FieldMarks>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" form="gst-details">
          Set details
        </Button>
      </DialogFooter>
    </>
  )
}
