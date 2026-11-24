import type { DefaultValues } from "react-hook-form"
import { z } from "zod"

import {
  emptyItemLine,
  emptyLedgerLine,
  isBlankItemLine,
  isBlankLedgerLine,
  itemLineSchema,
  ledgerLineSchema,
  needsGstin,
} from "@/lib/purchase-voucher/schema"

const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/

// A purchase order shares the bill's line shapes (`items`, `ledgers`) and
// vendor fields, so the voucher form's line tables, address field and GST
// dialog work on it unchanged. It has no ledger impact: no purchase ledger,
// GST ledgers, TDS or adjustments (Tally: "does not affect the books").

export const paymentTerms = [
  { value: "advance", label: "Advance", days: 0 },
  { value: "net-15", label: "Net 15 days", days: 15 },
  { value: "net-30", label: "Net 30 days", days: 30 },
  { value: "net-45", label: "Net 45 days", days: 45 },
  { value: "net-60", label: "Net 60 days", days: 60 },
  { value: "net-90", label: "Net 90 days", days: 90 },
]

export const purchaseOrderSchema = z
  .object({
    /** Always item: a PO orders goods; charges go in `ledgers`. */
    mode: z.literal("item"),
    branchId: z.string().min(1, "Select the GST registration"),
    poNo: z.string().trim().min(1, "Enter the PO number"),
    poDate: z.date({ error: "Select the PO date" }),
    expectedDate: z.date({ error: "Select the expected delivery date" }),
    paymentTermsId: z.string().min(1, "Select the payment terms"),
    /** The vendor's quotation this order accepts. */
    quoteRef: z.string(),
    /** Where the goods are to be delivered. */
    deliverToId: z.string().min(1, "Select where to deliver"),
    vendorId: z.string().min(1, "Select the vendor"),
    billingAddressId: z.string(),
    gstTreatment: z.string().min(1, "Select the GST treatment"),
    gstin: z.string().trim().toUpperCase(),
    sourceState: z.string().min(1, "Select the source of supply"),
    destinationState: z.string().min(1, "Select the destination of supply"),
    items: z.array(itemLineSchema),
    ledgers: z.array(ledgerLineSchema),
    notes: z.string(),
    terms: z.string(),
  })
  .superRefine(
    (order, ctx) => {
      const issue = (path: (string | number)[], message: string) =>
        ctx.addIssue({ code: "custom", path, message })

      if (needsGstin(order.gstTreatment) && !order.gstin)
        issue(["gstin"], "Enter the GSTIN")
      else if (order.gstin && !GSTIN.test(order.gstin))
        issue(["gstin"], "A GSTIN is 15 characters, e.g. 29AAACB2914P1ZF")

      if (
        order.expectedDate &&
        order.poDate &&
        order.expectedDate < order.poDate
      )
        issue(["expectedDate"], "Delivery can't be before the PO date")

      const items = order.items.filter((line) => !isBlankItemLine(line))
      if (items.length === 0) issue(["items"], "Add a line item")
      order.items.forEach((line, index) => {
        if (isBlankItemLine(line) && items.length > 0) return
        if (!line.itemId) issue(["items", index, "itemId"], "Select an item")
        if (!(Number(line.qty) > 0))
          issue(["items", index, "qty"], "Enter the quantity")
        if (!(Number(line.amount) > 0))
          issue(["items", index, "amount"], "Enter the amount")
      })

      order.ledgers.forEach((line, index) => {
        if (isBlankLedgerLine(line)) return
        if (!line.ledgerId)
          issue(["ledgers", index, "ledgerId"], "Select a ledger")
        if (!(Number(line.amount) > 0))
          issue(["ledgers", index, "amount"], "Enter the amount")
      })
    },
    // Every error shows on the first try, not once the header passes.
    { when: () => true }
  )

export type PurchaseOrderForm = z.infer<typeof purchaseOrderSchema>

export const emptyPurchaseOrder: DefaultValues<PurchaseOrderForm> = {
  mode: "item",
  branchId: "",
  poNo: "",
  paymentTermsId: "",
  quoteRef: "",
  deliverToId: "",
  vendorId: "",
  billingAddressId: "",
  gstTreatment: "",
  gstin: "",
  sourceState: "",
  destinationState: "",
  items: [emptyItemLine],
  ledgers: [emptyLedgerLine],
  notes: "",
  terms: "",
}

/** The lines worth keeping: blank rows the form started with are dropped. */
export function withoutBlankLines(order: PurchaseOrderForm): PurchaseOrderForm {
  return {
    ...order,
    items: order.items.filter((line) => !isBlankItemLine(line)),
    ledgers: order.ledgers.filter((line) => !isBlankLedgerLine(line)),
  }
}
