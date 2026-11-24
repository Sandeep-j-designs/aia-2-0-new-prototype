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

// A sales order is the purchase order's mirror: the same line shapes
// (`items`, `ledgers`) and party fields, so the voucher form's line tables,
// address field and GST dialog work on it unchanged. It has no ledger impact:
// no sales ledger, GST ledgers or TCS (product rule: orders never post or
// carry GST; Tally: "does not affect the books").

export { paymentTerms } from "@/lib/purchase-orders/schema"

export const salesOrderSchema = z
  .object({
    /** Always item: an SO promises goods; charges go in `ledgers`. */
    mode: z.literal("item"),
    branchId: z.string().min(1, "Select the GST registration"),
    soNo: z.string().trim().min(1, "Enter the SO number"),
    soDate: z.date({ error: "Select the SO date" }),
    /** The date promised to the customer for dispatch. */
    expectedDate: z.date({ error: "Select the ship-by date" }),
    paymentTermsId: z.string().min(1, "Select the payment terms"),
    /** The customer's own PO number; it prints on the invoice. */
    customerPoRef: z.string(),
    /** The godown the goods leave from. */
    dispatchFromId: z.string().min(1, "Select where to dispatch from"),
    customerId: z.string().min(1, "Select the customer"),
    billingAddressId: z.string(),
    gstTreatment: z.string().min(1, "Select the GST treatment"),
    gstin: z.string().trim().toUpperCase(),
    /** Our branch's state. */
    sourceState: z.string().min(1, "Select the source of supply"),
    /** Place of supply: where the customer takes the goods. */
    destinationState: z.string().min(1, "Select the place of supply"),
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
        order.soDate &&
        order.expectedDate < order.soDate
      )
        issue(["expectedDate"], "Ship-by can't be before the SO date")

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

export type SalesOrderForm = z.infer<typeof salesOrderSchema>

export const emptySalesOrder: DefaultValues<SalesOrderForm> = {
  mode: "item",
  branchId: "",
  soNo: "",
  paymentTermsId: "",
  customerPoRef: "",
  dispatchFromId: "",
  customerId: "",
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
export function withoutBlankLines(order: SalesOrderForm): SalesOrderForm {
  return {
    ...order,
    items: order.items.filter((line) => !isBlankItemLine(line)),
    ledgers: order.ledgers.filter((line) => !isBlankLedgerLine(line)),
  }
}
