"use client"

import * as React from "react"
import { ChevronDownIcon, PlusIcon, Trash2Icon } from "@/components/icons"
import {
  Controller,
  type FieldPathByValue,
  useFieldArray,
  useFormContext,
  useWatch,
} from "react-hook-form"

import { formatINR } from "@/lib/format"
import type { Option } from "@/lib/options"
import {
  adjustmentLedgers,
  gstLedgers,
  ineligibleItcLedgers,
  rcmLedgers,
  tcsSections,
  tdsSections,
} from "@/lib/purchase-voucher/masters"
import type { PurchaseVoucher } from "@/lib/purchase-voucher/schema"
import { computeTotals, roundOffFor } from "@/lib/purchase-voucher/totals"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Separator } from "@/components/ui/separator"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { AmountField } from "@/components/form/amount-field"
import { ReadSwap, useReading } from "@/components/form/reading"
import { SelectField } from "@/components/form/select-field"
import { TextField } from "@/components/form/text-field"
import { useMasters } from "./masters-provider"

const num = (value: string) => Number(value) || 0

/** The voucher's live totals, shared by the totals card and the header. */
export function useVoucherTotals() {
  const { control } = useFormContext<PurchaseVoucher>()
  const [
    mode,
    sourceState,
    destinationState,
    gstin,
    items,
    ledgers,
    rcm,
    gstLines,
    withholdings,
    adjustments,
  ] = useWatch({
    control,
    name: [
      "mode",
      "sourceState",
      "destinationState",
      "gstin",
      "items",
      "ledgers",
      "rcm",
      "gstLines",
      "withholdings",
      "adjustments",
    ],
  })
  return computeTotals({
    mode,
    sourceState,
    destinationState,
    gstin,
    items,
    ledgers,
    rcm,
    gstLines,
    withholdings,
    adjustments,
  })
}

