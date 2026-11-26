"use client"

import { PlusIcon } from "@/components/icons"
import { useFormContext, useWatch } from "react-hook-form"

import type { Option } from "@/lib/options"
import {
  additionalSections,
  type FieldConfiguration,
} from "@/lib/purchase-voucher/additional-fields"
import { branches } from "@/lib/purchase-voucher/masters"
import type { PurchaseVoucher } from "@/lib/purchase-voucher/schema"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { FieldGroup } from "@/components/ui/field"
import { AdditionalFieldControl } from "./dialogs/additional-fields-dialog"
import { useMasters } from "./masters-provider"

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

/**
 * The record panel's Additional Details: the sections Field Configuration
 * has on, laid out inline like Bill Details, so they read with the rest of
 * the voucher and edit in place instead of behind a dialog.
 */
export function AdditionalDetailsSection({
  configuration,
}: {
  configuration: FieldConfiguration
}) {
  const { control } = useFormContext<PurchaseVoucher>()
  const { vendors } = useMasters()
  const parties: Option[] = [...branches, ...vendors]
  const sections = additionalSections.filter(
    (section) => configuration[section.id].enabled
  )
  if (sections.length === 0) return null

  return (
    <Card>
      <CardHeader>
        <CardTitle>Additional Details</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {sections.map((section) => (
          <div key={section.id} className="flex flex-col gap-3">
            {sections.length > 1 && (
              <h3 className="text-label-medium text-label">{section.title}</h3>
            )}
            <FieldGroup className="grid gap-x-5 gap-y-4 @md:grid-cols-2 @2xl:grid-cols-4">
              {section.fields
                .filter((field) => configuration[section.id].fields[field.id])
                .map((field) => (
                  <AdditionalFieldControl
                    key={field.id}
                    control={control}
                    field={field}
                    parties={parties}
                  />
                ))}
            </FieldGroup>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}
