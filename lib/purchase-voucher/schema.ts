import type { DefaultValues } from "react-hook-form"
import { z } from "zod"

/** Character limits for the free-text fields; they wrap every 32 characters. */
export const DESCRIPTION_MAX_LENGTH = 120
export const NARRATION_MAX_LENGTH = 500

const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/

/**
 * A master the document names that isn't in the masters yet, as it was
 * read. The field holding it stays empty until someone creates the master
 * (filled in from this) or picks an existing one; then it's dropped.
 */
export const newMasterSchema = z.object({
  name: z.string(),
  /** Items: the unit the bill counts in. */
  unit: z.string().optional(),
  /** Vendors: the address and pincode printed on the bill. */
  address: z.string().optional(),
  pincode: z.string().optional(),
})

export const itemLineSchema = z.object({
  /**
   * A stable id for the line, so receipt notes and bills can link to it
   * (PO lines today; bill lines once they link). Set by the store on save,
   * never typed. Not RHF's `id`, which useFieldArray keeps for itself.
   */
  lineId: z.string().optional(),
  /**
   * Bills only: the order this line is on. "" = someone marked the line
   * not ordered; undefined = let matching place it.
   */
  orderId: z.string().optional(),
  /** Bills only: the PO line this bill line is linked to ("" = none). */
  orderLineId: z.string().optional(),
  description: z.string().max(DESCRIPTION_MAX_LENGTH),
  itemId: z.string(),
  newItem: newMasterSchema.optional(),
  kind: z.enum(["goods", "service"]),
  hsn: z.string(),
  gstRate: z.string(),
  taxability: z.string(),
  costCentreId: z.string(),
  godownId: z.string(),
  qty: z.string(),
  rate: z.string(),
  discount: z.string(),
  amount: z.string(),
})

export const ledgerLineSchema = z.object({
  description: z.string().max(DESCRIPTION_MAX_LENGTH),
  ledgerId: z.string(),
  newLedger: newMasterSchema.optional(),
  hsn: z.string(),
  gstRate: z.string(),
  taxability: z.string(),
  costCentreId: z.string(),
  amount: z.string(),
})

/**
 * A GST line in the bill's breakup: one per tax and rate, worked out from the
 * lines above until someone types over the amount (`edited`).
 */
export const gstLineSchema = z.object({
  /** "igst-5", "cgst-2.5": which tax and rate the line is for. */
  key: z.string(),
  ledgerId: z.string(),
  rate: z.string(),
  amount: z.string(),
  edited: z.boolean(),
  itcEligible: z.boolean(),
  /** Where the tax goes when ITC is ineligible. */
  itcLedgerId: z.string(),
  /** The liability ledger when reverse charge applies. */
  rcmLedgerId: z.string(),
})

/** A TDS, TCS or other deduction line in the bill's breakup. */
export const withholdingLineSchema = z.object({
  kind: z.enum(["tds", "tcs", "others"]),
  /** TDS/TCS: the section, which sets the rate. */
  sectionId: z.string(),
  /** Others: what the deduction is, e.g. "Retention money". */
  label: z.string(),
  /** TDS/TCS: worked out from the rate until typed over (`edited`). */
  amount: z.string(),
  edited: z.boolean(),
})

export const adjustmentLineSchema = z.object({
  ledgerId: z.string(),
  /** Signed: a negative round off or discount brings the total down. */
  amount: z.string(),
  /** Round off follows the total until someone types over it. */
  edited: z.boolean(),
})

