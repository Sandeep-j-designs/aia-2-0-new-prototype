"use client"

import * as React from "react"
import type { DefaultValues } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { FormProvider, useFieldArray, useForm, useWatch } from "react-hook-form"
import { toast } from "sonner"

import { countErrors } from "@/lib/form-errors"
import { cn } from "@/lib/utils"
import {
  defaultFieldConfiguration,
  type FieldConfiguration,
} from "@/lib/purchase-voucher/additional-fields"
import {
  emptyLedgerLine,
  emptyPurchaseVoucher,
  NARRATION_MAX_LENGTH,
  purchaseVoucherSchema,
  type PurchaseVoucher,
} from "@/lib/purchase-voucher/schema"
import { ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable"
import { Separator } from "@/components/ui/separator"
import { FieldMarks } from "@/components/form/form-field"
import { ReadingContext, RecordFormContext } from "@/components/form/reading"
import { WrappedTextField } from "@/components/form/wrapped-text-field"
import { AdditionalDetailsCard } from "./additional-details-card"
import { BillDetailsCard } from "./bill-details-card"
import { AdditionalFieldsDialog } from "./dialogs/additional-fields-dialog"
import { FieldConfigurationDialog } from "./dialogs/field-configuration-dialog"
import { ItemDetailsCard } from "./item-details-card"
import { LedgersCard } from "./ledgers-card"
import { ModeBar } from "./mode-bar"
import { TotalsCard } from "./totals-card"
import { PaneResizer } from "./pane-resizer"
import { VoucherHeader, type VoucherHeaderProps } from "./voucher-header"

/**
 * The purchase voucher. The route decides what it's for: a new voucher, a
 * posted one, or a bill under review with its document beside the form.
 */
export function PurchaseVoucherForm({
  defaultValues,
  onSubmit,
  banner,
  document,
  embedded = false,
  reading = false,
  formId,
  intro,
  resetKey,
  matching,
  ...header
}: Partial<VoucherHeaderProps> & {
  /** Under Bill Details: the bill's purchase order and its differences. */
  matching?: React.ReactNode
  /** Inside another surface (the All bills record panel): no page header. */
  embedded?: boolean
  /**
   * Read the voucher through its own form: controls flattened to text and
   * unreachable, so Edit only has to give them back (AIA 2.0's record).
   */
  reading?: boolean
  /** Lets a button outside the form (the panel's Save) submit it. */
  formId?: string
  /**
   * The record panel's title. It and the mode bar share one slot and
   * crossfade, so Edit moves nothing below them.
   */
  intro?: React.ReactNode
  /** Changes when the panel cancels an edit: the values go back in place. */
  resetKey?: number
  defaultValues?: DefaultValues<PurchaseVoucher>
  /** DEV: POST the voucher, without blank lines, to the endpoint. */
  onSubmit: (voucher: PurchaseVoucher) => void
  /** Above the form: a duplicate warning, a read failure. */
  banner?: React.ReactNode
  /** The bill itself, shown in a resizable pane on the left. */
  document?: React.ReactNode
}) {
  const form = useForm<PurchaseVoucher>({
    resolver: zodResolver(purchaseVoucherSchema),
    defaultValues: { ...emptyPurchaseVoucher, ...defaultValues },
  })
  const mode = useWatch({ control: form.control, name: "mode" })
  // Cancel puts the stored values back without remounting, so the fields
  // fade back to reading instead of snapping.
  React.useEffect(() => {
    if (resetKey) form.reset({ ...emptyPurchaseVoucher, ...defaultValues })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey])
  const formRef = React.useRef<HTMLFormElement>(null)
  const wasReading = React.useRef(reading)
  React.useLayoutEffect(() => {
    const root = formRef.current
    if (!embedded || !root || wasReading.current === reading) return
    wasReading.current = reading
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    timeWave(root)
    // Set on the DOM, not through state: the wave starts in this frame.
    delete root.dataset.motion
    void root.offsetWidth
    root.dataset.motion = reading ? "out" : "in"
    const done = window.setTimeout(() => delete root.dataset.motion, 1400)
    return () => window.clearTimeout(done)
  }, [reading, embedded])
  const itemLines = useFieldArray({ control: form.control, name: "items" })
  const ledgerLines = useFieldArray({ control: form.control, name: "ledgers" })
  const [fieldConfiguration, setFieldConfiguration] =
    React.useState<FieldConfiguration>(defaultFieldConfiguration)
  const [dialog, setDialog] = React.useState<"configure" | "additional" | null>(
    null
  )

  function onKeyDown(event: React.KeyboardEvent<HTMLFormElement>) {
    // Keys typed in a dialog bubble here through React's tree, not the DOM's.
    if (
      event.key !== "Enter" ||
      !event.currentTarget.contains(event.target as Node)
    )
      return
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault()
      event.currentTarget.requestSubmit()
    } else if (event.target instanceof HTMLInputElement) {
      // Enter in a field must not approve the voucher.
      event.preventDefault()
    }
  }

  const body = (
    <FormBody>
      <div className="flex flex-col gap-6 px-8 pt-6 pb-20">
        {intro ? (
          // One slot, two faces: the record's title while reading, the mode
          // bar while editing. Both stay mounted; only opacity changes.
          <div className="grid [&>*]:[grid-area:1/1]">
            <div
              inert={!reading}
              className={cn(
                "transition-[opacity,translate] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
                !reading && "-translate-y-1.5 opacity-0"
              )}
            >
              {intro}
            </div>
            <div
              inert={reading}
              className={cn(
                "self-start transition-[opacity,translate] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
                reading && "translate-y-1.5 opacity-0"
              )}
            >
              <ModeBar
                onConfigure={() => setDialog("configure")}
                onModeChange={(next) => {
                  if (next === "accounting" && ledgerLines.fields.length === 0)
                    ledgerLines.append(emptyLedgerLine)
                }}
              />
            </div>
          </div>
        ) : (
          <ModeBar
            onConfigure={() => setDialog("configure")}
            onModeChange={(next) => {
              if (next === "accounting" && ledgerLines.fields.length === 0)
                ledgerLines.append(emptyLedgerLine)
            }}
          />
        )}
        {banner}
        <BillDetailsCard />
        {matching}
        <AdditionalDetailsCard
          configuration={fieldConfiguration}
          onAdd={() => setDialog("additional")}
        />
        {mode === "item" && <ItemDetailsCard lines={itemLines} />}
        {mode === "item" && <Separator />}
        <LedgersCard lines={ledgerLines} />
        <Separator />
        <div className="grid items-start gap-5 @[60rem]:grid-cols-[minmax(0,1fr)_41.5rem] @[60rem]:gap-8">
          <WrappedTextField
            control={form.control}
            name="narration"
            label="Narration"
            placeholder="Enter Narration"
            maxLength={NARRATION_MAX_LENGTH}
            multiline
            rows={2}
          />
          <TotalsCard />
        </div>
      </div>
    </FormBody>
  )

  const dialogs = (
    <>
      <FieldConfigurationDialog
        open={dialog === "configure"}
        onOpenChange={(open) => setDialog(open ? "configure" : null)}
        value={fieldConfiguration}
        onSave={setFieldConfiguration}
      />
      <AdditionalFieldsDialog
        open={dialog === "additional"}
        onOpenChange={(open) => setDialog(open ? "additional" : null)}
        configuration={fieldConfiguration}
      />
    </>
  )

  return (
    <FormProvider {...form}>
      <RecordFormContext.Provider value={embedded}>
        <ReadingContext.Provider value={reading}>
          <FieldMarks mode="optional">
            <form
              ref={formRef}
              id={formId}
              data-record-form={embedded || undefined}
              data-reading={reading || undefined}
              // Reading, a field reached by Tab is turned away too, so nothing
              // can be typed into a record that isn't being edited. Disclosures
              // (Collapse, More details) stay reachable.
              onFocusCapture={(event) => {
                const target = event.target as HTMLElement
                if (
                  reading &&
                  target.matches(
                    "input, textarea, [role=combobox], [data-slot=popover-trigger], [role=radio], [role=checkbox]"
                  )
                )
                  target.blur()
              }}
              noValidate
              onSubmit={form.handleSubmit(onSubmit, (errors) =>
                toast.error(`${countErrors(errors)} fields need attention`)
              )}
              onKeyDown={onKeyDown}
              className={
                embedded
                  ? "flex h-full min-h-0 flex-col"
                  : "flex h-svh flex-col"
              }
            >
              {!embedded && (
                <VoucherHeader {...(header as VoucherHeaderProps)} />
              )}
              {document ? (
                <ResizablePanelGroup
                  orientation="horizontal"
                  className="min-h-0 flex-1"
                >
                  <ResizablePanel defaultSize="36%" minSize="18%" maxSize="60%">
                    {document}
                  </ResizablePanel>
                  <PaneResizer />
                  <ResizablePanel defaultSize="60%" minSize="40%">
                    {body}
                  </ResizablePanel>
                </ResizablePanelGroup>
              ) : (
                body
              )}
            </form>
          </FieldMarks>
        </ReadingContext.Provider>
      </RecordFormContext.Provider>
      {dialogs}
    </FormProvider>
  )
}

