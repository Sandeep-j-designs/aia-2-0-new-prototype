"use client"

import * as React from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { FormProvider, useForm } from "react-hook-form"
import { toast } from "sonner"

import {
  gstRates,
  stockGroups,
  units,
  type Item,
} from "@/lib/purchase-voucher/masters"
import {
  emptyItemMaster,
  itemMasterSchema,
  type ItemMaster,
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
import { FieldGroup } from "@/components/ui/field"
import { FieldMarks } from "@/components/form/form-field"
import { RadioGroupField } from "@/components/form/radio-group-field"
import { SelectField } from "@/components/form/select-field"
import { TextField } from "@/components/form/text-field"
import { useMasters } from "../masters-provider"

const KINDS = [
  { value: "goods", label: "Goods" },
  { value: "service", label: "Service" },
]

type CreateItemDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated: (item: Item, kind: ItemMaster["kind"]) => void
  /** Prefills the name, e.g. with what was typed in the item search. */
  defaultName?: string
  /** Prefills more of the master, e.g. with what was read from a bill. */
  defaults?: Partial<ItemMaster>
}

export function CreateItemDialog({
  open,
  onOpenChange,
  onCreated,
  defaultName = "",
  defaults,
}: CreateItemDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Create Item</DialogTitle>
          <DialogDescription>
            Adds the stock item to your masters and syncs it to Tally.
          </DialogDescription>
        </DialogHeader>
        {/* Mounted only while open, so every visit starts empty. */}
        <CreateItemForm
          defaultName={defaultName}
          defaults={defaults}
          onCreated={(item, kind) => {
            onCreated(item, kind)
            onOpenChange(false)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

function CreateItemForm({
  defaultName,
  defaults,
  onCreated,
}: {
  defaultName: string
  defaults?: Partial<ItemMaster>
  onCreated: (item: Item, kind: ItemMaster["kind"]) => void
}) {
  const { addItem } = useMasters()
  const form = useForm<ItemMaster>({
    resolver: zodResolver(itemMasterSchema),
    defaultValues: { ...emptyItemMaster, name: defaultName, ...defaults },
  })
  const { control } = form

  // DEV: POST the master; the duplicate check belongs here too.
  function create(master: ItemMaster) {
    const code = master.kind === "goods" ? "HSN" : "SAC"
    const item: Item = {
      value: crypto.randomUUID(),
      label: master.name,
      description: master.hsn ? `${code} ${master.hsn}` : master.under,
      hsn: master.hsn,
      unit: master.unit,
      gstRate: master.gstRate,
    }
    addItem(item)
    toast.success(`${master.name} created`)
    onCreated(item, master.kind)
  }

  return (
    <>
      <FormProvider {...form}>
        <FieldMarks mode="required">
          <form
            id="create-item"
            noValidate
            onSubmit={(event) => {
              event.stopPropagation()
              form.handleSubmit(create)(event)
            }}
            className="-mx-4 overflow-y-auto px-4"
          >
            <FieldGroup className="grid gap-4 sm:grid-cols-2">
              <TextField
                control={control}
                name="name"
                label="Name"
                required
                placeholder="E.g., Refined groundnut oil"
                className="sm:col-span-2"
              />
              <SelectField
                control={control}
                name="under"
                label="Under"
                required
                options={stockGroups}
                placeholder="Select Stock Group"
              />
              <SelectField
                control={control}
                name="unit"
                label="Unit"
                required
                options={units}
                placeholder="Select Unit"
              />
              <RadioGroupField
                control={control}
                name="kind"
                label="Type"
                options={KINDS}
                className="sm:col-span-2"
              />
              <TextField
                control={control}
                name="hsn"
                label="HSN/SAC"
                placeholder="e.g. 1512"
                inputMode="numeric"
                maxLength={8}
              />
              <SelectField
                control={control}
                name="gstRate"
                label="GST Rate"
                options={gstRates}
              />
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
        <Button type="submit" form="create-item">
          Confirm creation
        </Button>
      </DialogFooter>
    </>
  )
}
