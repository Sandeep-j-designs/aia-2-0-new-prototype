"use client"

import * as React from "react"

import { formatINR } from "@/lib/format"
import { vendorName, type PurchaseBill } from "@/lib/purchases/bills"
import { CircleAlertIcon, CircleCheckIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Progress } from "@/components/ui/progress"
import { useBills } from "./bills-provider"

type Step =
  | { kind: "confirm"; bills: PurchaseBill[]; skipped: number }
  | { kind: "progress"; bills: PurchaseBill[] }
  | { kind: "result"; synced: PurchaseBill[]; failed: PurchaseBill[] }

type SyncDialog = {
  /** Asks to sync these bills, or every approved bill not yet in Tally. */
  openSync: (ids?: string[]) => void
}

const SyncDialogContext = React.createContext<SyncDialog | null>(null)

/** Sync to Tally: confirm, then progress, then what happened. */
export function SyncDialogProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const { bills, sync } = useBills()
  const [step, setStep] = React.useState<Step | null>(null)

  const openSync = React.useCallback(
    (ids?: string[]) => {
      const pool = bills.filter(
        (bill) => bill.status === "approved" && (!ids || ids.includes(bill.id))
      )
      const due = pool.filter(
        (bill) => bill.syncStatus !== "synced" && bill.syncStatus !== "syncing"
      )
      setStep({
        kind: "confirm",
        bills: due,
        skipped: pool.length - due.length,
      })
    },
    [bills]
  )

  async function start(list: PurchaseBill[]) {
    setStep({ kind: "progress", bills: list })
    const result = await sync(list.map((bill) => bill.id))
    setStep({ kind: "result", ...result })
  }

  return (
    <SyncDialogContext value={React.useMemo(() => ({ openSync }), [openSync])}>
      {children}
      <Dialog
        open={step !== null}
        onOpenChange={(open) => {
          // Tally is mid-post: the dialog stays until it answers.
          if (!open && step?.kind !== "progress") setStep(null)
        }}
      >
        <DialogContent
          className="sm:max-w-md"
          showCloseButton={step?.kind !== "progress"}
        >
          {step?.kind === "confirm" && (
            <ConfirmStep
              step={step}
              onCancel={() => setStep(null)}
              onSync={() => start(step.bills)}
            />
          )}
          {step?.kind === "progress" && (
            <ProgressStep count={step.bills.length} />
          )}
          {step?.kind === "result" && (
            <ResultStep step={step} onClose={() => setStep(null)} />
          )}
        </DialogContent>
      </Dialog>
    </SyncDialogContext>
  )
}

export function useSyncDialog() {
  const value = React.use(SyncDialogContext)
  if (!value) throw new Error("useSyncDialog needs a SyncDialogProvider")
  return value
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`

function ConfirmStep({
  step,
  onCancel,
  onSync,
}: {
  step: Extract<Step, { kind: "confirm" }>
  onCancel: () => void
  onSync: () => void
}) {
  const total = step.bills.reduce((sum, bill) => sum + bill.amount, 0)
  if (step.bills.length === 0)
    return (
      <>
        <DialogHeader>
          <DialogTitle>Nothing to sync</DialogTitle>
          <DialogDescription>
            {step.skipped
              ? `${plural(step.skipped, "voucher")} ${step.skipped === 1 ? "is" : "are"} already in Tally.`
              : "Approve a bill and its voucher can be synced to Tally."}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            Close
          </Button>
        </DialogFooter>
      </>
    )
  return (
    <>
      <DialogHeader>
        <DialogTitle>
          Sync {plural(step.bills.length, "voucher")} to Tally?
        </DialogTitle>
        <DialogDescription>
          They post as purchase vouchers in Shakunthalam Oil &amp; Refineries.
          {step.skipped > 0 &&
            ` ${plural(step.skipped, "voucher")} already in Tally ${step.skipped === 1 ? "is" : "are"} skipped.`}
        </DialogDescription>
      </DialogHeader>
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md border bg-border">
        <div className="flex flex-col gap-1 bg-background p-3">
          <dt className="text-body-small text-label">Vouchers</dt>
          <dd className="text-metric-small">{step.bills.length}</dd>
        </div>
        <div className="flex flex-col gap-1 bg-background p-3">
          <dt className="text-body-small text-label">Total value</dt>
          <dd className="text-metric-small tabular-nums">{formatINR(total)}</dd>
        </div>
      </dl>
      <DialogFooter>
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button onClick={onSync}>Sync to Tally</Button>
      </DialogFooter>
    </>
  )
}

function ProgressStep({ count }: { count: number }) {
  const [value, setValue] = React.useState(8)
  React.useEffect(() => {
    const timer = window.setInterval(
      () => setValue((v) => Math.min(92, v + 12)),
      200
    )
    return () => window.clearInterval(timer)
  }, [])
  return (
    <>
      <DialogHeader>
        <DialogTitle>Syncing to Tally…</DialogTitle>
        <DialogDescription>
          Posting {plural(count, "voucher")}. Keep Tally open until this
          finishes.
        </DialogDescription>
      </DialogHeader>
      <Progress value={value} aria-label="Sync progress" />
    </>
  )
}

function ResultStep({
  step,
  onClose,
}: {
  step: Extract<Step, { kind: "result" }>
  onClose: () => void
}) {
  const { synced, failed } = step
  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {failed.length === 0
            ? `${plural(synced.length, "voucher")} synced to Tally`
            : `${synced.length} of ${synced.length + failed.length} synced`}
        </DialogTitle>
        <DialogDescription>
          {failed.length === 0
            ? "They're in Tally's day book now."
            : "Fix these in Tally, then sync them again from Purchases."}
        </DialogDescription>
      </DialogHeader>
      <ul className="flex max-h-60 flex-col divide-y overflow-y-auto rounded-md border">
        {synced.length > 0 && (
          <li className="flex items-center gap-2 px-3 py-2.5">
            <CircleCheckIcon className="size-4 text-(--aia-icon-success)" />
            <span>{plural(synced.length, "voucher")} posted</span>
          </li>
        )}
        {failed.map((bill) => (
          <li key={bill.id} className="flex items-start gap-2 px-3 py-2.5">
            <CircleAlertIcon className="mt-0.5 size-4 shrink-0 text-(--aia-icon-danger)" />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-body-medium-strong">
                {bill.voucherNo} · {vendorName(bill.vendorId)}
              </span>
              <span className="text-body-small text-label">
                Tally has no ledger for this vendor yet.
              </span>
            </span>
          </li>
        ))}
      </ul>
      <DialogFooter>
        <Button onClick={onClose}>Done</Button>
      </DialogFooter>
    </>
  )
}
