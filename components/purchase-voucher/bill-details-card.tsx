"use client"

import * as React from "react"
import { useFormContext, useWatch } from "react-hook-form"

import { states } from "@/lib/states"
import {
  branches,
  costCentres,
  gstTreatments,
  voucherTypes,
  type Vendor,
} from "@/lib/purchase-voucher/masters"
import type { VendorMaster } from "@/lib/purchase-voucher/master-schema"
import { needsGstin, type PurchaseVoucher } from "@/lib/purchase-voucher/schema"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { FieldGroup } from "@/components/ui/field"
import { Separator } from "@/components/ui/separator"
import { ComboboxField } from "@/components/form/combobox-field"
import { DateField } from "@/components/form/date-field"
import { SelectField } from "@/components/form/select-field"
import { TextField } from "@/components/form/text-field"
import { BillingAddressField } from "./billing-address-field"
import { CostCentreField } from "./cost-centre-field"
import { CreateVendorDialog } from "./dialogs/create-vendor-dialog"
import { useMasters } from "./masters-provider"

export function BillDetailsCard() {
  const { control, getValues, setValue } = useFormContext<PurchaseVoucher>()
  const { vendors } = useMasters()
  const gstTreatment = useWatch({ control, name: "gstTreatment" })
  const gstin = useWatch({ control, name: "gstin" })
  const newVendor = useWatch({ control, name: "newVendor" })
  // What the new vendor is prefilled with while the dialog is open, else null.
  const [creatingVendor, setCreatingVendor] = React.useState<{
    name: string
    defaults?: Partial<VendorMaster>
  } | null>(null)

  /** The vendor as the bill prints it, for Create Vendor. */
  function vendorFromBill(): Partial<VendorMaster> {
    const [treatment, state] = getValues(["gstTreatment", "sourceState"])
    return {
      gstin,
      gstTreatment: treatment,
      state,
      address: newVendor?.address ?? "",
      pincode: newVendor?.pincode ?? "",
      // A GSTIN carries the PAN in characters 3 to 12.
      pan: gstin.slice(2, 12),
    }
  }

  function fillFromVendor(vendor: Vendor | null) {
    // Once a vendor is picked, what the bill named no longer matters.
    if (vendor) setValue("newVendor", undefined)
    // A bill's address must be one of its vendor's, so a new vendor resets it.
    setValue("billingAddressId", vendor?.addresses[0]?.id ?? "")
    if (!vendor) return
    setValue("gstTreatment", vendor.gstTreatment)
    setValue("gstin", vendor.gstin)
    setValue("sourceState", vendor.stateCode)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Bill Details</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <FieldGroup className="grid gap-x-5 gap-y-4 @md:grid-cols-2 @2xl:grid-cols-4">
          <SelectField
            control={control}
            name="branchId"
            label="GST Registration (My Branch)"
            required
            options={branches}
            placeholder="Select Location"
            onSelect={(branch) => {
              if (branch) setValue("destinationState", branch.stateCode)
            }}
          />
          <SelectField
            control={control}
            name="voucherTypeId"
            label="Voucher Type"
            required
            options={voucherTypes}
            placeholder="Select Voucher Type"
            // The reverse charge voucher type is what turns RCM on.
            onSelect={(option) =>
              option && setValue("rcm", option.value === "purchase-rcm")
            }
          />
          <TextField
            control={control}
            name="voucherNo"
            label="Voucher No"
            required
            placeholder="Enter Voucher No"
          />
          <DateField
            control={control}
            name="voucherDate"
            label="Voucher Date"
            required
          />
          <DateField
            control={control}
            name="billDate"
            label="Bill Date"
            required
          />
          <DateField
            control={control}
            name="dueDate"
            label="Due Date"
            required
          />
          <TextField
            control={control}
            name="invoiceNo"
            label="Supplier Invoice No."
            required
            placeholder="Enter Supplier Invoice No."
          />
          <CostCentreField />
        </FieldGroup>

        <Separator />

        <h3 className="-mb-2 text-heading-xsmall text-heading">
          Vendor Details
        </h3>
        <FieldGroup className="grid gap-x-5 gap-y-4 @md:grid-cols-2 @2xl:grid-cols-4">
          <ComboboxField
            control={control}
            name="vendorId"
            label="Vendor Name"
            // The row has room, and a vendor's name is the longest value in it.
            className="@2xl:col-span-2"
            required
            options={vendors}
            placeholder="Select Vendor"
            searchPlaceholder="Search vendors"
            emptyMessage="No vendor matches."
            onSelect={fillFromVendor}
            create={{
              label: "Create vendor",
              onCreate: (name) => setCreatingVendor({ name }),
            }}
            newMaster={
              newVendor && {
                name: newVendor.name,
                note: `Not in your vendors. From the bill: ${
                  gstin ? `GSTIN ${gstin}` : "no GSTIN"
                }.`,
                onCreate: () =>
                  setCreatingVendor({
                    name: newVendor.name,
                    defaults: vendorFromBill(),
                  }),
              }
            }
          />
          <ComboboxField
            control={control}
            name="vendorCostCentreId"
            label="Cost Centre"
            options={costCentres}
            placeholder="Select Cost Centre"
            searchPlaceholder="Search cost centres"
            emptyMessage="No cost centre matches."
          />
          <BillingAddressField className="@md:col-span-2 @2xl:col-span-4" />
          <SelectField
            control={control}
            name="gstTreatment"
            label="GST Treatment"
            required
            options={gstTreatments}
            placeholder="Select GST Treatment"
          />
          <TextField
            control={control}
            name="gstin"
            label="GSTIN"
            required={needsGstin(gstTreatment)}
            placeholder="Enter GSTIN"
            maxLength={15}
          />
          <ComboboxField
            control={control}
            name="sourceState"
            label="Source of Supply"
            required
            options={states}
            placeholder="Select Source of Supply"
            searchPlaceholder="Search states"
            emptyMessage="No state matches."
          />
          <ComboboxField
            control={control}
            name="destinationState"
            label="Destination of Supply"
            required
            options={states}
            placeholder="Select Destination of Supply"
            searchPlaceholder="Search states"
            emptyMessage="No state matches."
          />
        </FieldGroup>
      </CardContent>

      <CreateVendorDialog
        open={creatingVendor !== null}
        onOpenChange={(open) => !open && setCreatingVendor(null)}
        defaultName={creatingVendor?.name ?? ""}
        defaults={creatingVendor?.defaults}
        onCreated={(vendor) => {
          setValue("vendorId", vendor.value, { shouldValidate: true })
          fillFromVendor(vendor)
        }}
      />
    </Card>
  )
}
