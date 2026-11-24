"use client"

import { useFormContext } from "react-hook-form"

import { countries, states } from "@/lib/states"
import type { MasterContact } from "@/lib/purchase-voucher/master-schema"
import { FieldGroup, FieldLegend, FieldSet } from "@/components/ui/field"
import { AmountField } from "@/components/form/amount-field"
import { ComboboxField } from "@/components/form/combobox-field"
import { SelectField } from "@/components/form/select-field"
import { TextField } from "@/components/form/text-field"
import { TextareaField } from "@/components/form/textarea-field"

const BALANCE_SIDES = [
  { value: "dr", label: "Dr" },
  { value: "cr", label: "Cr" },
]

// Shared by every master's create form; each form's schema extends
// masterContactSchema, so these names exist on all of them.

export function MasterAddressFields() {
  const { control } = useFormContext<MasterContact>()

  return (
    <FieldSet>
      <FieldLegend variant="label">Address</FieldLegend>
      <FieldGroup className="grid gap-4 sm:grid-cols-2">
        <TextareaField
          control={control}
          name="address"
          label="Address"
          placeholder="Enter Address"
          className="sm:col-span-2"
        />
        <ComboboxField
          control={control}
          name="state"
          label="State"
          options={states}
          placeholder="Select State"
          searchPlaceholder="Search states"
          emptyMessage="No state matches."
        />
        <SelectField
          control={control}
          name="country"
          label="Country"
          options={countries}
        />
        <TextField
          control={control}
          name="pincode"
          label="Pincode"
          placeholder="6 digits"
          inputMode="numeric"
          maxLength={6}
        />
        <TextField
          control={control}
          name="mobile"
          label="Mobile No"
          placeholder="10 digits"
          inputMode="tel"
          maxLength={10}
        />
        <TextField
          control={control}
          name="email"
          label="Email ID"
          placeholder="Enter Email"
          inputMode="email"
          className="sm:col-span-2"
        />
      </FieldGroup>
    </FieldSet>
  )
}

export function OpeningBalanceFields({ asAt }: { asAt: string }) {
  const { control } = useFormContext<MasterContact>()

  return (
    <FieldSet>
      <FieldLegend variant="label">Opening Balance</FieldLegend>
      <FieldGroup className="grid gap-4 sm:grid-cols-[1fr_6rem]">
        <AmountField
          control={control}
          name="openingBalance"
          label={`Opening Balance as at ${asAt}`}
          prefix="₹"
        />
        <SelectField
          control={control}
          name="balanceSide"
          label="Dr/Cr"
          options={BALANCE_SIDES}
        />
      </FieldGroup>
    </FieldSet>
  )
}