const FRAME =
  "input:not([type=checkbox]):not([type=radio]), textarea, [data-slot=select-trigger], [data-slot=combobox-trigger], [data-slot=popover-trigger], [data-slot=input-group], [data-slot=popover-anchor]"
const WAVE_MAX_MS = 480

/**
 * Times the Edit wave: each field's delay follows its place on screen, down
 * then across, so the boxes sweep in reading order whatever the layout.
 * Marks each field's outermost bordered control as the frame that draws in.
 */
function timeWave(root: HTMLElement) {
  const view = root.querySelector("main")?.getBoundingClientRect()
  if (!view) return
  for (const field of root.querySelectorAll<HTMLElement>(
    "[data-slot=field]"
  )) {
    const box = field.getBoundingClientRect()
    const onScreen = box.bottom > view.top && box.top < view.bottom
    const delay = onScreen
      ? Math.min(
          ((box.top - view.top) + (box.left - view.left) * 0.4) * 0.75,
          WAVE_MAX_MS
        )
      : WAVE_MAX_MS
    field.style.setProperty("--record-delay", `${Math.max(0, Math.round(delay))}ms`)
    if (field.querySelector("[data-record-frame]")) continue
    const frame = Array.from(field.querySelectorAll<HTMLElement>(FRAME)).find(
      (el) => parseFloat(getComputedStyle(el).borderTopWidth) > 0
    )
    frame?.setAttribute("data-record-frame", "")
  }
}

/** Laid out against its own width, so it reads the same beside a document. */
function FormBody({ children }: { children: React.ReactNode }) {
  // relative: sr-only labels and hidden checkbox inputs are absolutely
  // positioned; without a containing block here they escape the scroller and
  // give the document a second scrollbar.
  return (
    <main className="@container relative h-full min-h-0 flex-1 overflow-y-auto bg-background">
      {children}
    </main>
  )
}
