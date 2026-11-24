"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { zodResolver } from "@hookform/resolvers/zod"
import {
  FormProvider,
  useForm,
  useFormContext,
  useWatch,
} from "react-hook-form"
import { toast } from "sonner"

import { cn } from "@/lib/utils"
import { countErrors } from "@/lib/form-errors"
import { findOption } from "@/lib/options"
import {
  godowns,
  items as itemMasters,
  vendors,
} from "@/lib/purchase-voucher/masters"
import type { PurchaseOrder } from "@/lib/purchase-orders/orders"
import { nextGrnNumber } from "@/lib/purchase-orders/receipt-notes"
import {
  canReceive,
  emptyLines,
  emptyReceipt,
  orderRows,
  overReceipt,
  receiptSchema,
  receivedLineCount,
  vendorRows,
  type ReceiptForm,
  type ReceiptRow,
} from "@/lib/purchase-orders/receipt"
import { ChevronLeftIcon, TriangleAlertIcon } from "@/components/icons"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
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
import { DateField } from "@/components/form/date-field"
import { FieldMarks } from "@/components/form/form-field"
import { TextareaField } from "@/components/form/textarea-field"
import { TextField } from "@/components/form/text-field"
import { useCan } from "@/components/rbac/role-provider"
import { NotAllowed } from "./order-screens"
import { useOrders } from "./orders-provider"

const qty = (value: number, unit?: string) =>
  `${value.toLocaleString("en-IN")}${unit ? ` ${unit}` : ""}`

const savedText = (receipt: ReceiptForm) =>
  receivedLineCount(receipt) > 0
    ? "Received is updated on the order. Sync the receipt note to Tally from its page."
    : "Only rejected goods were recorded. Sync the receipt note to Tally from its page."

/**
 * Record receipt from an order: the godown's count against its lines (Zoho's
 * Receive, Tally's Receipt Note from the List of Orders). Lines start at
 * what's still to arrive. More than ordered warns but is allowed.
 */
export function ReceiptScreen({ id }: { id: string }) {
  const router = useRouter()
  const store = useOrders()
  const mayReceive = useCan("grn.edit")
  // Held once the receipt is saved, so the screen doesn't flip to "nothing
  // left to receive" before the PO page arrives.
  const [saved, setSaved] = React.useState<PurchaseOrder | null>(null)
  const po = saved ?? store.get(id)

  if (!mayReceive)
    return (
      <NotAllowed
        what="record goods receipts"
        back={po ? `/purchase-orders?id=${po.id}` : "/purchase-orders"}
      />
    )
  if (!po || (!saved && !canReceive(po, store.links)))
    return (
      <div className="flex h-svh flex-col items-center justify-center gap-4 text-center">
        <p className="max-w-sm text-body-medium text-label">
          {po
            ? po.state === "on-hold"
              ? "This order is on hold. Take it off hold to receive against it."
              : "There's nothing left to receive on this order."
            : "This order isn't here any more."}
        </p>
        <Button asChild variant="outline">
          <Link href={po ? `/purchase-orders?id=${po.id}` : "/purchase-orders"}>
            {po ? `Back to ${po.poNo}` : "Back to Purchase Orders"}
          </Link>
        </Button>
      </div>
    )

  const vendor = findOption(vendors, po.vendorId)
  return (
    <ReceiptEntry
      back={{ href: `/purchase-orders?id=${po.id}`, label: `Back to ${po.poNo}` }}
      detail={`${po.poNo} · ${vendor?.label ?? ""}`}
      vendorId={po.vendorId}
      rows={orderRows(po, store.links)}
      receiptNo={nextGrnNumber(store.receipts)}
      godownId={po.order.deliverToId ?? ""}
      prefill
      onSubmit={(receipt, rows) => {
        setSaved(po)
        store.receive(po.vendorId, rows, receipt)
        toast.success(`${receipt.receiptNo} recorded`, {
          description: savedText(receipt),
        })
        router.push(`/purchase-orders?id=${po.id}`)
      }}
    />
  )
}

/**
 * Record receipt by hand: pick the vendor, then count against any of their
 * open order lines, across orders (P2P PRD: one GRN can cover several POs).
 */
