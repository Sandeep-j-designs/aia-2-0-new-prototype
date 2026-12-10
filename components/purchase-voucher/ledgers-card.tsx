"use client"

import * as React from "react"
import { PlusIcon, Trash2Icon } from "@/components/icons"
import {
  useFormContext,
  useWatch,
  type UseFieldArrayReturn,
} from "react-hook-form"

import { costCentres } from "@/lib/purchase-voucher/masters"
import type { LedgerMaster } from "@/lib/purchase-voucher/master-schema"
import {
  DESCRIPTION_MAX_LENGTH,
  emptyLedgerLine,
  type PurchaseVoucher,
} from "@/lib/purchase-voucher/schema"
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
import { CreateLedgerDialog } from "./dialogs/create-ledger-dialog"
import {
  HsnLine,
  LineMenu,
  SelectAllCheckbox,
  useLineSelection,
} from "./line-parts"
import { useMasters } from "./masters-provider"

type LedgersCardProps = {
  lines: UseFieldArrayReturn<PurchaseVoucher, "ledgers">
  title?: string
}

/** The whole bill in Accounting Mode; charges on top of the items otherwise. */
export function LedgersCard({ lines, title = "Ledgers" }: LedgersCardProps) {
  const { control, getValues, setValue, formState } =
    useFormContext<PurchaseVoucher>()
  const { ledgers } = useMasters()
  const values = useWatch({ control, name: "ledgers" })
  const selection = useLineSelection(lines.fields.map((line) => line.id))
  // The row whose "+" opened New Ledger; it receives the created ledger.
  // The line and what the ledger is prefilled with while Create Ledger is
  // open, else null.
  const [creating, setCreating] = React.useState<{
    index: number
    name: string
    defaults?: Partial<LedgerMaster>
  } | null>(null)

  /** A line whose ledger the bill names but the masters don't have. */
  function newLedgerField(index: number) {
    const line = values?.[index]
    if (!line?.newLedger) return undefined
    const { name } = line.newLedger
    return {
      name,
      note: "Not in your ledgers.",
      onCreate: () =>
        setCreating({
          index,
          name,
          defaults: { hsn: line.hsn, gstRate: line.gstRate },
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
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {(() => {
          const grid = (
            <div className="overflow-hidden rounded-lg border">
              <Table columnLines>
                <TableHeader className="bg-table-header">
                  <TableRow>
                    <TableHead data-edit-col className="w-10">
                      <SelectAllCheckbox
                        total={lines.fields.length}
                        selected={selection.selected.size}
                        onCheckedChange={selection.toggleAll}
                      />
                    </TableHead>
                    <TableHead className="w-[28%]">Description</TableHead>
                    <TableHead className="w-[26%]">Ledger Name</TableHead>
                    <TableHead>Cost Centre</TableHead>
                    <TableHead className="w-44 min-w-44 text-right">Amount</TableHead>
                    <TableHead data-edit-col className="w-10">
                      <span className="sr-only">Row options</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lines.fields.map((row, index) => {
                    const lineNo = index + 1
                    return (
                      <TableRow key={row.id} className="*:align-top">
                        <TableCell data-edit-col>
                          <div className="flex h-9 items-center">
                            <Checkbox
                              aria-label={`Select ledger line ${lineNo}`}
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
                            name={`ledgers.${index}.description`}
                            label={`Description, ledger line ${lineNo}`}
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
                              name={`ledgers.${index}.ledgerId`}
                              label={`Ledger, line ${lineNo}`}
                              hideLabel
                              required
                              options={ledgers}
                              placeholder="Select Ledger"
                              searchPlaceholder="Search ledgers"
                              emptyMessage="No ledger matches."
                              onSelect={(ledger) => {
                                if (!ledger) return
                                setValue(
                                  `ledgers.${index}.newLedger`,
                                  undefined
                                )
                                setValue(`ledgers.${index}.hsn`, ledger.hsn)
                                setValue(
                                  `ledgers.${index}.gstRate`,
                                  ledger.gstRate
                                )
                              }}
                              create={{
                                label: "Create ledger",
                                onCreate: (name) =>
                                  setCreating({ index, name }),
                              }}
                              newMaster={newLedgerField(index)}
                            />
                            <HsnLine line={`ledgers.${index}`} />
                          </div>
                        </TableCell>
                        <TableCell>
                          <ComboboxField
                            control={control}
                            name={`ledgers.${index}.costCentreId`}
                            label={`Cost centre, ledger line ${lineNo}`}
                            hideLabel
                            options={costCentres}
                            placeholder="Select Cost Centre"
                            searchPlaceholder="Search cost centres"
                            emptyMessage="No cost centre matches."
                          />
                        </TableCell>
                        <TableCell>
                          <AmountField
                            control={control}
                            name={`ledgers.${index}.amount`}
                            label={`Amount, ledger line ${lineNo}`}
                            hideLabel
                            prefix="₹"
                            placeholder="0"
                          />
                        </TableCell>
                        <TableCell data-edit-col>
                          <LineMenu
                            label={`Options for ledger line ${lineNo}`}
                            onDuplicate={() =>
                              lines.insert(
                                index + 1,
                                getValues(`ledgers.${index}`)
                              )
                            }
                            onClear={() => lines.update(index, emptyLedgerLine)}
                            onDelete={() => lines.remove(index)}
                          />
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
                  onClick={() => lines.append(emptyLedgerLine)}
                >
                  <PlusIcon data-icon="inline-start" />
                  Add Ledger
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

        {formState.errors.ledgers?.message && (
          <FieldError>{formState.errors.ledgers.message}</FieldError>
        )}
      </CardContent>

      <CreateLedgerDialog
        open={creating !== null}
        onOpenChange={(open) => !open && setCreating(null)}
        defaultName={creating?.name ?? ""}
        defaults={creating?.defaults}
        onCreated={(ledger) => {
          if (creating === null) return
          const line = `ledgers.${creating.index}` as const
          setValue(`${line}.newLedger`, undefined)
          setValue(`${line}.ledgerId`, ledger.value, { shouldValidate: true })
          setValue(`${line}.hsn`, ledger.hsn)
          setValue(`${line}.gstRate`, ledger.gstRate)
        }}
      />
    </Card>
  )
}
