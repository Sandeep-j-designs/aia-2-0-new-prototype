"use client"

import * as React from "react"
import { PlusIcon, Trash2Icon } from "@/components/icons"
import {
  Controller,
  useFormContext,
  useWatch,
  type UseFieldArrayReturn,
} from "react-hook-form"

import { findOption } from "@/lib/options"
import { cn } from "@/lib/utils"
import {
  costCentres,
  godowns,
  purchaseLedgers,
} from "@/lib/purchase-voucher/masters"
import {
  DESCRIPTION_MAX_LENGTH,
  emptyItemLine,
  type PurchaseVoucher,
} from "@/lib/purchase-voucher/schema"
import type { ItemMaster } from "@/lib/purchase-voucher/master-schema"
import { itemAmount } from "@/lib/purchase-voucher/totals"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { FieldError } from "@/components/ui/field"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { AmountField } from "@/components/form/amount-field"
import { ComboboxField } from "@/components/form/combobox-field"
import { WrappedTextField } from "@/components/form/wrapped-text-field"
import { CreateItemDialog } from "./dialogs/create-item-dialog"
import { useMasters } from "./masters-provider"
import {
  HsnLine,
  LineMenu,
  SelectAllCheckbox,
  useLineSelection,
} from "./line-parts"

// The checkbox stays pinned to the left edge, and Amount and the row menu
// to the right, while the other columns scroll, so the row's handle and the
// figure being entered are always in view.
// Collapsed borders don't travel with sticky cells, so the column rule is an
// inset shadow, plus a soft edge over the columns scrolling beneath. The
// right pins drop the table's own border too: its slot stays put while the
// row scrolls, and the text passing under showed through it as a slit.
const PIN_CHECK =
  "sticky left-0 z-(--aia-layer-sticky) shadow-[inset_-1px_0_0_var(--color-table-column-line),6px_0_8px_-6px_var(--aia-elevation-shadow-key-strong)]"
const PIN_AMOUNT =
  "sticky right-12 border-l-0! z-(--aia-layer-sticky) shadow-[inset_1px_0_0_var(--color-table-column-line),-6px_0_8px_-6px_var(--aia-elevation-shadow-key-strong)]"
const PIN_MENU =
  "sticky right-0 border-l-0! z-(--aia-layer-sticky) shadow-[inset_1px_0_0_var(--color-table-column-line)]"
// Opaque, because content scrolls underneath.
const PIN_BODY = "bg-background"

type ItemDetailsCardProps = {
  lines: UseFieldArrayReturn<PurchaseVoucher, "items">
  /** A purchase order has no ledger to post to, so no Purchase Ledger. */
  purchaseLedger?: boolean
  /** Bills only: the Order column, which order line each line bills. */
  orderCell?: (index: number) => React.ReactNode
  /** Bills only: under Quantity, how much of the order line it takes. */
  qtyAllowance?: (index: number) => React.ReactNode
}

