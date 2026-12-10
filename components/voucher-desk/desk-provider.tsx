"use client"

import * as React from "react"

import {
  CURRENT_USER,
  nextVoucherNumber,
  type BillFile,
} from "@/lib/purchases/bills"
import {
  billFromIncoming,
  classifyUpload,
  readUploadedOrder,
  rereadAs,
  seedIncomingOrders,
  type DeskKind,
  type IncomingOrder,
} from "@/lib/voucher-desk/documents"
import {
  billSender,
  deskQueue,
  deskRows,
  type DeskRow,
} from "@/lib/voucher-desk/rows"
import { useBills } from "@/components/purchases/bills-provider"
import { useOrders } from "@/components/purchase-orders/orders-provider"
import { useSalesOrders } from "@/components/sales-orders/orders-provider"

/** How long the prototype pretends reading a document takes. */
const READ_MS = 2600

type Desk = {
  rows: DeskRow[]
  /** What Approve & Next walks through. */
  queue: DeskRow[]
  getDoc: (id: string) => IncomingOrder | undefined
  /** The order a document became; the row moves to Approved. */
  approveDoc: (id: string, created: { id: string; no: string }) => void
  removeDoc: (id: string) => void
  /** Sorts each file: bills go to Purchases' reader, orders stay here. */
  upload: (files: BillFile[]) => { bills: number; orders: number }
  /**
   * Post as another kind: the document is read again as that, and the
   * returned link opens it there.
   */
  postAs: (key: string, kind: DeskKind) => string
}

const DeskContext = React.createContext<Desk | null>(null)

// DEV: replace the in-memory list with GET /voucher-desk/documents; approve,
// delete, upload and post-as are one call each.
export function DeskProvider({ children }: { children: React.ReactNode }) {
  const bills = useBills()
  const orders = useOrders()
  const salesOrders = useSalesOrders()
  const [docs, setDocs] = React.useState(seedIncomingOrders)
  const uploads = React.useRef(0)

  const patch = React.useCallback(
    (id: string, change: (doc: IncomingOrder) => Partial<IncomingOrder>) =>
      setDocs((list) =>
        list.map((doc) => (doc.id === id ? { ...doc, ...change(doc) } : doc))
      ),
    []
  )
  // Reading takes a moment; then the document waits for review.
  const read = React.useCallback(
    (id: string, delay = READ_MS) =>
      window.setTimeout(() => patch(id, () => ({ status: "review" })), delay),
    [patch]
  )

  const rows = React.useMemo(
    () => deskRows(bills.bills, docs, orders.orders, salesOrders.orders),
    [bills.bills, docs, orders.orders, salesOrders.orders]
  )

  const value = React.useMemo<Desk>(() => {
    // The next PO no. nobody has used, counting POs still in the desk.
    const nextPo = () =>
      1 +
      Math.max(
        0,
        ...[
          ...orders.orders.map((o) => o.poNo),
          ...docs.map((d) => (d.po?.poNo as string) ?? ""),
        ].map((no) => Number(no.split("/").at(-1)) || 0)
      )

    return {
      rows,
      queue: deskQueue(rows),
      getDoc: (id) => docs.find((doc) => doc.id === id),
      approveDoc: (id, created) =>
        patch(id, () => ({
          status: "approved",
          created,
          lastEditedBy: CURRENT_USER,
          lastEditedAt: new Date(),
        })),
      removeDoc: (id) => patch(id, () => ({ status: "deleted" })),
      upload: (files) => {
        const billFiles = files.filter(
          (file) => classifyUpload(file.name) === "purchase"
        )
        if (billFiles.length) bills.upload(billFiles)
        let po = nextPo()
        const added = files.flatMap((file) => {
          const kind = classifyUpload(file.name)
          if (kind === "purchase") return []
          const doc = readUploadedOrder(file, kind, uploads.current++, po)
          if (kind === "purchase-order") po++
          return [{ ...doc, status: "extracting" as const }]
        })
        setDocs((list) => [...added, ...list])
        added.forEach((doc, index) => read(doc.id, READ_MS + index * 900))
        return { bills: billFiles.length, orders: added.length }
      },
      postAs: (key, kind) => {
        const split = key.indexOf(":")
        const store = key.slice(0, split)
        const id = key.slice(split + 1)
        if (store === "bill") {
          const bill = bills.get(id)!
          if (kind === "purchase") return `/purchase-vouchers/${id}?from=desk`
          // The bill leaves Purchases and comes back here as an order.
          bills.remove([id])
          const voucher = bill.voucher
          const base: IncomingOrder = {
            id: `doc-from-${id}`,
            kind: "purchase-order",
            status: "extracting",
            source: bill.source === "manual" ? "upload" : bill.source,
            file: bill.file ?? { name: bill.voucherNo, pages: 1, sizeKb: 0 },
            receivedAt: bill.receivedAt,
            sentBy: billSender(bill),
            reason: "",
            // A bill that was an order to begin with keeps that paper.
            paper: bill.paper ?? { kind: "bill", voucher },
          }
          const doc = rereadAs(base, kind as Exclude<DeskKind, "purchase">, {
            partyId: kind === "purchase-order" ? bill.vendorId : undefined,
            reference: (voucher.poNo as string) ?? "",
            date: bill.billDate,
            lines: (voucher.items ?? []).flatMap((line) =>
              line?.itemId && line.qty && line.rate
                ? [
                    {
                      itemId: line.itemId,
                      qty: Number(line.qty),
                      rate: Number(line.rate),
                    },
                  ]
                : []
            ),
          })
          setDocs((list) => [
            doc,
            ...list.filter((existing) => existing.id !== doc.id),
          ])
          read(doc.id)
          return `/inbox/${doc.id}`
        }
        const doc = docs.find((d) => d.id === id)!
        if (kind === doc.kind) return `/inbox/${id}`
        if (kind === "purchase") {
          // The document leaves the desk's orders and goes to Purchases.
          const bill = billFromIncoming(doc, nextVoucherNumber(bills.bills))
          patch(id, () => ({ status: "deleted" }))
          bills.add(bill)
          return `/purchase-vouchers/${bill.id}?from=desk`
        }
        patch(id, (current) => ({
          ...rereadAs(current, kind, {
            reference: (current.po?.poNo ?? current.so?.customerPoRef) as
              string | undefined,
            date: (current.po?.poDate ?? current.so?.soDate) as
              Date | undefined,
          }),
          status: "extracting",
        }))
        read(id)
        return `/inbox/${id}`
      },
    }
  }, [rows, docs, orders.orders, bills, patch, read])

  return <DeskContext value={value}>{children}</DeskContext>
}

export function useDesk() {
  const desk = React.use(DeskContext)
  if (!desk) throw new Error("useDesk needs a DeskProvider")
  return desk
}