export function NewReceiptScreen() {
  const router = useRouter()
  const store = useOrders()
  const mayReceive = useCan("grn.edit")
  const [vendorId, setVendorId] = React.useState("")
  // Held once saved, so the lines don't empty out before the page changes.
  const [savedRows, setSavedRows] = React.useState<ReceiptRow[] | null>(null)
  // Worked out once, so the number doesn't move while someone types.
  const [receiptNo] = React.useState(() => nextGrnNumber(store.receipts))
  const receivable = vendors
    .map((vendor) => ({
      ...vendor,
      orders: new Set(
        vendorRows(store.orders, store.links, vendor.value).map((r) => r.po.id)
      ).size,
    }))
    .filter((vendor) => vendor.orders > 0)
  const rows =
    savedRows ??
    (vendorId ? vendorRows(store.orders, store.links, vendorId) : [])

  if (!mayReceive)
    return <NotAllowed what="record goods receipts" back="/receipt-notes" />

  return (
    <ReceiptEntry
      // A new vendor starts the receipt over.
      key={vendorId}
      back={{ href: "/receipt-notes", label: "Back to Receipt Notes" }}
      detail="By hand, against any open order"
      vendorId={vendorId}
      rows={rows}
      receiptNo={receiptNo}
      godownId={rows[0]?.po.order.deliverToId ?? ""}
      prefill={false}
      vendorPicker={
        <VendorPicker
          value={vendorId}
          options={receivable.map((vendor) => ({
            value: vendor.value,
            label: vendor.label,
            description: `${vendor.orders} open ${vendor.orders === 1 ? "order" : "orders"}`,
          }))}
          onChange={setVendorId}
        />
      }
      onSubmit={(receipt, counted) => {
        setSavedRows(counted)
        const grn = store.receive(vendorId, counted, receipt)
        toast.success(`${receipt.receiptNo} recorded`, {
          description: savedText(receipt),
        })
        router.push(`/receipt-notes?id=${grn.id}`)
      }}
    />
  )
}

/** Outside the form: changing vendor starts the receipt over. */
function VendorPicker({
  value,
  options,
  onChange,
}: {
  value: string
  options: { value: string; label: string; description: string }[]
  onChange: (value: string) => void
}) {
  return (
    <Field>
      <FieldLabel htmlFor="receipt-vendor">Vendor</FieldLabel>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id="receipt-vendor" className="w-full">
          <SelectValue placeholder="Select the vendor" />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
                <span className="text-label">· {option.description}</span>
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </Field>
  )
}