export function ItemDetailsCard({
  lines,
  purchaseLedger = true,
  orderCell,
  qtyAllowance,
}: ItemDetailsCardProps) {
  const { control, getValues, setValue, formState } =
    useFormContext<PurchaseVoucher>()
  const values = useWatch({ control, name: "items" })
  const selection = useLineSelection(lines.fields.map((line) => line.id))
  const { items } = useMasters()
  // The line and what the item is prefilled with while Create Item is
  // open, else null.
  const [creating, setCreating] = React.useState<{
    index: number
    name: string
    defaults?: Partial<ItemMaster>
  } | null>(null)

  function recomputeAmount(index: number) {
    const [qty, rate, discount] = getValues([
      `items.${index}.qty`,
      `items.${index}.rate`,
      `items.${index}.discount`,
    ])
    setValue(`items.${index}.amount`, itemAmount({ qty, rate, discount }))
  }

  /** A line whose item the bill names but the masters don't have. */
  function newItemField(index: number) {
    const line = values?.[index]
    if (!line?.newItem) return undefined
    const { name, unit } = line.newItem
    return {
      name,
      note: "Not in your items.",
      onCreate: () =>
        setCreating({
          index,
          name,
          defaults: {
            kind: line.kind,
            hsn: line.hsn,
            gstRate: line.gstRate,
            unit: unit ?? "",
          },
        }),
    }
  }

  function deleteSelected() {
    lines.remove(
      lines.fields.flatMap((line, index) =>
        selection.selected.has(line.id) ? [index] : []
      )
    )
    selection.clear()
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Item Details</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {purchaseLedger && (
          <ComboboxField
            control={control}
            name="purchaseLedgerId"
            label="Purchase Ledger"
            required
            orientation="horizontal"
            options={purchaseLedgers}
            placeholder="Select Ledger"
            searchPlaceholder="Search purchase ledgers"
            emptyMessage="No ledger matches."
            variant="ghost"
            className="max-w-md *:data-[slot=field-label]:flex-none"
          />
        )}

        {(() => {
          const grid = (
            <div className="overflow-hidden rounded-lg border">
              <Table
                columnLines
                className={cn(
                  "table-fixed",
                  orderCell ? "min-w-426" : "min-w-382"
                )}
              >
                <TableHeader className="bg-table-header">
                  <TableRow>
                    <TableHead
                      data-edit-col="pin-left"
                      className={cn("w-10 bg-table-header", PIN_CHECK)}
                    >
                      <SelectAllCheckbox
                        total={lines.fields.length}
                        selected={selection.selected.size}
                        onCheckedChange={selection.toggleAll}
                      />
                    </TableHead>
                    <TableHead>Item Description</TableHead>
                    <TableHead className="w-64">Item</TableHead>
                    {orderCell && (
                      <TableHead className="w-44">Order</TableHead>
                    )}
                    <TableHead className="w-52">Cost Centre</TableHead>
                    <TableHead className="w-48">Godown/Location</TableHead>
                    <TableHead className="w-32">Quantity</TableHead>
                    <TableHead className="w-40">Unit Rate</TableHead>
                    <TableHead className="w-28">Discount</TableHead>
                    <TableHead
                      className={cn("w-40 bg-table-header", PIN_AMOUNT)}
                    >
                      <span className="flex items-center justify-end gap-2 pr-3">
                        Amount
                      </span>
                    </TableHead>
                    <TableHead
                      data-edit-col="pin-right"
                      className={cn("w-12 bg-table-header", PIN_MENU)}
                    >
                      <span className="sr-only">Row options</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lines.fields.map((row, index) => {
                    const lineNo = index + 1
                    const unit = findOption(
                      items,
                      values[index]?.itemId ?? ""
                    )?.unit

                    return (
                      <TableRow key={row.id} className="*:align-top">
                        <TableCell data-edit-col="pin-left" className={cn(PIN_BODY, PIN_CHECK)}>
                          <div className="flex h-control-large items-center">
                            <Checkbox
                              aria-label={`Select line ${lineNo}`}
                              checked={selection.selected.has(row.id)}
                              onCheckedChange={(checked) =>
                                selection.toggle(row.id, checked === true)
                              }
                            />
                          </div>
                        </TableCell>
                        <TableCell>
                          <WrappedTextField
                            control={control}
                            name={`items.${index}.description`}
                            label={`Item description, line ${lineNo}`}
                            hideLabel
                            placeholder="Enter Description"
                            maxLength={DESCRIPTION_MAX_LENGTH}
                            counter="focus"
                          />
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col gap-1.5">
                            <ComboboxField
                              control={control}
                              name={`items.${index}.itemId`}
                              label={`Item, line ${lineNo}`}
                              hideLabel
                              required
                              options={items}
                              placeholder="Select Item"
                              searchPlaceholder="Search items"
                              emptyMessage="No item matches."
                              create={{
                                label: "Create item",
                                onCreate: (name) =>
                                  setCreating({ index, name }),
                              }}
                              newMaster={newItemField(index)}
                              onSelect={(item) => {
                                if (!item) return
                                setValue(`items.${index}.newItem`, undefined)
                                setValue(`items.${index}.hsn`, item.hsn)
                                setValue(`items.${index}.gstRate`, item.gstRate)
                              }}
                            />
                            <div className="flex items-center gap-2">
                              <Controller
                                control={control}
                                name={`items.${index}.kind`}
                                render={({ field }) => (
                                  <Badge asChild variant="secondary">
                                    <button
                                      type="button"
                                      aria-label={`${field.value === "goods" ? "Goods" : "Service"}, switch kind`}
                                      onClick={() =>
                                        field.onChange(
                                          field.value === "goods"
                                            ? "service"
                                            : "goods"
                                        )
                                      }
                                    >
                                      {field.value === "goods"
                                        ? "Goods"
                                        : "Service"}
                                    </button>
                                  </Badge>
                                )}
                              />
                              <HsnLine line={`items.${index}`} />
                            </div>
                          </div>
                        </TableCell>
                        {orderCell && <TableCell>{orderCell(index)}</TableCell>}
                        <TableCell>
                          <ComboboxField
                            control={control}
                            name={`items.${index}.costCentreId`}
                            label={`Cost centre, line ${lineNo}`}
                            hideLabel
                            options={costCentres}
                            placeholder="Select Cost Centre"
                            searchPlaceholder="Search cost centres"
                            emptyMessage="No cost centre matches."
                          />
                        </TableCell>
                        <TableCell>
                          <ComboboxField
                            control={control}
                            name={`items.${index}.godownId`}
                            label={`Godown, line ${lineNo}`}
                            hideLabel
                            options={godowns}
                            placeholder="Select Godown"
                            searchPlaceholder="Search godowns"
                            emptyMessage="No godown matches."
                          />
                        </TableCell>
                        <TableCell
                          className={cn(
                            "has-[[data-over=amber]]:[&_[data-slot=input-group]]:border-(--aia-border-warning)",
                            "has-[[data-over=red]]:[&_[data-slot=input-group]]:border-(--aia-border-danger)"
                          )}
                        >
                          <AmountField
                            control={control}
                            name={`items.${index}.qty`}
                            label={`Quantity, line ${lineNo}`}
                            hideLabel
                            placeholder="0"
                            suffix={unit ?? "—"}
                            onValueChange={() => recomputeAmount(index)}
                          />
                          {qtyAllowance?.(index)}
                        </TableCell>
                        <TableCell>
                          <AmountField
                            control={control}
                            name={`items.${index}.rate`}
                            label={`Unit rate, line ${lineNo}`}
                            hideLabel
                            prefix="₹"
                            onValueChange={() => recomputeAmount(index)}
                          />
                        </TableCell>
                        <TableCell>
                          <AmountField
                            control={control}
                            name={`items.${index}.discount`}
                            label={`Discount, line ${lineNo}`}
                            hideLabel
                            placeholder="0"
                            suffix="%"
                            onValueChange={() => recomputeAmount(index)}
                          />
                        </TableCell>
                        <TableCell className={cn(PIN_BODY, PIN_AMOUNT)}>
                          <AmountField
                            control={control}
                            name={`items.${index}.amount`}
                            label={`Amount, line ${lineNo}`}
                            hideLabel
                            prefix="₹"
                          />
                        </TableCell>
                        <TableCell data-edit-col="pin-right" className={cn(PIN_BODY, PIN_MENU)}>
                          <div className="flex h-control-large items-center">
                            <LineMenu
                              label={`Options for line ${lineNo}`}
                              onDuplicate={() =>
                                lines.insert(
                                  index + 1,
                                  getValues(`items.${index}`)
                                )
                              }
                              onClear={() => lines.update(index, emptyItemLine)}
                              onDelete={() => lines.remove(index)}
                            />
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
              <div
                data-line-footer=""
                className="flex items-center gap-2 border-t px-2 py-2"
              >
                <Button
                  type="button"
                  variant="ghost"
                  className="px-2 text-primary hover:bg-secondary hover:text-primary"
                  onClick={() => lines.append(emptyItemLine)}
                >
                  <PlusIcon data-icon="inline-start" />
                  Add Line Item
                </Button>
                {selection.selected.size > 0 && (
                  <Button
                    type="button"
                    variant="destructive-ghost"
                    onClick={deleteSelected}
                  >
                    <Trash2Icon data-icon="inline-start" />
                    Delete {selection.selected.size} selected
                  </Button>
                )}
              </div>
            </div>
          )
          return grid
        })()}

        {formState.errors.items?.message && (
          <FieldError>{formState.errors.items.message}</FieldError>
        )}
      </CardContent>

      <CreateItemDialog
        open={creating !== null}
        onOpenChange={(open) => !open && setCreating(null)}
        defaultName={creating?.name ?? ""}
        defaults={creating?.defaults}
        onCreated={(item, kind) => {
          if (creating === null) return
          const line = `items.${creating.index}` as const
          setValue(`${line}.newItem`, undefined)
          setValue(`${line}.itemId`, item.value, { shouldValidate: true })
          setValue(`${line}.kind`, kind)
          setValue(`${line}.hsn`, item.hsn)
          setValue(`${line}.gstRate`, item.gstRate)
        }}
      />
    </Card>
  )
}
