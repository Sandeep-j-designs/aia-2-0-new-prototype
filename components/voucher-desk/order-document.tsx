"use client"

import * as React from "react"

import type { PurchaseVoucher } from "@/lib/purchase-voucher/schema"
import { paperOf, type IncomingOrder } from "@/lib/voucher-desk/documents"
import {
  DocumentViewer,
  InvoicePage,
} from "@/components/purchases/bill-document"
import { OrderPaper } from "./order-paper"

const STATUS = {
  extracting: { label: "Reading…", tone: "neutral" },
  review: { label: "To review", tone: "information" },
  duplicate: { label: "Duplicate", tone: "warning" },
  approved: { label: "Approved", tone: "success" },
  deleted: { label: "Deleted", tone: "neutral" },
} as const

/**
 * An order as it came in, in the bill review's viewer: the paper it arrived
 * as, even after it's posted as something else. The prototype draws the
 * paper from what was read; DEV: show the uploaded file from the documents
 * endpoint instead.
 */
export function OrderDocument({
  doc,
  duplicate,
}: {
  doc: IncomingOrder
  duplicate?: boolean
}) {
  const paper = paperOf(doc)
  return (
    <DocumentViewer
      name={doc.file.name}
      status={STATUS[duplicate ? "duplicate" : doc.status]}
    >
      {paper.kind === "bill" ? (
        <InvoicePage voucher={paper.voucher as PurchaseVoucher} />
      ) : (
        <OrderPaper paper={paper} />
      )}
    </DocumentViewer>
  )
}
