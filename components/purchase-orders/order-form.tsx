"use client"

import * as React from "react"
import type { DefaultValues, UseFieldArrayReturn } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import {
  FormProvider,
  useFieldArray,
  useForm,
  useFormContext,
  useWatch,
} from "react-hook-form"
import { toast } from "sonner"

import { countErrors } from "@/lib/form-errors"
import { formatINR } from "@/lib/format"
import { states } from "@/lib/states"
import { branches, godowns, type Vendor } from "@/lib/purchase-voucher/masters"
import { needsGstin, type PurchaseVoucher } from "@/lib/purchase-voucher/schema"
import { gstTreatments } from "@/lib/purchase-voucher/masters"
import { orderTotals } from "@/lib/purchase-orders/orders"
import {
  emptyPurchaseOrder,
  paymentTerms,
  purchaseOrderSchema,
  withoutBlankLines,
  type PurchaseOrderForm,
} from "@/lib/purchase-orders/schema"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { FieldGroup } from "@/components/ui/field"
import { Separator } from "@/components/ui/separator"
import { ComboboxField } from "@/components/form/combobox-field"
import { DateField } from "@/components/form/date-field"
import { FieldMarks } from "@/components/form/form-field"
import { RecordForm } from "@/components/form/record-form"
import { SelectField } from "@/components/form/select-field"
import { TextareaField } from "@/components/form/textarea-field"
import { TextField } from "@/components/form/text-field"
import { BillingAddressField } from "@/components/purchase-voucher/billing-address-field"
import { CreateVendorDialog } from "@/components/purchase-voucher/dialogs/create-vendor-dialog"
import { ItemDetailsCard } from "@/components/purchase-voucher/item-details-card"
import { LedgersCard } from "@/components/purchase-voucher/ledgers-card"
import { useMasters } from "@/components/purchase-voucher/masters-provider"
import { WithDocument } from "@/components/purchase-voucher/with-document"
import {
  VoucherHeader,
  type VoucherHeaderProps,
} from "@/components/purchase-voucher/voucher-header"

/**
 * The purchase order form: the bill form's layout, header and line tables,
 * without what only a bill has (bill and invoice nos., purchase ledger, the
 * GST/TDS breakup). New orders and drafts raise it; open orders save edits.
 */
export function PurchaseOrderFormScreen({
  defaultValues,
  onSubmit,
  onSaveDraft,
  banner,
  checkLines,
  embedded = false,
  reading = false,
  formId,
  intro,
  resetKey,
  after,
  document,
  ...header
}: Partial<Omit<VoucherHeaderProps, "children" | "secondaryAction">> & {
  /** Inside a list's record panel: no page header. */
  embedded?: boolean
  /** Read the order through its own form, controls flattened to text. */
  reading?: boolean
  /** Lets the panel's Save submit it. */
  formId?: string
  /** The record panel's title, over the form. */
  intro?: React.ReactNode
  /** Changes when the panel cancels an edit: the values go back in place. */
  resetKey?: number
  /** Under the form, in the same scroll: progress, linked documents. */
  after?: React.ReactNode
  /** Voucher Desk: the document it was read from, beside the form. */
  document?: React.ReactNode
  /** Rules the schema can't know: lines already received or billed. */
  checkLines?: (
    order: PurchaseOrderForm
  ) => { index?: number; field?: "itemId" | "qty"; message: string }[]
  defaultValues?: DefaultValues<PurchaseOrderForm>
  /** DEV: POST the order, without blank lines. */
  onSubmit: (order: PurchaseOrderForm) => void
  /** Drafts only: saves whatever is there, checked or not. */
  onSaveDraft?: (order: PurchaseOrderForm) => void
  banner?: React.ReactNode
}) {
  const form = useForm<PurchaseOrderForm>({
    resolver: zodResolver(purchaseOrderSchema),
    defaultValues: { ...emptyPurchaseOrder, ...defaultValues },
  })
  // Cancel puts the stored values back without remounting, so the fields
  // fade back to reading instead of snapping.
  React.useEffect(() => {
    if (resetKey) form.reset({ ...emptyPurchaseOrder, ...defaultValues })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey])
  // The line tables are the bill's; they read the same `items` and
  // `ledgers` shapes from whichever form they're in.
  const itemLines = useFieldArray({ control: form.control, name: "items" })
  const ledgerLines = useFieldArray({ control: form.control, name: "ledgers" })

  function onKeyDown(event: React.KeyboardEvent<HTMLFormElement>) {
    if (
      event.key !== "Enter" ||
      !event.currentTarget.contains(event.target as Node)
    )
      return
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault()
      event.currentTarget.requestSubmit()
    } else if (event.target instanceof HTMLInputElement) {
      // Enter in a field must not raise the order.
      event.preventDefault()
    }
  }

  function saveDraft() {
    const values = form.getValues()
    if (!values.vendorId) {
      form.setError("vendorId", { message: "Pick the vendor to save a draft" })
      toast.error("Pick the vendor to save a draft")
      return
    }
    onSaveDraft?.(withoutBlankLines(values))
  }

  return (
    <FormProvider {...form}>
      <FieldMarks mode="optional">
        <RecordForm
          embedded={embedded}
          reading={reading}
          id={formId}
          noValidate
          onSubmit={form.handleSubmit(
            (order) => {
              const clean = withoutBlankLines(order)
              const issues = checkLines?.(clean) ?? []
              if (issues.length) {
                issues.forEach((issue) => {
                  if (issue.index === undefined || !issue.field) return
                  // Indexes are of the kept lines; map back to the form's.
                  const line = clean.items[issue.index]
                  const at = order.items.findIndex(
                    (l) => l.lineId === line.lineId
                  )
                  form.setError(`items.${at}.${issue.field}`, {
                    message: issue.message,
                  })
                })
                toast.error(issues[0].message)
                return
              }
              onSubmit(clean)
            },
            (errors) =>
              toast.error(`${countErrors(errors)} fields need attention`)
          )}
          onKeyDown={onKeyDown}
          className={
            embedded ? "flex h-full min-h-0 flex-col" : "flex h-svh flex-col"
          }
        >
          {!embedded && (
            <VoucherHeader
              backHref="/purchase-orders"
              backLabel="Back to Purchase Orders"
              {...(header as VoucherHeaderProps)}
              secondaryAction={
                onSaveDraft && (
                  <Button type="button" variant="secondary" onClick={saveDraft}>
                    Save as draft
                  </Button>
                )
              }
            />
          )}
          <WithDocument document={document}>
            <main className="@container relative h-full min-h-0 flex-1 overflow-y-auto bg-background">
              <div className="flex flex-col gap-6 px-8 pt-6 pb-20">
                {intro}
                {banner}
                <OrderDetailsCard />
                <ItemDetailsCard
                  lines={
                    itemLines as unknown as UseFieldArrayReturn<
                      PurchaseVoucher,
                      "items"
                    >
                  }
                  purchaseLedger={false}
                />
                <Separator />
                <LedgersCard
                  title="Other Charges"
                  lines={
                    ledgerLines as unknown as UseFieldArrayReturn<
                      PurchaseVoucher,
                      "ledgers"
                    >
                  }
                />
                <Separator />
                <div className="grid items-start gap-5 @[60rem]:grid-cols-[minmax(0,1fr)_28rem] @[60rem]:gap-8">
                  <div className="flex flex-col gap-5">
                    <TextareaField
                      control={form.control}
                      name="notes"
                      label="Notes to Vendor"
                      placeholder="Delivery instructions, contact at the godown"
                    />
                    <TextareaField
                      control={form.control}
                      name="terms"
                      label="Terms and Conditions"
                      placeholder="Enter Terms and Conditions"
                    />
                  </div>
                  <OrderValueCard />
                </div>
                {after}
              </div>
            </main>
          </WithDocument>
        </RecordForm>
      </FieldMarks>
    </FormProvider>
  )
}

