import type { DefaultValues } from "react-hook-form"
import { z } from "zod"

/** The address, PAN and opening balance every master carries. */
export const masterContactSchema = z.object({
  address: z.string(),
  state: z.string(),
  country: z.string(),
  pincode: z.string().regex(/^(\d{6})?$/, "A pincode is 6 digits"),
  mobile: z.string().regex(/^(\d{10})?$/, "A mobile number is 10 digits"),
  email: z.union([z.literal(""), z.email("Enter a valid email")]),
  pan: z
    .string()
    .toUpperCase()
    .regex(
      /^([A-Z]{5}\d{4}[A-Z])?$/,
      "A PAN is 10 characters, e.g. AAACB2914P"
    ),
  openingBalance: z.string(),
  balanceSide: z.enum(["dr", "cr"]),
})

export const vendorMasterSchema = masterContactSchema.extend({
  name: z.string().trim().min(1, "Enter the vendor name"),
  under: z.string().min(1, "Select the group"),
  billByBill: z.boolean(),
  creditDays: z.string().regex(/^\d*$/, "Enter days as a number"),
  gstTreatment: z.string(),
  gstin: z.string().toUpperCase(),
})

export const ledgerMasterSchema = masterContactSchema.extend({
  name: z.string().trim().min(1, "Enter the ledger name"),
  under: z.string().min(1, "Select the group"),
  billByBill: z.boolean(),
  affectsInventory: z.boolean(),
  ledgerType: z.string(),
  dutiesAndTaxes: z.boolean(),
  gstApplicability: z.string().min(1, "Select GST applicability"),
  hsn: z.string(),
  gstRate: z.string(),
  tdsNature: z.string(),
})

/** A stock or service item, as Tally's Stock Item master holds it. */
export const itemMasterSchema = z.object({
  name: z.string().trim().min(1, "Enter the item name"),
  under: z.string().min(1, "Select the stock group"),
  unit: z.string().min(1, "Select the unit"),
  kind: z.enum(["goods", "service"]),
  hsn: z
    .string()
    .regex(/^(\d{4}|\d{6}|\d{8})?$/, "An HSN/SAC is 4, 6 or 8 digits"),
  gstRate: z.string(),
})

export type MasterContact = z.infer<typeof masterContactSchema>
export type VendorMaster = z.infer<typeof vendorMasterSchema>
export type LedgerMaster = z.infer<typeof ledgerMasterSchema>
export type ItemMaster = z.infer<typeof itemMasterSchema>

const emptyAddress = {
  address: "",
  state: "",
  country: "IN",
  pincode: "",
  mobile: "",
  email: "",
  pan: "",
  openingBalance: "",
  balanceSide: "cr",
} as const

export const emptyVendorMaster: DefaultValues<VendorMaster> = {
  name: "",
  under: "Sundry Creditors",
  billByBill: true,
  creditDays: "",
  gstTreatment: "regular",
  gstin: "",
  ...emptyAddress,
}

export const emptyLedgerMaster: DefaultValues<LedgerMaster> = {
  name: "",
  under: "Indirect Expenses",
  billByBill: false,
  affectsInventory: false,
  ledgerType: "not-applicable",
  dutiesAndTaxes: false,
  gstApplicability: "applicable",
  hsn: "",
  gstRate: "18",
  tdsNature: "none",
  ...emptyAddress,
  balanceSide: "dr",
}

export const emptyItemMaster: DefaultValues<ItemMaster> = {
  name: "",
  under: "Raw Materials",
  unit: "",
  kind: "goods",
  hsn: "",
  gstRate: "18",
}