function ReceiptEntry({
  back,
  detail,
  vendorId,
  rows,
  receiptNo,
  godownId,
  prefill,
  vendorPicker,
  onSubmit,
}: {
  back: { href: string; label: string }
  detail: string
  vendorId: string
  rows: ReceiptRow[]
  receiptNo: string
  godownId: string
  prefill: boolean
  /** Recording by hand: the vendor comes first. */
  vendorPicker?: React.ReactNode
  /** DEV: POST the receipt note with its lines' PO line links. */
  onSubmit: (receipt: ReceiptForm, rows: ReceiptRow[]) => void
}) {
  // Worked out once: the lines mustn't reset while someone types.
  const [defaults] = React.useState(() =>
    emptyReceipt(rows, receiptNo, { prefill, godownId })
  )
  const form = useForm<ReceiptForm>({
    resolver: zodResolver(receiptSchema),
    defaultValues: defaults,
  })
  // Rows can change under the form (a receipt saved elsewhere): keep the
  // lines in step with them.
  React.useEffect(() => {
    if (form.getValues("lines").length !== rows.length)
      form.setValue("lines", emptyLines(rows, prefill))
  }, [rows, prefill, form])
  const severalOrders = !prefill

  function onKeyDown(event: React.KeyboardEvent<HTMLFormElement>) {
    if (event.key !== "Enter") return
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault()
      event.currentTarget.requestSubmit()
    } else if (event.target instanceof HTMLInputElement) {
      // Enter in a field must not save the receipt.
      event.preventDefault()
    }
  }

  return (
    <FormProvider {...form}>
      <FieldMarks mode="optional">
        <form
          noValidate
          onSubmit={form.handleSubmit(
            (receipt) => onSubmit(receipt, rows),
            (errors) =>
              toast.error(
                errors.lines?.root || errors.lines?.message
                  ? "Enter what came in on at least one line"
                  : countErrors(errors) === 1
                    ? "1 field needs attention"
                    : `${countErrors(errors)} fields need attention`
              )
          )}
          onKeyDown={onKeyDown}
          className="flex h-svh flex-col"
        >
          <header className="flex h-top-bar shrink-0 items-center gap-2 border-b bg-background pr-6 pl-4">
            <Button variant="ghost" size="icon" asChild>
              <Link href={back.href} aria-label={back.label}>
                <ChevronLeftIcon />
              </Link>
            </Button>
            <h1 className="flex min-w-0 items-baseline gap-2 text-heading-xsmall">
              <span className="shrink-0">Record Receipt</span>
              <span className="truncate text-body-medium text-label">
                {detail}
              </span>
            </h1>
            <div className="ml-auto flex items-center gap-2">
              <Button variant="outline" asChild>
                <Link href={back.href}>Cancel</Link>
              </Button>
              <Button type="submit" disabled={!vendorId}>
                Save receipt
              </Button>
            </div>
          </header>

          <main className="@container min-h-0 flex-1 overflow-y-auto bg-background">
            <div className="flex flex-col gap-6 px-8 pt-6 pb-20">
              <Card>
                <CardHeader>
                  <CardTitle>Receipt Details</CardTitle>
                </CardHeader>
                <CardContent>
                  <FieldGroup className="grid gap-x-5 gap-y-4 @2xl:grid-cols-4">
                    {vendorPicker}
                    <TextField
                      control={form.control}
                      name="receiptNo"
                      label="Receipt No"
                      required
                      placeholder="Enter Receipt No"
                    />
                    <DateField
                      control={form.control}
                      name="receiptDate"
                      label="Receipt Date"
                      required
                    />
                    <ComboboxField
                      control={form.control}
                      name="godownId"
                      label="Received At"
                      required
                      options={godowns}
                      placeholder="Select Godown"
                      searchPlaceholder="Search godowns"
                      emptyMessage="No godown matches."
                    />
                    <TextField
                      control={form.control}
                      name="challanNo"
                      label="Delivery Challan No"
                      placeholder="From the vendor's challan"
                    />
                    <DateField
                      control={form.control}
                      name="challanDate"
                      label="Challan Date"
                    />
                    <TextField
                      control={form.control}
                      name="vehicleNo"
                      label="Vehicle No"
                      placeholder="e.g. KA 17 C 4521"
                    />
                  </FieldGroup>
                </CardContent>
              </Card>

              <section className="flex flex-col gap-3">
                <div className="flex flex-col gap-1">
                  <h2 className="text-heading-xsmall text-heading">
                    What Came In
                  </h2>
                  <p className="text-body-small text-label">
                    {severalOrders
                      ? "The vendor's open order lines, oldest order first. Count what arrived against each; leave the rest empty."
                      : "Count what arrived. Accepted goods go into stock and move the order's Received; rejected goods go back to the vendor."}
                  </p>
                </div>
                {vendorId ? (
                  <ReceiptLines rows={rows} showOrder={severalOrders} />
                ) : (
                  <p className="rounded-lg border border-dashed px-4 py-6 text-center text-body-medium text-label">
                    Pick the vendor to see their open order lines.
                  </p>
                )}
              </section>

              <OverReceiptAlert rows={rows} />

              <TextareaField
                control={form.control}
                name="notes"
                label="Notes"
                placeholder="Condition on arrival, who checked it"
              />
            </div>
          </main>
        </form>
      </FieldMarks>
    </FormProvider>
  )
}