export const purchaseVoucherSchema = z
  .object({
    mode: z.enum(["item", "accounting"]),
    branchId: z.string().min(1, "Select the GST registration"),
    voucherTypeId: z.string().min(1, "Select the voucher type"),
    voucherNo: z.string().trim().min(1, "Enter the voucher number"),
    voucherDate: z.date({ error: "Select the voucher date" }),
    billDate: z.date({ error: "Select the bill date" }),
    dueDate: z.date({ error: "Select the due date" }),
    invoiceNo: z.string().trim().min(1, "Enter the supplier invoice number"),
    /** The PO no. the bill quotes, as read or typed (P2P PRD matching). */
    poNo: z.string(),
    /**
     * The order this bill is linked to, once someone confirms it in review.
     * "" = confirmed as unordered; undefined = not decided yet.
     */
    orderId: z.string().optional(),
    /**
     * Every order the bill is on, once someone picks them. [] = confirmed
     * as unordered; undefined = not decided. Wins over orderId, which
     * stays for single-order callers (Neo).
     */
    orderIds: z.array(z.string()).optional(),
    costCentreByClass: z.boolean(),
    costCentreId: z.string(),
    vendorId: z.string(),
    newVendor: newMasterSchema.optional(),
    vendorCostCentreId: z.string(),
    billingAddressId: z.string(),
    gstTreatment: z.string().min(1, "Select the GST treatment"),
    gstin: z.string().trim().toUpperCase(),
    sourceState: z.string().min(1, "Select the source of supply"),
    destinationState: z.string().min(1, "Select the destination of supply"),
    purchaseLedgerId: z.string(),
    items: z.array(itemLineSchema),
    ledgers: z.array(ledgerLineSchema),
    narration: z.string().max(NARRATION_MAX_LENGTH),
    rcm: z.boolean(),
    gstLines: z.array(gstLineSchema),
    withholdings: z.array(withholdingLineSchema),
    adjustments: z.array(adjustmentLineSchema),
    additional: z.record(z.string(), z.string()),
  })
  .superRefine(
    (voucher, ctx) => {
      const issue = (path: (string | number)[], message: string) =>
        ctx.addIssue({ code: "custom", path, message })
      const positive = (value: string) => Number(value) > 0

      if (!voucher.vendorId)
        issue(
          ["vendorId"],
          voucher.newVendor
            ? "Create this vendor, or pick an existing one"
            : "Select the vendor"
        )

      if (needsGstin(voucher.gstTreatment) && !voucher.gstin)
        issue(["gstin"], "Enter the GSTIN")
      else if (voucher.gstin && !GSTIN.test(voucher.gstin))
        issue(["gstin"], "A GSTIN is 15 characters, e.g. 29AAACB2914P1ZF")

      const items = voucher.items.filter((line) => !isBlankItemLine(line))
      const ledgers = voucher.ledgers.filter((line) => !isBlankLedgerLine(line))

      if (voucher.mode === "item") {
        if (!voucher.purchaseLedgerId)
          issue(["purchaseLedgerId"], "Select the purchase ledger")
        if (items.length === 0) issue(["items"], "Add a line item")
        voucher.items.forEach((line, index) => {
          if (isBlankItemLine(line) && items.length > 0) return
          if (!line.itemId)
            issue(
              ["items", index, "itemId"],
              line.newItem
                ? "Create this item, or pick an existing one"
                : "Select an item"
            )
          if (!positive(line.amount))
            issue(["items", index, "amount"], "Enter the amount")
        })
      } else if (ledgers.length === 0) {
        issue(["ledgers"], "Add a ledger")
      }

      voucher.ledgers.forEach((line, index) => {
        // An untouched ledger row is just the empty one the form starts with.
        if (
          isBlankLedgerLine(line) &&
          (voucher.mode === "item" || ledgers.length > 0)
        )
          return
        if (!line.ledgerId)
          issue(
            ["ledgers", index, "ledgerId"],
            line.newLedger
              ? "Create this ledger, or pick an existing one"
              : "Select a ledger"
          )
        if (!positive(line.amount))
          issue(["ledgers", index, "amount"], "Enter the amount")
      })

      voucher.gstLines.forEach((line, index) => {
        // A blank line someone added and left: nothing to post.
        if (
          line.key.startsWith("manual-") &&
          !line.ledgerId &&
          !Number(line.amount)
        )
          return
        if (!line.ledgerId)
          issue(["gstLines", index, "ledgerId"], "Select the GST ledger")
        if (voucher.rcm && !line.rcmLedgerId)
          issue(["gstLines", index, "rcmLedgerId"], "Select the RCM ledger")
        if (!line.itcEligible && !line.itcLedgerId)
          issue(["gstLines", index, "itcLedgerId"], "Select where it posts")
      })

      voucher.withholdings.forEach((line, index) => {
        if (!line.sectionId && !line.label.trim() && !Number(line.amount))
          return
        if (line.kind !== "others") {
          if (!line.sectionId)
            issue(["withholdings", index, "sectionId"], "Select the section")
          return
        }
        if (!line.label.trim())
          issue(["withholdings", index, "label"], "Name the deduction")
        if (!positive(line.amount))
          issue(["withholdings", index, "amount"], "Enter the amount")
      })

      voucher.adjustments.forEach((line, index) => {
        if (!line.ledgerId && !Number(line.amount)) return
        if (!line.ledgerId)
          issue(["adjustments", index, "ledgerId"], "Select a ledger")
        // A round off of nil is fine: the total was already whole rupees.
        if (line.ledgerId !== "round-off" && !Number(line.amount))
          issue(["adjustments", index, "amount"], "Enter the amount")
      })
    },
    // Run alongside the field checks so every error shows on the first try,
    // not only once the header is valid.
    { when: () => true }
  )