function OrderDetailsCard() {
  const { control, setValue } = useFormContext<PurchaseOrderForm>()
  const { vendors } = useMasters()
  const gstTreatment = useWatch({ control, name: "gstTreatment" })
  const [creatingVendor, setCreatingVendor] = React.useState<string | null>(
    null
  )

  function fillFromVendor(vendor: Vendor | null) {
    setValue("billingAddressId", vendor?.addresses[0]?.id ?? "")
    if (!vendor) return
    setValue("gstTreatment", vendor.gstTreatment)
    setValue("gstin", vendor.gstin)
    setValue("sourceState", vendor.stateCode)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Order Details</CardTitle>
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
          <TextField
            control={control}
            name="poNo"
            label="PO No"
            required
            placeholder="Enter PO No"
          />
          <DateField control={control} name="poDate" label="PO Date" required />
          <DateField
            control={control}
            name="expectedDate"
            label="Delivery By"
            required
          />
          <ComboboxField
            control={control}
            name="deliverToId"
            label="Deliver To"
            required
            options={godowns}
            placeholder="Select Godown"
            searchPlaceholder="Search godowns"
            emptyMessage="No godown matches."
          />
          <SelectField
            control={control}
            name="paymentTermsId"
            label="Payment Terms"
            required
            options={paymentTerms}
            placeholder="Select Payment Terms"
          />
          <TextField
            control={control}
            name="quoteRef"
            label="Vendor Quote Ref"
            placeholder="Enter Quotation No."
          />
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
            required
            options={vendors}
            placeholder="Select Vendor"
            searchPlaceholder="Search vendors"
            emptyMessage="No vendor matches."
            onSelect={fillFromVendor}
            create={{ label: "Create vendor", onCreate: setCreatingVendor }}
          />
          <BillingAddressField
            label="Vendor Address"
            className="@2xl:col-span-3"
          />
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
        defaultName={creatingVendor ?? ""}
        onCreated={(vendor) => {
          setValue("vendorId", vendor.value, { shouldValidate: true })
          fillFromVendor(vendor)
        }}
      />
    </Card>
  )
}

/** Items + charges = order value. GST comes on the bill, not the order. */
function OrderValueCard() {
  const { control } = useFormContext<PurchaseOrderForm>()
  const [items, ledgers] = useWatch({ control, name: ["items", "ledgers"] })
  const totals = orderTotals({ items, ledgers })
  return (
    <Card variant="panel" className="gap-0 data-[variant=panel]:pb-0">
      <CardContent className="flex flex-col gap-3 pb-4">
        <Row label="Items" value={totals.items} />
        <Row label="Other charges" value={totals.charges} />
        <p className="text-body-small text-label">
          GST is added on the vendor&apos;s bill, not the order.
        </p>
      </CardContent>
      <div className="flex items-center gap-2 border-t bg-secondary px-5 py-4">
        <span className="flex-1 text-heading-small text-foreground">
          Order Value
        </span>
        <span className="text-metric-medium text-primary tabular-nums">
          {formatINR(totals.total)}
        </span>
      </div>
    </Card>
  )
}

function Row({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-heading-xsmall text-foreground">{label}</span>
      <span className="text-body-medium-strong tabular-nums">
        {formatINR(value)}
      </span>
    </div>
  )
}