function ReceiptLines({
  rows,
  showOrder,
}: {
  rows: ReceiptRow[]
  showOrder: boolean
}) {
  const { control, formState } = useFormContext<ReceiptForm>()
  const values = useWatch({ control, name: "lines" })
  const num = "text-right tabular-nums"
  const linesError = formState.errors.lines?.root ?? formState.errors.lines

  return (
    <div className="flex flex-col gap-2">
      <div className="overflow-x-auto rounded-lg border">
        <Table columnLines className="table-fixed">
          <TableHeader className="bg-table-header">
            <TableRow>
              <TableHead className="w-10 text-right">#</TableHead>
              <TableHead className="w-56">Item</TableHead>
              {showOrder && <TableHead className="w-32">PO no.</TableHead>}
              <TableHead className={cn("w-28", num)}>Ordered</TableHead>
              <TableHead className={cn("w-28", num)}>To Arrive</TableHead>
              <TableHead className="w-40">Accepted</TableHead>
              <TableHead className="w-36">Rejected</TableHead>
              <TableHead className={cn("w-28", num)}>Received</TableHead>
              <TableHead>Reason for Rejection</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row, index) => {
              const master = findOption(itemMasters, row.itemId)
              const value = values?.[index]
              const over = overReceipt(row, value?.accepted ?? "")
              const received =
                (Number(value?.accepted) || 0) + (Number(value?.rejected) || 0)
              const rejecting = Number(value?.rejected) > 0
              const lineNo = index + 1
              return (
                <TableRow
                  key={`${row.po.id}-${row.poLineId}`}
                  className="align-top"
                >
                  <TableCell className={cn(num, "pt-4 text-label")}>
                    {lineNo}
                  </TableCell>
                  <TableCell className="pt-3">
                    <span className="block truncate">
                      {master?.label ?? "—"}
                    </span>
                    <span className="block truncate text-body-small text-label">
                      {row.received > 0
                        ? `${qty(row.received, master?.unit)} received so far`
                        : `HSN ${master?.hsn ?? "—"}`}
                    </span>
                  </TableCell>
                  {showOrder && (
                    <TableCell className="pt-4 text-label">
                      {row.po.poNo}
                    </TableCell>
                  )}
                  <TableCell className={cn(num, "pt-4")}>
                    {qty(row.ordered, master?.unit)}
                  </TableCell>
                  <TableCell
                    className={cn(
                      num,
                      "pt-4",
                      row.toArrive === 0
                        ? "text-label"
                        : "text-body-medium-strong"
                    )}
                  >
                    {qty(row.toArrive, master?.unit)}
                  </TableCell>
                  <TableCell>
                    <AmountField
                      control={control}
                      name={`lines.${index}.accepted`}
                      label={`Accepted, line ${lineNo}`}
                      hideLabel
                      placeholder="0"
                      suffix={master?.unit ?? "—"}
                    />
                    {over && (
                      <p
                        className={cn(
                          "mt-1 text-body-small",
                          over.severity === "red"
                            ? "text-(--aia-text-danger)"
                            : "text-(--aia-text-warning)"
                        )}
                      >
                        {qty(over.over, master?.unit)} more than ordered
                      </p>
                    )}
                  </TableCell>
                  <TableCell>
                    <AmountField
                      control={control}
                      name={`lines.${index}.rejected`}
                      label={`Rejected, line ${lineNo}`}
                      hideLabel
                      placeholder="0"
                      suffix={master?.unit ?? "—"}
                    />
                  </TableCell>
                  <TableCell
                    className={cn(num, "pt-4", received === 0 && "text-label")}
                  >
                    {qty(received, master?.unit)}
                  </TableCell>
                  <TableCell>
                    {rejecting ? (
                      <TextField
                        control={control}
                        name={`lines.${index}.reason`}
                        label={`Reason for rejection, line ${lineNo}`}
                        hideLabel
                        placeholder="e.g. Seal broken, moisture above 0.5%"
                      />
                    ) : (
                      <span className="block pt-2 text-label">—</span>
                    )}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
      {linesError?.message && <FieldError>{linesError.message}</FieldError>}
    </div>
  )
}

/**
 * Warn, don't block: tankers often weigh in a little over. Amber within the
 * quantity tolerance, red beyond it (PRD variance flags).
 */
function OverReceiptAlert({ rows }: { rows: ReceiptRow[] }) {
  const { control } = useFormContext<ReceiptForm>()
  const values = useWatch({ control, name: "lines" })
  const over = rows.flatMap((row, index) => {
    const result = overReceipt(row, values?.[index]?.accepted ?? "")
    if (!result) return []
    const master = findOption(itemMasters, row.itemId)
    return [
      {
        text: `${qty(result.over, master?.unit)} of ${master?.label.toLowerCase()} on ${row.po.poNo}`,
        red: result.severity === "red",
      },
    ]
  })
  if (over.length === 0) return null
  const red = over.some((o) => o.red)
  return (
    <Alert variant={red ? "destructive" : "warning"}>
      <TriangleAlertIcon />
      <AlertTitle>
        {red ? "Well over what was ordered" : "More than was ordered"}
      </AlertTitle>
      <AlertDescription>
        This receipt takes {over.map((o) => o.text).join(" and ")} past the
        order. You can save it; the vendor&apos;s bill will be checked against
        what you accept here, so agree the extra with them first.
      </AlertDescription>
    </Alert>
  )
}
