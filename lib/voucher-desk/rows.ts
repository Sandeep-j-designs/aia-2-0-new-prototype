// One row per document in Voucher Desk, whichever store it lives in: bills
// from the bills store, orders from the desk's own. The list, its tabs and
// the review pager all read these.

import { branches } from "@/lib/purchase-voucher/masters"
import { vendorName, type PurchaseBill } from "@/lib/purchases/bills"
import type { PurchaseOrder } from "@/lib/purchase-orders/orders"
import { customerName, type SalesOrder } from "@/lib/sales-orders/orders"
import {
  incomingAmount,
  incomingDuplicate,
  incomingParty,
  KIND_MODULE,
  type DeskKind,
  type IncomingOrder,
} from "./documents"

/** Reading: still being read. Ready: read, waiting for review. */
export type DeskState =
  "reading" | "ready" | "duplicate" | "failed" | "approved"

export type DeskTab = "all" | "review" | "approved" | "duplicate"

export const DESK_TABS: { value: DeskTab; label: string }[] = [
  { value: "all", label: "All" },
  { value: "review", label: "Need review" },
  { value: "approved", label: "Approved" },
  { value: "duplicate", label: "Duplicate" },
]

export type DeskSource = "upload" | "email" | "whatsapp"

export type DeskRow = {
  /** "bill:<id>" or "doc:<id>": unique across both stores. */
  key: string
  kind: DeskKind
  fileName: string
  sizeKb?: number
  party: string
  branchId: string
  amount?: number
  state: DeskState
  source: DeskSource
  sentBy: string
  receivedAt: Date
  /** Where the row opens: the review screen, or the record once approved. */
  href: string
  /** What it became, once approved. */
  record?: { no: string; href: string; module: string }
  /** The record it repeats, while held as a duplicate. */
  duplicate?: { no: string; href: string; module: string }
}

export const inDeskTab = (tab: DeskTab) => (row: DeskRow) => {
  switch (tab) {
    case "all":
      return true
    case "review":
      return ["reading", "ready", "failed"].includes(row.state)
    default:
      return row.state === tab
  }
}

/** Who sent a bill in, for the User column. */
export function billSender(bill: PurchaseBill) {
  if (bill.source === "email") return "Bills inbox"
  if (bill.source === "whatsapp") return "Harihar stores"
  return bill.lastEditedBy
}

const recordHref = (kind: DeskKind, id: string) =>
  kind === "purchase"
    ? `/purchases?id=${id}`
    : kind === "purchase-order"
      ? `/purchase-orders?id=${id}`
      : `/sales-orders?id=${id}`

function billRow(bill: PurchaseBill): DeskRow {
  const state: DeskState =
    bill.status === "extracting"
      ? "reading"
      : bill.status === "failed"
        ? "failed"
        : bill.status === "approved"
          ? "approved"
          : bill.duplicateOf
            ? "duplicate"
            : "ready"
  const duplicateId = bill.duplicateOf?.toLowerCase().replace(/\//g, "-")
  return {
    key: `bill:${bill.id}`,
    kind: "purchase",
    fileName: bill.file?.name ?? bill.voucherNo,
    sizeKb: bill.file?.sizeKb,
    party:
      state === "reading" || state === "failed"
        ? ""
        : vendorName(bill.vendorId) || (bill.voucher.newVendor?.name ?? ""),
    branchId: (bill.voucher.branchId as string) ?? "ka",
    amount: state === "reading" || state === "failed" ? undefined : bill.amount,
    state,
    source: bill.source === "manual" ? "upload" : bill.source,
    sentBy: billSender(bill),
    receivedAt: bill.receivedAt,
    href:
      state === "approved"
        ? recordHref("purchase", bill.id)
        : `/purchase-vouchers/${bill.id}?from=desk`,
    record:
      state === "approved"
        ? {
            no: bill.voucherNo,
            href: recordHref("purchase", bill.id),
            module: "Purchases",
          }
        : undefined,
    duplicate: duplicateId
      ? {
          no: bill.duplicateOf!,
          href: recordHref("purchase", duplicateId),
          module: "Purchases",
        }
      : undefined,
  }
}

function orderRow(
  doc: IncomingOrder,
  orders: PurchaseOrder[],
  salesOrders: SalesOrder[]
): DeskRow {
  const duplicate = incomingDuplicate(doc, orders, salesOrders)
  const state: DeskState =
    doc.status === "extracting"
      ? "reading"
      : doc.status === "approved"
        ? "approved"
        : duplicate
          ? "duplicate"
          : "ready"
  const partyId = incomingParty(doc)
  const party =
    doc.kind === "purchase-order" ? vendorName(partyId) : customerName(partyId)
  return {
    key: `doc:${doc.id}`,
    kind: doc.kind,
    fileName: doc.file.name,
    sizeKb: doc.file.sizeKb,
    party: state === "reading" ? "" : party,
    branchId: ((doc.po?.branchId ?? doc.so?.branchId) as string) ?? "ka",
    amount: state === "reading" ? undefined : incomingAmount(doc),
    state,
    source: doc.source,
    sentBy: doc.sentBy,
    receivedAt: doc.receivedAt,
    href:
      state === "approved" && doc.created
        ? recordHref(doc.kind, doc.created.id)
        : `/inbox/${doc.id}`,
    record: doc.created && {
      no: doc.created.no,
      href: recordHref(doc.kind, doc.created.id),
      module: KIND_MODULE[doc.kind],
    },
    duplicate: duplicate && {
      no: duplicate.no,
      href: recordHref(doc.kind, duplicate.id),
      module: duplicate.module,
    },
  }
}

/** Every document in the desk, newest first. */
export function deskRows(
  bills: PurchaseBill[],
  docs: IncomingOrder[],
  orders: PurchaseOrder[],
  salesOrders: SalesOrder[]
): DeskRow[] {
  return [
    // Typed-in vouchers never came in as documents.
    ...bills
      .filter((bill) => bill.source !== "manual" && bill.status !== "deleted")
      .map(billRow),
    ...docs
      .filter((doc) => doc.status !== "deleted")
      .map((doc) => orderRow(doc, orders, salesOrders)),
  ].sort((a, b) => b.receivedAt.getTime() - a.receivedAt.getTime())
}

/** What Approve & Next walks: everything still to look at, as listed. */
export const deskQueue = (rows: DeskRow[]) =>
  rows.filter((row) => ["ready", "failed", "duplicate"].includes(row.state))

/** The GST registration's short name: the state, not the company again. */
export function branchShort(id: string) {
  const branch = branches.find((b) => b.value === id)
  return branch?.label.split(" — ")[1] ?? "—"
}
