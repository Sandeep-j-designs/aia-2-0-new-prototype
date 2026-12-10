"use client"

import * as React from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { FormProvider, useForm } from "react-hook-form"
import { toast } from "sonner"

import {
  gstApplicabilities,
  gstRates,
  ledgerGroups,
  ledgerTypes,
  tdsNatures,
  type Ledger,
} from "@/lib/purchase-voucher/masters"
import {
  emptyLedgerMaster,
  ledgerMasterSchema,
  type LedgerMaster,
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

type CreateLedgerDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated: (ledger: Ledger) => void
  /** Prefills the name, e.g. with what was typed in the ledger search. */
  defaultName?: string
  /** Prefills more of the master, e.g. with what was read from a bill. */
  defaults?: Partial<LedgerMaster>
}

export function CreateLedgerDialog({
  open,
  onOpenChange,
  onCreated,
  defaultName = "",
  defaults,
}: CreateLedgerDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>New Ledger</DialogTitle>
          <DialogDescription>
            Adds the ledger to your masters and syncs it to Tally.
          </DialogDescription>
        </DialogHeader>
        {/* Mounted only while open, so every visit starts empty. */}
        <CreateLedgerForm
          defaultName={defaultName}
          defaults={defaults}
          onCreated={(ledger) => {
            onCreated(ledger)
            onOpenChange(false)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

function CreateLedgerForm({
  defaultName,
  defaults,
  onCreated,
}: {
  defaultName: string
  defaults?: Partial<LedgerMaster>
  onCreated: (ledger: Ledger) => void
}) {
  const { addLedger } = useMasters()
  const form = useForm<LedgerMaster>({
    resolver: zodResolver(ledgerMasterSchema),
    defaultValues: { ...emptyLedgerMaster, name: defaultName, ...defaults },
  })
  const { control } = form

  // DEV: POST the master; the duplicate check belongs here too.
  function create(master: LedgerMaster) {
    const ledger: Ledger = {
      value: crypto.randomUUID(),
      label: master.name,
      description: master.hsn ? `SAC ${master.hsn}` : master.under,
      hsn: master.hsn,
      gstRate: master.gstApplicability === "applicable" ? master.gstRate : "0",
    }
    addLedger(ledger)
    toast.success(`${master.name} created`)
    onCreated(ledger)
  }

  return (
    <>
      <FormProvider {...form}>
        <FieldMarks mode="required">
          <form
            id="create-ledger"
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
                    placeholder="E.g., Freight inward"
                    description="The kind of expense this line describes."
                  />
                  <SelectField
                    control={control}
                    name="under"
                    label="Under"
                    required
                    options={ledgerGroups}
                    placeholder="Select Under"
                  />
                  <SelectField
                    control={control}
                    name="ledgerType"
                    label="Type of Ledger"
                    options={ledgerTypes}
                  />
                  <div className="flex flex-col gap-3 pt-6">
                    <SwitchField
                      control={control}
                      name="billByBill"
                      label="Maintain balances bill by bill"
                    />
                    <SwitchField
                      control={control}
                      name="affectsInventory"
                      label="Inventory values are affected"
                    />
                    <SwitchField
                      control={control}
                      name="dutiesAndTaxes"
                      label="Behave as Duties & Taxes Ledger"
                    />
                  </div>
                </FieldGroup>
              </FieldSet>
              <FieldSet>
                <FieldLegend variant="label">Statutory Details</FieldLegend>
                <FieldGroup className="grid gap-4 sm:grid-cols-2">
                  <SelectField
                    control={control}
                    name="gstApplicability"
                    label="GST Applicability"
                    required
                    options={gstApplicabilities}
                  />
                  <TextField
                    control={control}
                    name="hsn"
                    label="HSN/SAC"
                    placeholder="e.g. 996511"
                    inputMode="numeric"
                    maxLength={8}
                  />
                  <SelectField
                    control={control}
                    name="gstRate"
                    label="GST Rate"
                    options={gstRates}
                  />
                  <SelectField
                    control={control}
                    name="tdsNature"
                    label="Nature of Payment (TDS)"
                    options={tdsNatures}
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
              <MasterAddressFields />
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
        <Button type="submit" form="create-ledger">
          Confirm creation
        </Button>
      </DialogFooter>
    </>
  )
}
