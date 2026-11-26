"use client"

import {
  useForm,
  useFormContext,
  type Control,
  type FieldValues,
} from "react-hook-form"

import { findOption, type Option } from "@/lib/options"
import { countries, states } from "@/lib/states"
import {
  additionalSections,
  type AdditionalField,
  type FieldConfiguration,
} from "@/lib/purchase-voucher/additional-fields"
import {
  branches,
  gstTreatments,
  voucherTypes,
  formatAddress,
} from "@/lib/purchase-voucher/masters"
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
import { FieldGroup, FieldLegend, FieldSet } from "@/components/ui/field"
import { FieldMarks } from "@/components/form/form-field"
import { ComboboxField } from "@/components/form/combobox-field"
import { SelectField } from "@/components/form/select-field"
import { TextField } from "@/components/form/text-field"
import { TextareaField } from "@/components/form/textarea-field"
import { useMasters } from "../masters-provider"

type AdditionalValues = { additional: Record<string, string> }

type AdditionalFieldsDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  configuration: FieldConfiguration
}

export function AdditionalFieldsDialog({
  open,
  onOpenChange,
  configuration,
}: AdditionalFieldsDialogProps) {
  const { getValues } = useFormContext<PurchaseVoucher>()
  const voucherType = findOption(voucherTypes, getValues("voucherTypeId"))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Additional Fields</DialogTitle>
          <DialogDescription>
            {voucherType?.label ?? "Purchase"}
          </DialogDescription>
        </DialogHeader>
        {/* Mounted only while open, so edits start from the voucher's values. */}
        <AdditionalFieldsForm
          configuration={configuration}
          onSaved={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}

function AdditionalFieldsForm({
  configuration,
  onSaved,
}: {
  configuration: FieldConfiguration
  onSaved: () => void
}) {
  const voucher = useFormContext<PurchaseVoucher>()
  const { vendors } = useMasters()
  const form = useForm<AdditionalValues>({
    defaultValues: {
      additional: {
        ...Object.fromEntries(
          additionalSections.flatMap((section) =>
            section.fields.map((field) => [field.id, ""])
          )
        ),
        ...voucher.getValues("additional"),
      },
    },
  })
  const parties: Option[] = [...branches, ...vendors]
  const sections = additionalSections.filter(
    (section) => configuration[section.id].enabled
  )

  function save({ additional }: AdditionalValues) {
    voucher.setValue("additional", additional)
    onSaved()
  }

  return (
    <>
      <FieldMarks mode="required">
        <form
          id="additional-fields"
          noValidate
          onSubmit={(event) => {
            event.stopPropagation()
            form.handleSubmit(save)(event)
          }}
          className="-mx-4 overflow-y-auto px-4"
        >
          <FieldGroup>
            <FromYourBill />
            {sections.map((section) => (
              <FieldSet key={section.id}>
                <FieldLegend variant="label">{section.title}</FieldLegend>
                <FieldGroup className="grid gap-4 sm:grid-cols-2">
                  {section.fields
                    .filter(
                      (field) => configuration[section.id].fields[field.id]
                    )
                    .map((field) => (
                      <AdditionalFieldControl
                        key={field.id}
                        control={form.control}
                        field={field}
                        parties={parties}
                      />
                    ))}
                </FieldGroup>
              </FieldSet>
            ))}
          </FieldGroup>
        </form>
      </FieldMarks>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" form="additional-fields">
          Save
        </Button>
      </DialogFooter>
    </>
  )
}

/** One additional field, bound to `additional.<id>` of whichever form owns
    it: the dialog's own, or the voucher's (the record panel, inline). */
export function AdditionalFieldControl<T extends FieldValues>({
  control,
  field,
  parties,
}: {
  control: Control<T>
  field: AdditionalField
  parties: Option[]
}) {
  const common = {
    control: control as unknown as Control<AdditionalValues>,
    name: `additional.${field.id}`,
    label: field.label,
    description: field.description,
  } as const

  switch (field.type) {
    case "party":
      return (
        <ComboboxField
          {...common}
          options={parties}
          placeholder={field.placeholder}
          searchPlaceholder="Search parties"
          emptyMessage="No party matches."
          className="sm:col-span-2"
        />
      )
    case "state":
      return (
        <ComboboxField
          {...common}
          options={states}
          placeholder={field.placeholder}
          searchPlaceholder="Search states"
          emptyMessage="No state matches."
        />
      )
    case "country":
      return (
        <SelectField
          {...common}
          options={countries}
          placeholder={field.placeholder}
        />
      )
    case "textarea":
      return (
        <TextareaField
          {...common}
          placeholder={field.placeholder}
          className="sm:col-span-2"
        />
      )
    case "text":
      return <TextField {...common} placeholder={field.placeholder} />
  }
}

/** What the bill already says about the parties, for reference. */
function FromYourBill() {
  const { getValues } = useFormContext<PurchaseVoucher>()
  const { vendors } = useMasters()
  const [vendorId, billingAddressId, gstTreatment, gstin, source, destination] =
    getValues([
      "vendorId",
      "billingAddressId",
      "gstTreatment",
      "gstin",
      "sourceState",
      "destinationState",
    ])
  const rows = [
    ["Vendor", findOption(vendors, vendorId)?.label],
    [
      "Billing Address",
      (() => {
        const address = findOption(vendors, vendorId)?.addresses.find(
          (a) => a.id === billingAddressId
        )
        return address && formatAddress(address)
      })(),
    ],
    ["GST Treatment", findOption(gstTreatments, gstTreatment)?.label],
    ["GSTIN", gstin],
    ["Source of Supply", findOption(states, source)?.label],
    ["Destination of Supply", findOption(states, destination)?.label],
  ] as const

  return (
    <FieldSet>
      <FieldLegend variant="label">From Your Bill</FieldLegend>
      <dl className="grid gap-x-6 gap-y-2 text-body-medium sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={label} className="flex gap-2">
            <dt className="shrink-0 text-muted-foreground">{label}:</dt>
            <dd className="truncate">{value || "N/A"}</dd>
          </div>
        ))}
      </dl>
    </FieldSet>
  )
}
