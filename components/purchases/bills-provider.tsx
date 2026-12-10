"use client"

import * as React from "react"

import {
  CURRENT_USER,
  nextVoucherNumber,
  readUploadedBill,
  seedPurchaseBills,
  voucherTotal,
  type BillFile,
  type PurchaseBill,
} from "@/lib/purchases/bills"
import { type PurchaseVoucher } from "@/lib/purchase-voucher/schema"

/** How long the prototype pretends each step takes. */
const READ_MS = 2600
const SYNC_MS = 1800

type SyncResult = { synced: PurchaseBill[]; failed: PurchaseBill[] }

type Bills = {
  bills: PurchaseBill[]
  get: (id: string) => PurchaseBill | undefined
  /** Posts a reviewed (or edited) bill with the voucher as entered. */
  approve: (id: string, voucher: PurchaseVoucher) => void
  /** A voucher typed in from scratch: approved on save, no document. */
  create: (voucher: PurchaseVoucher) => PurchaseBill
  update: (id: string, patch: Partial<PurchaseBill>) => void
  remove: (ids: string[]) => void
  upload: (files: BillFile[]) => PurchaseBill[]
  /** Voucher Desk: a document read again as a bill; waits in review. */
  add: (bill: PurchaseBill) => void
  retry: (id: string) => void
  /** Resolves when Tally has answered for every bill. */
  sync: (ids: string[]) => Promise<SyncResult>
}

const BillsContext = React.createContext<Bills | null>(null)

// DEV: replace the in-memory list with the bills API; each action is one call.
export function BillsProvider({ children }: { children: React.ReactNode }) {
  const [bills, setBills] = React.useState(seedPurchaseBills)
  // Timers read the latest list, not the one they were set up with.
  const billsRef = React.useRef(bills)
  React.useEffect(() => {
    billsRef.current = bills
  }, [bills])
  const uploads = React.useRef(0)

  const patch = React.useCallback(
    (ids: string[], change: (bill: PurchaseBill) => Partial<PurchaseBill>) =>
      setBills((list) =>
        list.map((bill) =>
          ids.includes(bill.id) ? { ...bill, ...change(bill) } : bill
        )
      ),
    []
  )

  const value = React.useMemo<Bills>(() => {
    const edited = () => ({
      lastEditedBy: CURRENT_USER,
      lastEditedAt: new Date(),
    })
    const fromVoucher = (voucher: PurchaseVoucher) => ({
      voucherNo: voucher.voucherNo,
      invoiceNo: voucher.invoiceNo,
      vendorId: voucher.vendorId,
      voucherDate: voucher.voucherDate,
      billDate: voucher.billDate,
      dueDate: voucher.dueDate,
      amount: voucherTotal(voucher),
      voucher,
    })

    return {
      bills,
      get: (id) => bills.find((bill) => bill.id === id),
      approve: (id, voucher) =>
        patch([id], (bill) => ({
          ...fromVoucher(voucher),
          ...edited(),
          status: "approved",
          duplicateOf: undefined,
          // A posted voucher that changes has to go to Tally again.
          syncStatus:
            bill.status === "approved" ? "not-synced" : bill.syncStatus,
          syncError: undefined,
        })),
      create: (voucher) => {
        const bill: PurchaseBill = {
          id: `manual-${Date.now()}`,
          status: "approved",
          source: "manual",
          paymentStatus: "unpaid",
          attachments: 0,
          syncStatus: "not-synced",
          receivedAt: new Date(),
          ...edited(),
          ...fromVoucher(voucher),
        }
        setBills((list) => [bill, ...list])
        return bill
      },
      update: (id, change) =>
        patch([id], (bill) => ({
          ...change,
          ...edited(),
          syncStatus:
            bill.syncStatus === "synced" ? "not-synced" : bill.syncStatus,
        })),
      remove: (ids) => patch(ids, () => ({ status: "deleted" })),
      upload: (files) => {
        let number = nextVoucherNumber(billsRef.current)
        const added = files.map((file) => {
          const read = readUploadedBill(file, number++, uploads.current++)
          return {
            ...read,
            id: `upload-${Date.now()}-${read.voucherNo.slice(-4)}`,
            status: "extracting" as const,
          }
        })
        setBills((list) => [...added, ...list])
        added.forEach((bill, index) =>
          window.setTimeout(
            () => patch([bill.id], () => ({ status: "review" })),
            READ_MS + index * 900
          )
        )
        return added
      },
      add: (bill) => {
        setBills((list) => [{ ...bill, status: "extracting" }, ...list])
        window.setTimeout(
          () => patch([bill.id], () => ({ status: "review" })),
          READ_MS
        )
      },
      retry: (id) => {
        patch([id], () => ({ status: "extracting" }))
        window.setTimeout(() => {
          const bill = billsRef.current.find((b) => b.id === id)
          if (!bill?.file) return
          const read = readUploadedBill(
            bill.file,
            Number(bill.voucherNo.slice(-4)) ||
              nextVoucherNumber(billsRef.current),
            uploads.current++
          )
          patch([id], () => ({ ...read, id, status: "review" }))
        }, READ_MS)
      },
      sync: (ids) => {
        patch(ids, () => ({ syncStatus: "syncing", syncError: undefined }))
        return new Promise((resolve) =>
          window.setTimeout(() => {
            const picked = billsRef.current.filter((b) => ids.includes(b.id))
            // Tally has no ledger for the unregistered transporter yet.
            const fails = (bill: PurchaseBill) =>
              bill.vendorId === "ravi-transport"
            const failed = picked.filter(fails)
            const synced = picked.filter((bill) => !fails(bill))
            patch(
              synced.map((b) => b.id),
              () => ({ syncStatus: "synced" })
            )
            patch(
              failed.map((b) => b.id),
              () => ({
                syncStatus: "failed",
                syncError:
                  "Tally has no ledger for Ravi Transport. Create it in Tally, then sync again.",
              })
            )
            resolve({ synced, failed })
          }, SYNC_MS)
        )
      },
    }
  }, [bills, patch])

  return <BillsContext value={value}>{children}</BillsContext>
}

export function useBills() {
  const bills = React.use(BillsContext)
  if (!bills) throw new Error("useBills needs a BillsProvider")
  return bills
}
