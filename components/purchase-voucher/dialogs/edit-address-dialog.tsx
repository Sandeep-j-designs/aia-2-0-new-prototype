"use client"

import * as React from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { FormProvider, useForm, useWatch } from "react-hook-form"
import { toast } from "sonner"
import { z } from "zod"

import { countries, states } from "@/lib/states"
import type { Vendor, VendorAddress } from "@/lib/purchase-voucher/masters"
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
import { ComboboxField } from "@/components/form/combobox-field"
import { FieldMarks } from "@/components/form/form-field"
import { SelectField } from "@/components/form/select-field"
import { TextField } from "@/components/form/text-field"
import { useMasters } from "../masters-provider"

const addressSchema = z
  .object({
    line1: z.string().trim().min(1, "Enter the first address line"),
    line2: z.string(),
    line3: z.string(),
    country: z.string().min(1, "Select a country"),
    state: z.string(),
    city: z.string().trim().min(1, "Enter the city"),
    pincode: z.string(),
  })
  .superRefine((address, ctx) => {
    // State and the 6-digit pincode only exist for Indian addresses.
    if (address.country !== "IN") return
    if (!address.state)
      ctx.addIssue({
        code: "custom",
        path: ["state"],
        message: "Select a state",
      })
    if (!/^\d{6}$/.test(address.pincode))
      ctx.addIssue({
        code: "custom",
        path: ["pincode"],
        message: "A pincode is 6 digits",
      })
  })

type AddressForm = z.infer<typeof addressSchema>

const emptyAddress: AddressForm = {
  line1: "",
  line2: "",
  line3: "",
  country: "IN",
  state: "",
  city: "",
  pincode: "",
}

type EditAddressDialogProps = {
  vendor: Vendor
  /** The address being edited; null adds a new one. */
  address: VendorAddress | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved: (address: VendorAddress) => void
}

/** Edits or adds one of a vendor's addresses; saving writes the master. */
export function EditAddressDialog({
  vendor,
  address,
  open,
  onOpenChange,
  onSaved,
}: EditAddressDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{address ? "Edit Address" : "Add Address"}</DialogTitle>
          <DialogDescription>
            Saved to {vendor.label} in your masters and synced to Tally.
          </DialogDescription>
        </DialogHeader>
        {/* Mounted only while open, so every visit starts from the master. */}
        <EditAddressForm
          vendor={vendor}
          address={address}
          onSaved={(saved) => {
            onSaved(saved)
            onOpenChange(false)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

function EditAddressForm({
  vendor,
  address,
  onSaved,
}: {
  vendor: Vendor
  address: VendorAddress | null
  onSaved: (address: VendorAddress) => void
}) {
  const { saveVendorAddress } = useMasters()
  const form = useForm<AddressForm>({
    resolver: zodResolver(addressSchema),
    defaultValues: address ?? emptyAddress,
  })
  const { control, setValue } = form
  const country = useWatch({ control, name: "country" })
  const inIndia = country === "IN"

  // DEV: PUT/POST the vendor's address on the masters API.
  function save(values: AddressForm) {
    const saved: VendorAddress = {
      ...values,
      id: address?.id ?? crypto.randomUUID(),
      state: inIndia ? values.state : "",
    }
    saveVendorAddress(vendor.value, saved)
    toast.success(
      address
        ? `Address updated for ${vendor.label}`
        : `Address added to ${vendor.label}`
    )
    onSaved(saved)
  }

  return (
    <>
      <FormProvider {...form}>
        <FieldMarks mode="required">
          <form
            id="edit-address"
            noValidate
            onSubmit={(event) => {
              // The voucher form wraps this dialog; keep its submit out of it.
              event.stopPropagation()
              form.handleSubmit(save)(event)
            }}
          >
            <FieldGroup className="grid gap-4 sm:grid-cols-2">
              <TextField
                control={control}
                name="line1"
                label="Address line 1"
                required
                placeholder="Building, street"
                className="sm:col-span-2"
              />
              <TextField
                control={control}
                name="line2"
                label="Address line 2"
                placeholder="Area, locality"
                className="sm:col-span-2"
              />
              <TextField
                control={control}
                name="line3"
                label="Address line 3"
                placeholder="Landmark"
                className="sm:col-span-2"
              />
              <SelectField
                control={control}
                name="country"
                label="Country"
                required
                options={countries}
                onSelect={(option) => {
                  if (option?.value !== "IN") setValue("state", "")
                }}
              />
              <ComboboxField
                control={control}
                name="state"
                label="State"
                required={inIndia}
                disabled={!inIndia}
                options={states}
                placeholder={inIndia ? "Select State" : "Not applicable"}
                searchPlaceholder="Search states"
                emptyMessage="No state matches."
              />
              <TextField
                control={control}
                name="city"
                label="City"
                required
                placeholder="Enter City"
              />
              <TextField
                control={control}
                name="pincode"
                label="Pincode"
                required={inIndia}
                placeholder={inIndia ? "6 digits" : "Postal code"}
                inputMode={inIndia ? "numeric" : "text"}
                maxLength={inIndia ? 6 : 10}
              />
            </FieldGroup>
          </form>
        </FieldMarks>
      </FormProvider>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Discard
          </Button>
        </DialogClose>
        <Button type="submit" form="edit-address">
          Save &amp; Select
        </Button>
      </DialogFooter>
    </>
  )
}