export type PurchaseVoucher = z.infer<typeof purchaseVoucherSchema>
export type ItemLine = z.infer<typeof itemLineSchema>
export type LedgerLine = z.infer<typeof ledgerLineSchema>
export type NewMaster = z.infer<typeof newMasterSchema>
export type GstLine = z.infer<typeof gstLineSchema>
export type WithholdingLine = z.infer<typeof withholdingLineSchema>
export type AdjustmentLine = z.infer<typeof adjustmentLineSchema>

/** Regular, composition and SEZ vendors have a GSTIN; the rest may not. */
export function needsGstin(gstTreatment: string) {
  return ["regular", "composition", "sez"].includes(gstTreatment)
}

export function isBlankItemLine(line: ItemLine) {
  return (
    !line.itemId &&
    !line.newItem &&
    !line.description &&
    !line.qty &&
    !line.amount
  )
}

export function isBlankLedgerLine(line: LedgerLine) {
  return !line.ledgerId && !line.newLedger && !line.description && !line.amount
}

/** Masters the document names that no one has created or picked yet. */
export function countNewMasters(voucher: {
  vendorId?: string
  newVendor?: NewMaster
  items?: Partial<ItemLine>[]
  ledgers?: Partial<LedgerLine>[]
}) {
  const vendor = voucher.newVendor && !voucher.vendorId ? 1 : 0
  const items = (voucher.items ?? []).filter(
    (line) => line.newItem && !line.itemId
  ).length
  const ledgers = (voucher.ledgers ?? []).filter(
    (line) => line.newLedger && !line.ledgerId
  ).length
  return vendor + items + ledgers
}

export const emptyItemLine: ItemLine = {
  description: "",
  itemId: "",
  kind: "goods",
  hsn: "",
  gstRate: "",
  taxability: "taxable",
  costCentreId: "",
  godownId: "",
  qty: "",
  rate: "",
  discount: "",
  amount: "",
}

export const emptyLedgerLine: LedgerLine = {
  description: "",
  ledgerId: "",
  hsn: "",
  gstRate: "",
  taxability: "taxable",
  costCentreId: "",
  amount: "",
}

export const emptyPurchaseVoucher: DefaultValues<PurchaseVoucher> = {
  mode: "item",
  branchId: "",
  voucherTypeId: "",
  voucherNo: "",
  invoiceNo: "",
  poNo: "",
  costCentreByClass: false,
  costCentreId: "",
  vendorId: "",
  vendorCostCentreId: "",
  billingAddressId: "",
  gstTreatment: "",
  gstin: "",
  sourceState: "",
  destinationState: "",
  purchaseLedgerId: "",
  items: [emptyItemLine],
  ledgers: [emptyLedgerLine],
  narration: "",
  rcm: false,
  gstLines: [],
  withholdings: [],
  adjustments: [],
  additional: {},
}
