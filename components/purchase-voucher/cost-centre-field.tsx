"use client"

import * as React from "react"
import { useFormContext, useWatch } from "react-hook-form"

import { findOption, type Option } from "@/lib/options"
import { costCentreClasses, costCentres } from "@/lib/purchase-voucher/masters"
import type { PurchaseVoucher } from "@/lib/purchase-voucher/schema"
import { Badge } from "@/components/ui/badge"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { PickerSearch, PickerTrigger } from "@/components/form/combobox-field"
import { FormField } from "@/components/form/form-field"

type Kind = "centre" | "class"

const KINDS: Record<Kind, { label: string; options: Option[]; empty: string }> =
  {
    centre: {
      label: "Cost Centre",
      options: costCentres,
      empty: "No cost centre matches.",
    },
    class: {
      label: "Cost Centre Class",
      options: costCentreClasses,
      empty: "No cost centre class matches.",
    },
  }

/**
 * One cost centre for the whole voucher, or a cost centre class that splits
 * it. Tabs inside the dropdown pick which list to choose from; the form keeps
 * `costCentreByClass` + `costCentreId`, same as before.
 *
 * Keyboard (in the search box): ← at the start of the text / → at its end
 * switch tabs;
 * ↑ ↓ move through the list, Enter picks.
 */
export function CostCentreField() {
  const { control, setValue } = useFormContext<PurchaseVoucher>()
  const byClass = useWatch({ control, name: "costCentreByClass" })
  const savedKind: Kind = byClass ? "class" : "centre"
  const [tab, setTab] = React.useState<Kind>(savedKind)
  const inputRef = React.useRef<HTMLInputElement | null>(null)
  const anchorRef = React.useRef<HTMLDivElement | null>(null)
  const triggerRef = React.useRef<HTMLButtonElement | null>(null)

  function switchTab(next: Kind) {
    setTab(next)
    // Clicking a tab moves focus into the popup; hand it back to the search.
    requestAnimationFrame(() => inputRef.current?.focus())
  }

  return (
    <FormField<PurchaseVoucher, string>
      control={control}
      name="costCentreId"
      label="Cost Centre"
    >
      {({ field, fieldState, id }) => {
        const selected = findOption(KINDS[savedKind].options, field.value)
        return (
          <Combobox
            items={KINDS[tab].options}
            value={selected ?? null}
            onOpenChange={(open) => open && setTab(savedKind)}
            onValueChange={(option: Option | null) => {
              setValue("costCentreByClass", tab === "class")
              field.onChange(option?.value ?? "")
            }}
            autoHighlight
          >
            <PickerTrigger
              anchorRef={anchorRef}
              triggerRef={(node) => {
                triggerRef.current = node
                field.ref(node)
              }}
              id={id}
              onBlur={field.onBlur}
              invalid={fieldState.invalid}
              label="Cost Centre"
              filled={!!selected}
              onClear={() => {
                setValue("costCentreByClass", false)
                field.onChange("")
                triggerRef.current?.focus()
              }}
              adornment={
                selected && byClass && <Badge variant="secondary">Class</Badge>
              }
            >
              {selected?.label ?? "Select Cost Centre"}
            </PickerTrigger>
            <ComboboxContent anchor={anchorRef}>
              {/* Segmented control: same 6px inset as the list below. */}
              <Tabs
                value={tab}
                onValueChange={(v) => switchTab(v as Kind)}
                className="px-1.5 pt-1.5"
              >
                <TabsList className="h-8 w-full rounded-md bg-muted p-0.5">
                  {(Object.keys(KINDS) as Kind[]).map((kind) => (
                    <TabsTrigger
                      key={kind}
                      value={kind}
                      className="rounded-sm text-label-medium text-muted-foreground data-active:text-foreground data-active:shadow-raised"
                    >
                      {KINDS[kind].label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
              <PickerSearch
                ref={inputRef}
                placeholder={`Search ${KINDS[tab].label.toLowerCase()}s`}
                onKeyDown={(event: React.KeyboardEvent<HTMLInputElement>) => {
                  const input = event.currentTarget
                  const atStart =
                    input.selectionStart === 0 && input.selectionEnd === 0
                  const atEnd = input.selectionStart === input.value.length
                  if (event.key === "ArrowLeft" && atStart && tab === "class") {
                    event.preventDefault()
                    setTab("centre")
                  } else if (
                    event.key === "ArrowRight" &&
                    atEnd &&
                    tab === "centre"
                  ) {
                    event.preventDefault()
                    setTab("class")
                  }
                }}
              />
              <ComboboxEmpty>{KINDS[tab].empty}</ComboboxEmpty>
              <ComboboxList>
                {(option: Option) => (
                  <ComboboxItem key={option.value} value={option}>
                    {option.label}
                  </ComboboxItem>
                )}
              </ComboboxList>
            </ComboboxContent>
          </Combobox>
        )
      }}
    </FormField>
  )
}
