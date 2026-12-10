"use client"

import * as React from "react"
import { format } from "date-fns"

import { formatINR } from "@/lib/format"
import {
  company,
  formatAddress,
  items as purchaseItems,
  ledgers as purchaseLedgers,
  vendors,
  type Item,
  type Ledger,
  type Vendor,
} from "@/lib/purchase-voucher/masters"
import { paymentTerms } from "@/lib/purchase-orders/schema"
import { customers, salesItems, salesLedgers } from "@/lib/sales-orders/masters"
import type { DocumentPaper } from "@/lib/voucher-desk/paper"

type Line = {
  itemId?: string
  description?: string
  hsn?: string
  qty?: string
  rate?: string
  amount?: string
}

const money = (value: number) => formatINR(value).replace("₹", "")

/**
 * Your PO: your company at the top, the vendor it's addressed to. A
 * customer's PO: the customer at the top, your company as the supplier.
 */
export function OrderPaper({
  paper,
}: {
  paper: Exclude<DocumentPaper, { kind: "bill" }>
}) {
  const ours = paper.kind === "purchase-order"
  const po = paper.kind === "purchase-order" ? paper.po : undefined
  const so = paper.kind === "sales-order" ? paper.so : undefined
  const form = (ours ? po : so) ?? {}
  const partyId = ours ? po?.vendorId : so?.customerId
  const party: Vendor | undefined = (ours ? vendors : customers).find(
    (p) => p.value === partyId
  )
  const itemMasters: Item[] = ours ? purchaseItems : salesItems
  const ledgerMasters: Ledger[] = ours ? purchaseLedgers : salesLedgers
  const date = (ours ? po?.poDate : so?.soDate) as Date | undefined
  const due = form.expectedDate as Date | undefined
  const number = (ours ? po?.poNo : so?.customerPoRef) as string
  const terms = paymentTerms.find((t) => t.value === form.paymentTermsId)
  const items = ((form.items ?? []) as Line[]).filter((l) => l?.itemId)
  const charges = (
    (form.ledgers ?? []) as (Line & { ledgerId?: string })[]
  ).filter((l) => l?.ledgerId)
  const lines = [
    ...items.map((line) => {
      const item = itemMasters.find((i) => i.value === line.itemId)
      return {
        description: item?.label ?? "",
        hsn: line.hsn ?? "",
        qty: line.qty
          ? `${Number(line.qty).toLocaleString("en-IN")} ${item?.unit ?? ""}`
          : "",
        rate: line.rate ? money(Number(line.rate)) : "",
        amount: Number(line.amount) || 0,
      }
    }),
    ...charges.map((line) => ({
      description: [
        ledgerMasters.find((l) => l.value === line.ledgerId)?.label,
        line.description,
      ]
        .filter(Boolean)
        .join(" · "),
      hsn: line.hsn ?? "",
      qty: "",
      rate: "",
      amount: Number(line.amount) || 0,
    })),
  ]
  const total = lines.reduce((sum, line) => sum + line.amount, 0)
  const issuer = ours ? company.name : party?.label
  const addressee = ours ? party?.label : company.name

  return (
    // A party's paper, not app chrome: fixed print colours and a serif face.
    <article className="flex min-h-[842px] flex-col gap-5 bg-white p-10 font-serif text-[11px] leading-snug text-[#1f1f1f]">
      <header className="flex items-start justify-between border-b border-[#d4d4d4] pb-4">
        <div className="flex flex-col gap-1">
          <p className="text-[17px] font-semibold tracking-tight">
            {issuer ?? "—"}
          </p>
          {ours ? (
            <p className="max-w-64 text-[#555]">
              Harihar plant, Davanagere, Karnataka 583279
            </p>
          ) : (
            party?.addresses[0] && (
              <p className="max-w-64 text-[#555]">
                {formatAddress(party.addresses[0])}
              </p>
            )
          )}
          {!ours && party?.gstin && <p>GSTIN: {party.gstin}</p>}
        </div>
        <div className="flex flex-col items-end gap-1 text-right">
          <p className="text-[13px] font-semibold tracking-[0.12em]">
            PURCHASE ORDER
          </p>
          <p>PO no. {number || "—"}</p>
          {date && <p>Date {format(date, "dd/MM/yyyy")}</p>}
          {due && <p>Deliver by {format(due, "dd/MM/yyyy")}</p>}
        </div>
      </header>

      <section className="flex flex-col gap-0.5">
        <p className="text-[9px] tracking-[0.12em] text-[#777]">
          {ours ? "TO (SUPPLIER)" : "SUPPLIER"}
        </p>
        <p className="font-semibold">{addressee ?? "—"}</p>
        {ours && party?.addresses[0] && (
          <p className="max-w-72 text-[#555]">
            {formatAddress(party.addresses[0])}
          </p>
        )}
        {ours && party?.gstin && <p>GSTIN: {party.gstin}</p>}
        {po?.quoteRef && <p>Your quotation: {po.quoteRef}</p>}
      </section>

      <table className="w-full border-collapse">
        <thead>
          <tr className="border-y border-[#1f1f1f] text-left">
            <th className="py-1.5 pr-2 font-semibold">#</th>
            <th className="py-1.5 pr-2 font-semibold">Description</th>
            <th className="py-1.5 pr-2 font-semibold">HSN/SAC</th>
            <th className="py-1.5 pr-2 text-right font-semibold">Qty</th>
            <th className="py-1.5 pr-2 text-right font-semibold">Rate</th>
            <th className="py-1.5 text-right font-semibold">Amount</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((line, index) => (
            <tr key={index} className="border-b border-[#e2e2e2] align-top">
              <td className="py-1.5 pr-2">{index + 1}</td>
              <td className="py-1.5 pr-2">{line.description}</td>
              <td className="py-1.5 pr-2">{line.hsn}</td>
              <td className="py-1.5 pr-2 text-right whitespace-nowrap">
                {line.qty}
              </td>
              <td className="py-1.5 pr-2 text-right">{line.rate}</td>
              <td className="py-1.5 text-right">{money(line.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <dl className="ml-auto grid w-56 grid-cols-[1fr_auto] gap-x-4 gap-y-1">
        <dt className="border-t border-[#1f1f1f] pt-1 font-semibold">
          Order value
        </dt>
        <dd className="border-t border-[#1f1f1f] pt-1 text-right font-semibold">
          ₹{money(total)}
        </dd>
        <dt className="col-span-2 text-[#555]">GST extra as applicable</dt>
      </dl>

      <footer className="mt-auto flex items-end justify-between border-t border-[#d4d4d4] pt-4 text-[#555]">
        <p className="max-w-64">
          {terms ? `Payment: ${terms.label}. ` : ""}Please quote our PO no. on
          the invoice and delivery challan.
        </p>
        <p className="text-right">
          For {issuer}
          <br />
          <br />
          Authorised signatory
        </p>
      </footer>
    </article>
  )
}
