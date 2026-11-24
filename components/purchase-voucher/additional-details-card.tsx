"use client"

import { PlusIcon } from "@/components/icons"
import { useWatch } from "react-hook-form"

import type { FieldConfiguration } from "@/lib/purchase-voucher/additional-fields"
import type { PurchaseVoucher } from "@/lib/purchase-voucher/schema"
import { Button } from "@/components/ui/button"

export function AdditionalDetailsCard({
  configuration,
  onAdd,
}: {
  configuration: FieldConfiguration
  onAdd: () => void
}) {
  const additional = useWatch<PurchaseVoucher, "additional">({
    name: "additional",
  })
  const sections = Object.values(configuration).filter((s) => s.enabled).length
  const filled = Object.values(additional ?? {}).filter(Boolean).length

  // Foundations "More details" bar: a sunken strip for the secondary fields.
  return (
    <div className="flex min-h-10 items-center gap-2 rounded-md border bg-muted py-1 pr-1 pl-3 text-body-medium">
      <span className="text-label-medium">Additional Details</span>
      <span className="text-muted-foreground">
        {sections === 1
          ? "1 section available"
          : `${sections} sections available`}
        {filled > 0 &&
          ` · ${filled} ${filled === 1 ? "field" : "fields"} filled`}
      </span>
      <Button
        type="button"
        variant="ghost"
        className="ml-auto hover:bg-background"
        disabled={sections === 0}
        onClick={onAdd}
      >
        <PlusIcon data-icon="inline-start" />
        {filled > 0 ? "Edit Details" : "Add Details"}
      </Button>
    </div>
  )
}
