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
import { branches, godowns } from "@/lib/purchase-voucher/masters"
import type { Customer } from "@/lib/sales-orders/masters"
import { needsGstin, type PurchaseVoucher } from "@/lib/purchase-voucher/schema"
import { gstTreatments } from "@/lib/purchase-voucher/masters"
import { orderTotals } from "@/lib/sales-orders/orders"
import {
  emptySalesOrder,
  paymentTerms,
  salesOrderSchema,
  withoutBlankLines,
  type SalesOrderForm,
} from "@/lib/sales-orders/schema"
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
 * The sales order form: the purchase order form's layout, mirrored. The
 * party is a customer, goods leave from a godown, and supply runs from our
 * branch to the customer's state. Render it inside a MastersProvider holding
 * the sales masters (order-screens). New orders and drafts confirm it; open
 * orders save edits.
 */
export function SalesOrderFormScreen({
  defaultValues,
  onSubmit,
  onSaveDraft,
  banner,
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
  defaultValues?: DefaultValues<SalesOrderForm>
  /** DEV: POST the order, without blank lines. */
  onSubmit: (order: SalesOrderForm) => void
  /** Drafts only: saves whatever is there, checked or not. */
  onSaveDraft?: (order: SalesOrderForm) => void
  banner?: React.ReactNode
}) {
  const form = useForm<SalesOrderForm>({
    resolver: zodResolver(salesOrderSchema),
    defaultValues: { ...emptySalesOrder, ...defaultValues },
  })
  // Cancel puts the stored values back without remounting, so the fields
  // fade back to reading instead of snapping.
  React.useEffect(() => {
    if (resetKey) form.reset({ ...emptySalesOrder, ...defaultValues })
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
      // Enter in a field must not confirm the order.
      event.preventDefault()
    }
  }

  function saveDraft() {
    const values = form.getValues()
    if (!values.customerId) {
      form.setError("customerId", {
        message: "Pick the customer to save a draft",
      })
      toast.error("Pick the customer to save a draft")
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
            (order) => onSubmit(withoutBlankLines(order)),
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
              backHref="/sales-orders"
              backLabel="Back to Sales Orders"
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
                      label="Notes to Customer"
                      placeholder="Unloading instructions, contact at the customer's store"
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
  const { control, setValue } = useFormContext<SalesOrderForm>()
  // The sales masters sit in the provider's vendor slot (same shape).
  const { vendors: customers } = useMasters()
  const gstTreatment = useWatch({ control, name: "gstTreatment" })
  const [creatingCustomer, setCreatingCustomer] = React.useState<string | null>(
    null
  )

  function fillFromCustomer(customer: Customer | null) {
    setValue("billingAddressId", customer?.addresses[0]?.id ?? "")
    if (!customer) return
    setValue("gstTreatment", customer.gstTreatment)
    setValue("gstin", customer.gstin)
    setValue("destinationState", customer.stateCode)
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
              if (branch) setValue("sourceState", branch.stateCode)
            }}
          />
          <TextField
            control={control}
            name="soNo"
            label="SO No"
            required
            placeholder="Enter SO No"
          />
          <DateField control={control} name="soDate" label="SO Date" required />
          <DateField
            control={control}
            name="expectedDate"
            label="Ship By"
            required
          />
          <ComboboxField
            control={control}
            name="dispatchFromId"
            label="Dispatch From"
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
            name="customerPoRef"
            label="Customer PO No"
            placeholder="Enter the customer's PO No"
          />
        </FieldGroup>

        <Separator />

        <h3 className="-mb-2 text-heading-xsmall text-heading">
          Customer Details
        </h3>
        <FieldGroup className="grid gap-x-5 gap-y-4 @md:grid-cols-2 @2xl:grid-cols-4">
          <ComboboxField
            control={control}
            name="customerId"
            label="Customer Name"
            required
            options={customers}
            placeholder="Select Customer"
            searchPlaceholder="Search customers"
            emptyMessage="No customer matches."
            onSelect={fillFromCustomer}
            create={{ label: "Create customer", onCreate: setCreatingCustomer }}
          />
          <BillingAddressField
            label="Customer Address"
            party={{ field: "customerId", noun: "customer" }}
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
            label="Place of Supply"
            required
            options={states}
            placeholder="Select Place of Supply"
            searchPlaceholder="Search states"
            emptyMessage="No state matches."
          />
        </FieldGroup>
      </CardContent>

      <CreateVendorDialog
        noun="Customer"
        open={creatingCustomer !== null}
        onOpenChange={(open) => !open && setCreatingCustomer(null)}
        defaultName={creatingCustomer ?? ""}
        onCreated={(customer) => {
          setValue("customerId", customer.value, { shouldValidate: true })
          fillFromCustomer(customer)
        }}
      />
    </Card>
  )
}

/** Items + charges = order value. GST comes on the invoice, not the order. */
function OrderValueCard() {
  const { control } = useFormContext<SalesOrderForm>()
  const [items, ledgers] = useWatch({ control, name: ["items", "ledgers"] })
  const totals = orderTotals({ items, ledgers })
  return (
    <Card variant="panel" className="gap-0 data-[variant=panel]:pb-0">
      <CardContent className="flex flex-col gap-3 pb-4">
        <Row label="Items" value={totals.items} />
        <Row label="Other charges" value={totals.charges} />
        <p className="text-body-small text-label">
          GST is added on the sales invoice, not the order.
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
