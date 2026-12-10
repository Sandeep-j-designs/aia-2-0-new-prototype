"use client"

import * as React from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { FormProvider, useForm } from "react-hook-form"
import { toast } from "sonner"

import {
  gstTreatments,
  ledgerGroups,
  type GstTreatment,
  type Vendor,
} from "@/lib/purchase-voucher/masters"
import {
  emptyVendorMaster,
  vendorMasterSchema,
  type VendorMaster,
} from "@/lib/purchase-voucher/master-schema"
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
import { FieldGroup, FieldLegend, FieldSet } from "@/components/ui/field"
import { FieldMarks } from "@/components/form/form-field"
import { SelectField } from "@/components/form/select-field"
import { SwitchField } from "@/components/form/switch-field"
import { TextField } from "@/components/form/text-field"
import { useMasters } from "../masters-provider"
import {
  MasterAddressFields,
  OpeningBalanceFields,
} from "./master-contact-fields"

type CreateVendorDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated: (vendor: Vendor) => void
  /** Prefills the name, e.g. with what was typed in the vendor search. */
  defaultName?: string
  /** Prefills more of the master, e.g. with what was read from a bill. */
  defaults?: Partial<VendorMaster>
  /** "Customer" on the sales side; the master has the same shape. */
  noun?: string
}

export function CreateVendorDialog({
  open,
  onOpenChange,
  onCreated,
  defaultName = "",
  defaults,
  noun = "Vendor",
}: CreateVendorDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Create {noun}</DialogTitle>
          <DialogDescription>
            Adds the {noun.toLowerCase()} to your masters and syncs it to Tally.
          </DialogDescription>
        </DialogHeader>
        {/* Mounted only while open, so every visit starts empty. */}
        <CreateVendorForm
          defaultName={defaultName}
          defaults={defaults}
          onCreated={(vendor) => {
            onCreated(vendor)
            onOpenChange(false)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

function CreateVendorForm({
  defaultName,
  defaults,
  onCreated,
}: {
  defaultName: string
  defaults?: Partial<VendorMaster>
  onCreated: (vendor: Vendor) => void
}) {
  const { addVendor } = useMasters()
  const form = useForm<VendorMaster>({
    resolver: zodResolver(vendorMasterSchema),
    defaultValues: { ...emptyVendorMaster, name: defaultName, ...defaults },
  })
  const { control } = form

  // DEV: POST the master; the duplicate check (Use Existing / Create Anyway)
  // belongs here too.
  function create(master: VendorMaster) {
    const vendor: Vendor = {
      value: crypto.randomUUID(),
      label: master.name,
      description: master.gstin || "Unregistered",
      gstin: master.gstin,
      gstTreatment: master.gstTreatment as GstTreatment,
      stateCode: master.state,
      addresses: master.address
        ? [
            {
              id: crypto.randomUUID(),
              line1: master.address,
              line2: "",
              line3: "",
              country: master.country,
              state: master.state,
              city: "",
              pincode: master.pincode,
            },
          ]
        : [],
    }
    addVendor(vendor)
    toast.success(`${master.name} created`)
    onCreated(vendor)
  }

  return (
    <>
      <FormProvider {...form}>
        <FieldMarks mode="required">
          <form
            id="create-vendor"
            noValidate
            onSubmit={(event) => {
              event.stopPropagation()
              form.handleSubmit(create)(event)
            }}
            className="-mx-4 overflow-y-auto px-4"
          >
            <FieldGroup>
              <FieldSet>
                <FieldLegend variant="label">Basic Details</FieldLegend>
                <FieldGroup className="grid gap-4 sm:grid-cols-2">
                  <TextField
                    control={control}
                    name="name"
                    label="Name"
                    required
                    placeholder="E.g., Kirloskar Brothers Ltd"
                    description="The supplier name printed on the bill."
                  />
                  <SelectField
                    control={control}
                    name="under"
                    label="Under"
                    required
                    options={ledgerGroups}
                    placeholder="Select Under"
                  />
                  <TextField
                    control={control}
                    name="creditDays"
                    label="Default Credit Period (days)"
                    placeholder="e.g. 30"
                    inputMode="numeric"
                    description="A bill’s due date becomes its voucher date plus these days."
                  />
                  <SwitchField
                    control={control}
                    name="billByBill"
                    label="Maintain balances bill by bill"
                    className="self-start pt-6"
                  />
                </FieldGroup>
              </FieldSet>
              <MasterAddressFields />
              <FieldSet>
                <FieldLegend variant="label">Tax Registration</FieldLegend>
                <FieldGroup className="grid gap-4 sm:grid-cols-3">
                  <SelectField
                    control={control}
                    name="gstTreatment"
                    label="GST Treatment"
                    options={gstTreatments}
                  />
                  <TextField
                    control={control}
                    name="gstin"
                    label="GSTIN/UIN"
                    placeholder="15 characters"
                    maxLength={15}
                  />
                  <TextField
                    control={control}
                    name="pan"
                    label="PAN/IT No."
                    placeholder="10 characters"
                    maxLength={10}
                  />
                </FieldGroup>
              </FieldSet>
              <OpeningBalanceFields asAt="1 Apr 2026" />
            </FieldGroup>
          </form>
        </FieldMarks>
      </FormProvider>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" form="create-vendor">
          Confirm creation
        </Button>
      </DialogFooter>
    </>
  )
}