function IconAction({
  label,
  onClick,
  children,
  className,
  disabled,
}: {
  label: string
  onClick?: () => void
  children: React.ReactNode
  className?: string
  disabled?: boolean
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={label}
          onClick={onClick}
          disabled={disabled}
          className={className}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

/** A small menu chip: a setting shown as its value, opened to change it. */
function ChoiceChip({
  value,
  onChange,
  label,
  options,
  prefix,
  tone = "default",
  className,
}: {
  value: string
  onChange: (value: string) => void
  label: string
  options: Option[]
  /** What the chip sets, e.g. "RCM:"; the value follows in the brand colour. */
  prefix?: string
  tone?: "default" | "warning"
  className?: string
}) {
  const selected = options.find((option) => option.value === value)
  const reading = useReading()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {/* A quiet text menu, not a filled chip: muted label, value in the
            brand colour (amber when it needs attention), then the chevron. */}
        <button
          type="button"
          aria-label={`${label}: ${selected?.label}`}
          // The full value when it's truncated.
          title={selected?.label}
          // Read, the setting is a fact: plain text, no chevron, no menu.
          data-chip=""
          tabIndex={reading ? -1 : undefined}
          className={cn(
            "group/choice flex h-6 max-w-full min-w-0 shrink-0 items-center gap-1 rounded-sm text-body-small outline-none focus-visible:shadow-focus-ring",
            reading && "pointer-events-none",
            className
          )}
        >
          {prefix && (
            <span className="shrink-0 text-muted-foreground">{prefix}</span>
          )}
          <span
            className={cn(
              "truncate text-label-small underline-offset-2 transition-colors duration-200 group-hover/choice:underline",
              tone === "warning"
                ? "text-(--aia-text-warning)"
                : reading
                  ? "text-foreground"
                  : "text-primary"
            )}
          >
            {selected?.label ?? "Select"}
          </span>
          <ChevronDownIcon
            className={cn(
              "size-3.5 shrink-0 transition-opacity duration-200",
              tone === "warning" ? "text-(--aia-text-warning)" : "text-primary",
              reading && "opacity-0"
            )}
          />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{label}</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={value} onValueChange={onChange}>
            {options.map((option) => (
              <DropdownMenuRadioItem key={option.value} value={option.value}>
                {option.label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** GST ledgers added by hand carry a "manual-" key; the rest follow the lines. */
const isManualGst = (key: string) => key.startsWith("manual-")
const taxOf = (line: { key: string; ledgerId: string }) =>
  isManualGst(line.key)
    ? gstLedgers.find((ledger) => ledger.value === line.ledgerId)?.tax
    : line.key.split("-")[0]

type WithholdingKind = "tds" | "tcs" | "others"
const WITHHOLDING_KINDS: { value: WithholdingKind; label: string }[] = [
  { value: "tds", label: "TDS" },
  { value: "tcs", label: "TCS" },
  { value: "others", label: "Others" },
]

const RCM_OPTIONS: Option[] = [
  { value: "no", label: "Not applicable" },
  { value: "yes", label: "Applicable" },
]
const ITC_OPTIONS: Option[] = [
  { value: "eligible", label: "Eligible" },
  { value: "ineligible", label: "Ineligible" },
]

type LedgerPath = FieldPathByValue<PurchaseVoucher, string>

/** A section heading, centred on the 40px header line. */
function SectionTitle({ children }: { children: React.ReactNode }) {
  return <span className="flex h-10 shrink-0 items-center">{children}</span>
}

/**
 * One block of the breakup: a header with its total and a chevron that folds
 * the lines away. Folded, the total still shows.
 */
function BreakupSection({
  label,
  value,
  lineCount,
  subheader,
  children,
}: {
  label: React.ReactNode
  value: number
  /** Set for the whole section; stays visible when the lines fold away. */
  subheader?: React.ReactNode
  lineCount: number
  children?: React.ReactNode
}) {
  const [open, setOpen] = React.useState(true)
  const hasLines = lineCount > 0

  return (
    <Collapsible
      open={open && hasLines}
      onOpenChange={setOpen}
      // Sections sit close (4px either side of the rule); the room is inside
      // an open section, above and below its lines.
      className="py-1"
    >
      {/* Top-aligned: if the label runs to two lines, the figures stay on
          the first. */}
      <div className="flex items-start gap-2">
        <div className="flex min-h-10 min-w-0 flex-1 items-start gap-2 pr-2 text-heading-xsmall text-foreground">
          {typeof label === "string" ? (
            <SectionTitle>{label}</SectionTitle>
          ) : (
            label
          )}
        </div>
        <div className="flex h-10 shrink-0 items-center gap-2">
          <span className="text-body-medium-strong text-foreground tabular-nums">
            {formatINR(value)}
          </span>
          <CollapsibleTrigger asChild disabled={!hasLines}>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={open ? "Collapse" : "Expand"}
              // A disclosure, not a menu: no pressed fill while open.
              className={cn(
                "aria-expanded:bg-transparent",
                !hasLines && "invisible"
              )}
            >
              <ChevronDownIcon
                className={cn(
                  "transition-transform duration-(--aia-motion-duration-medium)",
                  open && hasLines && "rotate-180"
                )}
              />
            </Button>
          </CollapsibleTrigger>
        </div>
      </div>
      {subheader && <div className="pb-2">{subheader}</div>}
      <CollapsibleContent className="flex flex-col gap-4 pt-2 pb-3">
        {children}
      </CollapsibleContent>
    </Collapsible>
  )
}

/**
 * A breakup line: [ledger or section | rate | amount | ×], with anything
 * that qualifies it underneath.
 */
function Line({
  field,
  rate,
  amount,
  onRemove,
  removeLabel,
  onAdd,
  addLabel,
  children,
}: {
  field: React.ReactNode
  /** The rate as text ("5" shows 5%; "–" when there is none). Empty keeps
   * the column, so every ledger field in the breakup is the same width. */
  rate?: string
  amount: React.ReactNode
  /** Leave out to show the delete action disabled. */
  onRemove?: () => void
  removeLabel: string
  /** Adds a line straight after this one. */
  onAdd: () => void
  addLabel: string
  children?: React.ReactNode
}) {
  const reading = useReading()
  return (
    // Read, the tools column narrows so each amount ends on the same edge as
    // the section totals above it (the chevron's width, less the gap).
    <div
      className={cn(
        "grid items-start gap-x-3 gap-y-2 transition-[grid-template-columns] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
        reading
          ? "grid-cols-[minmax(0,1fr)_3rem_9rem_1.25rem]"
          : "grid-cols-[minmax(0,1fr)_3rem_9rem_3.5rem]"
      )}
    >
      <div className="min-w-0">{field}</div>
      <span className="flex h-control-large items-center justify-end text-body-medium text-muted-foreground tabular-nums">
        {!rate ? "" : rate === "–" ? rate : `${rate}%`}
      </span>
      {amount}
      {/* Read, the line's tools give up nothing but their ink: the amount
          column stays where editing puts it. */}
      <div
        inert={reading}
        className={cn(
          "mt-2 flex items-center gap-2 transition-opacity duration-200 motion-reduce:transition-none",
          reading && "invisible opacity-0"
        )}
      >
        <IconAction label={removeLabel} onClick={onRemove} disabled={!onRemove}>
          <Trash2Icon />
        </IconAction>
        <IconAction label={addLabel} onClick={onAdd}>
          <PlusIcon />
        </IconAction>
      </div>
      {children && (
        <div className="col-span-3 flex flex-col gap-1">{children}</div>
      )}
    </div>
  )
}

function Caption({
  children,
  tone = "muted",
}: {
  children: React.ReactNode
  tone?: "muted" | "warning"
}) {
  return (
    <p
      className={cn(
        "text-body-small tabular-nums",
        tone === "warning"
          ? "text-(--aia-text-warning)"
          : "text-muted-foreground"
      )}
    >
      {children}
    </p>
  )
}

function LinkButton({
  onClick,
  children,
}: {
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-sm text-primary underline-offset-2 outline-none hover:underline focus-visible:shadow-focus-ring"
    >
      {children}
    </button>
  )
}

/** "Edited · calculated ₹x · Reset" once someone has typed over a figure. */
function EditedCaption({
  calculated,
  onReset,
}: {
  calculated: number
  onReset: () => void
}) {
  return (
    <Caption>
      Edited · calculated {formatINR(calculated)} ·{" "}
      <LinkButton onClick={onReset}>Reset</LinkButton>
    </Caption>
  )
}

/** ITC for one GST ledger: a chip, and where it posts if ineligible. */
function ItcSetting({
  eligibleName,
  ledgerName,
  label,
}: {
  eligibleName: FieldPathByValue<PurchaseVoucher, boolean>
  ledgerName: LedgerPath
  label: string
}) {
  const { control } = useFormContext<PurchaseVoucher>()
  const eligible = useWatch({ control, name: eligibleName }) as boolean
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
      <Controller
        control={control}
        name={eligibleName}
        render={({ field }) => (
          <ChoiceChip
            label="Input tax credit"
            prefix="ITC:"
            options={ITC_OPTIONS}
            value={field.value ? "eligible" : "ineligible"}
            onChange={(value) => field.onChange(value === "eligible")}
          />
        )}
      />
      {!eligible && (
        <Controller
          control={control}
          name={ledgerName}
          render={({ field }) => (
            <ChoiceChip
              label={label}
              prefix="Posts to:"
              options={ineligibleItcLedgers}
              value={field.value}
              onChange={field.onChange}
              className="max-w-64"
            />
          )}
        />
      )}
    </div>
  )
}

/**
 * The bill's breakup. Every figure is worked out and can be typed over;
 * every ledger is worked out and shown as text, changeable on request. ITC
 * and reverse charge are set once for the bill. The visible figures add up
 * to the Grand Total, and each section folds away.
 */
export function TotalsCard() {
  const { control, getValues, setValue } = useFormContext<PurchaseVoucher>()
  const { vendors } = useMasters()
  const totals = useVoucherTotals()
  const [rcm, vendorId, gstValues, withholdingValues, adjustmentValues] =
    useWatch({
      control,
      name: ["rcm", "vendorId", "gstLines", "withholdings", "adjustments"],
    })
  const gstLines = useFieldArray({ control, name: "gstLines" })
  const withholdingLines = useFieldArray({ control, name: "withholdings" })
  const adjustmentLines = useFieldArray({ control, name: "adjustments" })
  const vendorTds = vendors.find((v) => v.value === vendorId)?.tdsSection

  // GST lines follow the voucher's lines: one per tax and rate, amounts
  // worked out unless typed over.
  const expectedKey = totals.expectedGst
    .map((line) => `${line.key}:${line.amount}`)
    .join("|")
  const { replace: replaceGst } = gstLines
  React.useEffect(() => {
    const current = getValues("gstLines")
    const manual = current.filter((line) => isManualGst(line.key))
    const sameShape =
      current.length - manual.length === totals.expectedGst.length &&
      totals.expectedGst.every(
        (expected, i) => current[i]?.key === expected.key
      )
    if (sameShape) {
      totals.expectedGst.forEach((expected, i) => {
        if (!current[i].edited && current[i].amount !== expected.amount)
          setValue(`gstLines.${i}.amount`, expected.amount)
      })
      return
    }
    replaceGst(
      totals.expectedGst
        .map((expected) => {
          const previous = current.find((line) => line.key === expected.key)
          if (previous)
            return {
              ...previous,
              amount: previous.edited ? previous.amount : expected.amount,
            }
          return {
            key: expected.key,
            ledgerId: `input-${expected.tax}`,
            rate: expected.rate,
            amount: expected.amount,
            edited: false,
            itcEligible: true,
            itcLedgerId: "itc-to-cost",
            rcmLedgerId: `rcm-${expected.tax}`,
          }
        })
        .concat(manual)
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expectedKey])

  // TDS and TCS follow their section's rate unless typed over.
  const calculatedKey = totals.withholdings
    .map((figure) => figure.calculated ?? "")
    .join("|")
  React.useEffect(() => {
    getValues("withholdings").forEach((line, i) => {
      const calculated = totals.withholdings[i]?.calculated
      if (line.kind === "others" || line.edited) return
      const next = calculated === undefined ? "" : calculated.toFixed(2)
      if (line.amount !== next) setValue(`withholdings.${i}.amount`, next)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calculatedKey])

  // Round off follows the total unless typed over, so the Grand Total stays
  // in whole rupees whatever changes above it.
  const otherAdjustments = (adjustmentValues ?? []).reduce(
    (sum, line) =>
      line.ledgerId === "round-off" ? sum : sum + num(line.amount),
    0
  )
  const roundOff = roundOffFor(totals.beforeAdjustments + otherAdjustments)
  React.useEffect(() => {
    getValues("adjustments").forEach((line, i) => {
      if (
        line.ledgerId === "round-off" &&
        !line.edited &&
        line.amount !== roundOff
      )
        setValue(`adjustments.${i}.amount`, roundOff)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roundOff])

  // Each line has its own delete and add; "add" puts a new line straight
  // after it. A section always shows at least one line, blank if need be.
  const newGstLine = () => ({
    key: `manual-${Date.now()}`,
    ledgerId: "",
    rate: "",
    amount: "",
    // Typed in, never worked out.
    edited: true,
    itcEligible: true,
    itcLedgerId: "itc-to-cost",
    rcmLedgerId: "",
  })

  const [withholdingKind, setWithholdingKind] =
    React.useState<WithholdingKind>("tds")
  const newWithholding = (kind: WithholdingKind) => ({
    kind,
    // From the vendor master when it has one; never a guessed first item.
    sectionId: kind === "tds" ? (vendorTds ?? "") : "",
    label: "",
    amount: "",
    edited: false,
  })
  const isBlankWithholding = (line: PurchaseVoucher["withholdings"][number]) =>
    !line.label.trim() &&
    !num(line.amount) &&
    (!line.sectionId || line.sectionId === vendorTds)

  // The radio says what the next line is; a line nobody has filled in yet
  // switches with it.
  function chooseWithholdingKind(kind: WithholdingKind) {
    setWithholdingKind(kind)
    getValues("withholdings").forEach((line, i) => {
      if (line.kind !== kind && isBlankWithholding(line))
        withholdingLines.update(i, newWithholding(kind))
    })
  }

  const newAdjustment = () => {
    const hasRoundOff = getValues("adjustments").some(
      (line) => line.ledgerId === "round-off"
    )
    return {
      ledgerId: hasRoundOff ? "" : "round-off",
      amount: hasRoundOff ? "" : roundOff,
      edited: false,
    }
  }

  const gstCount = gstLines.fields.length
  const withholdingCount = withholdingLines.fields.length
  const adjustmentCount = adjustmentLines.fields.length
  React.useEffect(() => {
    if (gstCount === 0 && totals.expectedGst.length === 0)
      gstLines.append(newGstLine())
    if (withholdingCount === 0)
      withholdingLines.append(newWithholding(withholdingKind))
    if (adjustmentCount === 0) adjustmentLines.append(newAdjustment())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gstCount, withholdingCount, adjustmentCount, totals.expectedGst.length])

  const kinds = new Set((withholdingValues ?? []).map((line) => line.kind))
  // Reverse charge has one liability ledger per tax for the bill, set
  // beside the RCM chip; the first line of each tax holds it.
  const rcmTaxes: { tax: string; index: number }[] = []
  ;(gstValues ?? []).forEach((line, index) => {
    const tax = taxOf(line)
    if (tax && !rcmTaxes.some((t) => t.tax === tax))
      rcmTaxes.push({ tax, index })
  })
  const rcmSync = (gstValues ?? [])
    .map((line, index) => {
      const tax = taxOf(line)
      const lead = rcmTaxes.find((t) => t.tax === tax)
      if (!lead) return null
      const want = gstValues?.[lead.index]?.rcmLedgerId || `rcm-${tax}`
      return line.rcmLedgerId !== want ? { index, want } : null
    })
    .filter((x): x is { index: number; want: string } => x !== null)
  React.useEffect(() => {
    rcmSync.forEach(({ index, want }) =>
      setValue(`gstLines.${index}.rcmLedgerId`, want)
    )
  }, [JSON.stringify(rcmSync), setValue]) // eslint-disable-line react-hooks/exhaustive-deps

  const tdsTotal = totals.withholdings.reduce(
    (sum, figure, i) =>
      withholdingValues?.[i]?.kind === "tcs" ? sum : sum + figure.amount,
    0
  )
  const tcsTotal = totals.withholdingTotal - tdsTotal
  // 194Q gives way wherever the vendor collects TCS on the purchase.
  const tdsTcsClash =
    kinds.has("tcs") &&
    (withholdingValues ?? []).some(
      (line) => line.kind === "tds" && line.sectionId === "194Q"
    )
  return (
    <Card
      variant="panel"
      data-breakup=""
      className="gap-0 data-[variant=panel]:pb-0"
    >
      <CardContent className="flex flex-col pb-2">
        <div className="mb-1 flex min-h-10 items-center gap-2">
          <span className="flex-1 text-heading-xsmall text-foreground">
            Sub total
          </span>
          <span className="text-body-medium-strong text-foreground tabular-nums">
            {formatINR(totals.subTotal)}
          </span>
          <span className="w-6" aria-hidden="true" />
        </div>
        <Separator />

        <BreakupSection
          lineCount={gstCount}
          value={totals.gst}
          label={
            <>
              <SectionTitle>GST</SectionTitle>
              {/* Heading → settings 16px; between settings 8px. */}
              <div className="ml-2 flex h-10 min-w-0 items-center gap-4">
                <Controller
                  control={control}
                  name="rcm"
                  render={({ field }) => (
                    <ChoiceChip
                      label="Reverse charge"
                      prefix="RCM:"
                      options={RCM_OPTIONS}
                      value={field.value ? "yes" : "no"}
                      onChange={(value) => field.onChange(value === "yes")}
                    />
                  )}
                />
                {rcm &&
                  rcmTaxes.map(({ tax, index }) => (
                    <Controller
                      key={tax}
                      control={control}
                      name={`gstLines.${index}.rcmLedgerId`}
                      render={({ field }) => (
                        <ChoiceChip
                          label={`RCM liability ledger, ${tax.toUpperCase()}`}
                          prefix="Liability:"
                          options={rcmLedgers.filter((l) => l.tax === tax)}
                          value={field.value}
                          onChange={field.onChange}
                          className="min-w-0 shrink"
                        />
                      )}
                    />
                  ))}
              </div>
            </>
          }
        >
          {gstLines.fields.map((row, index) => {
            const line = gstValues?.[index] ?? row
            const manual = isManualGst(row.key)
            const expected = totals.expectedGst.find((e) => e.key === row.key)
            const tax = taxOf(line)
            const name = manual ? `GST line ${index + 1}` : `${line.rate}%`
            return (
              <Line
                key={row.id}
                rate={line.rate || "–"}
                removeLabel={
                  manual ? `Remove ${name}` : "Worked out from the lines above"
                }
                onRemove={manual ? () => gstLines.remove(index) : undefined}
                addLabel="Add a GST ledger"
                onAdd={() => gstLines.insert(index + 1, newGstLine())}
                field={
                  <SelectField
                    control={control}
                    name={`gstLines.${index}.ledgerId`}
                    label={`GST ledger, ${name}`}
                    hideLabel
                    required
                    // A worked-out line stays on its own tax.
                    options={
                      manual
                        ? gstLedgers
                        : gstLedgers.filter((l) => l.tax === tax)
                    }
                    placeholder="Select GST ledger"
                  />
                }
                amount={
                  <AmountField
                    control={control}
                    name={`gstLines.${index}.amount`}
                    label={`GST amount, ${name}`}
                    hideLabel
                    required
                    prefix="₹"
                    onValueChange={() =>
                      setValue(`gstLines.${index}.edited`, true)
                    }
                  />
                }
              >
                <ItcSetting
                  eligibleName={`gstLines.${index}.itcEligible`}
                  ledgerName={`gstLines.${index}.itcLedgerId`}
                  label={`Ineligible ITC ledger, ${name}`}
                />
                {!manual &&
                  line.edited &&
                  expected &&
                  expected.amount !== line.amount && (
                    <EditedCaption
                      calculated={num(expected.amount)}
                      onReset={() => {
                        setValue(`gstLines.${index}.edited`, false)
                        setValue(`gstLines.${index}.amount`, expected.amount)
                      }}
                    />
                  )}
              </Line>
            )
          })}
        </BreakupSection>
        <Separator />

        <BreakupSection
          lineCount={withholdingCount}
          value={totals.withholdingTotal}
          label={
            <ReadSwap
              read={
                <SectionTitle>
                  {
                    WITHHOLDING_KINDS.find((k) => k.value === withholdingKind)
                      ?.label
                  }
                </SectionTitle>
              }
              edit={
                <RadioGroup
                  aria-label="TDS, TCS or other deduction"
                  value={withholdingKind}
                  onValueChange={(value) =>
                    chooseWithholdingKind(value as WithholdingKind)
                  }
                  className="flex h-10 w-auto items-center gap-5"
                >
                  {WITHHOLDING_KINDS.map((kind) => (
                    <label
                      key={kind.value}
                      className="flex cursor-pointer items-center gap-2 text-heading-xsmall text-foreground"
                    >
                      <RadioGroupItem value={kind.value} />
                      {kind.label}
                    </label>
                  ))}
                </RadioGroup>
              }
            />
          }
        >
          {withholdingLines.fields.map((row, index) => {
            const figure = totals.withholdings[index]
            const line = withholdingValues?.[index] ?? row
            const lineNo = index + 1
            const kindLabel =
              row.kind === "others" ? "deduction" : row.kind.toUpperCase()
            const actions = {
              removeLabel: `Remove ${kindLabel} line ${lineNo}`,
              onRemove:
                withholdingCount > 1
                  ? () => withholdingLines.remove(index)
                  : undefined,
              addLabel: `Add a ${
                withholdingKind === "others"
                  ? "deduction"
                  : withholdingKind.toUpperCase()
              } line`,
              onAdd: () =>
                withholdingLines.insert(
                  index + 1,
                  newWithholding(withholdingKind)
                ),
            }
            const amountField = (
              <AmountField
                control={control}
                name={`withholdings.${index}.amount`}
                label={`Line ${lineNo} amount`}
                hideLabel
                required
                prefix={row.kind === "tcs" ? "₹" : "−₹"}
                onValueChange={() =>
                  setValue(`withholdings.${index}.edited`, true)
                }
              />
            )
            if (row.kind === "others")
              return (
                <Line
                  key={row.id}
                  {...actions}
                  rate=""
                  amount={amountField}
                  field={
                    <TextField
                      control={control}
                      name={`withholdings.${index}.label`}
                      label={`Deduction ${lineNo}`}
                      hideLabel
                      required
                      placeholder="Deduction, e.g. Retention money"
                    />
                  }
                />
              )
            const isTds = row.kind === "tds"
            const edited =
              line.edited &&
              figure?.calculated !== undefined &&
              num(line.amount) !== figure.calculated
            return (
              <Line
                key={row.id}
                {...actions}
                rate={figure?.rate !== undefined ? String(figure.rate) : "–"}
                amount={amountField}
                field={
                  <SelectField
                    control={control}
                    name={`withholdings.${index}.sectionId`}
                    label={`${isTds ? "TDS" : "TCS"} section, line ${lineNo}`}
                    hideLabel
                    required
                    options={(isTds ? tdsSections : tcsSections) as Option[]}
                    placeholder={`Select ${isTds ? "TDS" : "TCS"} section`}
                  />
                }
              >
                {figure?.base !== undefined && edited && (
                  <EditedCaption
                    calculated={figure.calculated ?? 0}
                    onReset={() => {
                      setValue(`withholdings.${index}.edited`, false)
                      setValue(
                        `withholdings.${index}.amount`,
                        (figure.calculated ?? 0).toFixed(2)
                      )
                    }}
                  />
                )}
              </Line>
            )
          })}
          {kinds.has("tcs") && (kinds.has("tds") || kinds.has("others")) && (
            <Caption>
              TDS and deductions {formatINR(tdsTotal)} · TCS +
              {formatINR(tcsTotal)}
            </Caption>
          )}
          {tdsTcsClash && (
            <Caption tone="warning">
              194Q TDS doesn&apos;t apply when the vendor collects TCS on the
              same purchase. Remove one of them.
            </Caption>
          )}
        </BreakupSection>
        <Separator />

        <BreakupSection
          lineCount={adjustmentCount}
          value={totals.adjustmentTotal}
          label="Adjustments"
        >
          {adjustmentLines.fields.map((row, index) => {
            const lineNo = index + 1
            const line = adjustmentValues?.[index] ?? row
            const isRoundOff = line.ledgerId === "round-off"
            return (
              <Line
                key={row.id}
                rate=""
                removeLabel={`Remove adjustment ${lineNo}`}
                onRemove={
                  adjustmentCount > 1
                    ? () => adjustmentLines.remove(index)
                    : undefined
                }
                addLabel="Add an adjustment"
                onAdd={() => adjustmentLines.insert(index + 1, newAdjustment())}
                amount={
                  <AmountField
                    control={control}
                    name={`adjustments.${index}.amount`}
                    label={`Adjustment ${lineNo} amount`}
                    hideLabel
                    required
                    allowNegative
                    prefix="₹"
                    onValueChange={() =>
                      setValue(`adjustments.${index}.edited`, true)
                    }
                  />
                }
                field={
                  <SelectField
                    control={control}
                    name={`adjustments.${index}.ledgerId`}
                    label={`Adjustment ${lineNo} ledger`}
                    hideLabel
                    required
                    options={adjustmentLedgers}
                    placeholder="Select ledger"
                    onSelect={(option) => {
                      if (option?.value !== "round-off") return
                      setValue(`adjustments.${index}.edited`, false)
                      setValue(`adjustments.${index}.amount`, roundOff)
                    }}
                  />
                }
              >
                {isRoundOff && line.edited && line.amount !== roundOff && (
                  <EditedCaption
                    calculated={num(roundOff)}
                    onReset={() => {
                      setValue(`adjustments.${index}.edited`, false)
                      setValue(`adjustments.${index}.amount`, roundOff)
                    }}
                  />
                )}
              </Line>
            )
          })}
        </BreakupSection>
      </CardContent>
      <div className="flex items-center gap-2 border-t bg-secondary px-5 py-4">
        <span className="flex-1 text-heading-small text-foreground">
          Grand Total
        </span>
        <span className="text-metric-medium text-primary tabular-nums">
          {formatINR(totals.grandTotal)}
        </span>
        <span className="w-6" aria-hidden="true" />
      </div>
    </Card>
  )
}
