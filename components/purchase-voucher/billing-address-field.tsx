"use client"

import * as React from "react"
import { useFormContext, useWatch } from "react-hook-form"

import { findOption } from "@/lib/options"
import {
  formatAddress,
  type VendorAddress,
} from "@/lib/purchase-voucher/masters"
import type { PurchaseVoucher } from "@/lib/purchase-voucher/schema"
import { Button } from "@/components/ui/button"
import { ComboboxField } from "@/components/form/combobox-field"
import { EditAddressDialog } from "./dialogs/edit-address-dialog"
import { useMasters } from "./masters-provider"

/**
 * The vendor's addresses from the master. Each row can be edited, and the
 * foot of the list adds one; either way the master changes and the saved
 * address becomes this bill's.
 */
export function BillingAddressField({
  className,
  label = "Billing Address",
  party = { field: "vendorId", noun: "vendor" },
}: {
  className?: string
  label?: string
  /** The form field holding the party, and what to call it. A sales order
   * picks a customer, whose master has the vendor's shape. */
  party?: { field: string; noun: string }
}) {
  const { control, setValue } = useFormContext<PurchaseVoucher>()
  const { vendors } = useMasters()
  const vendorId = useWatch({
    control,
    name: party.field as "vendorId",
  })
  const vendor = findOption(vendors, vendorId)
  // The address in the dialog: an address to edit, "new", or closed (null).
  const [editing, setEditing] = React.useState<VendorAddress | "new" | null>(
    null
  )

  const options = (vendor?.addresses ?? []).map((address) => ({
    value: address.id,
    label: formatAddress(address),
    address,
  }))

  return (
    <>
      <ComboboxField
        control={control}
        name="billingAddressId"
        label={label}
        className={className}
        options={options}
        disabled={!vendor}
        placeholder={
          vendor ? `Select ${label}` : `Select a ${party.noun} first`
        }
        searchPlaceholder="Search addresses"
        emptyMessage="No address matches."
        itemAction={(option) => (
          <Button
            type="button"
            variant="link"
            size="xs"
            // The highlighted row recolours its text; the action stays a link.
            className="text-primary!"
            aria-label={`Edit ${option.label}`}
            onClick={() => setEditing(option.address)}
          >
            Edit
          </Button>
        )}
        create={{ label: "Add address", onCreate: () => setEditing("new") }}
      />
      {vendor && (
        <EditAddressDialog
          vendor={vendor}
          address={editing === "new" ? null : editing}
          open={editing !== null}
          onOpenChange={(open) => !open && setEditing(null)}
          onSaved={(address) =>
            setValue("billingAddressId", address.id, {
              shouldDirty: true,
              shouldValidate: true,
            })
          }
        />
      )}
    </>
  )
}
