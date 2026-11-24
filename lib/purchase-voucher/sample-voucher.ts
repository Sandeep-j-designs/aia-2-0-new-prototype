import type { DefaultValues } from "react-hook-form"

import { emptyItemLine, emptyLedgerLine, type PurchaseVoucher } from "./schema"

// A complete bill the prototype opens with, so the form reads as real work:
// two tankers of crude oil from Gujarat into the Harihar tank farm, with the
// supplier's freight on the same invoice. Inter-state, so 5% IGST throughout.
//
//   Crude sunflower oil  24,000 kg × ₹112.50          = 27,00,000.00
//   Crude palm oil       18,000 kg × ₹96.40 less 0.5% = 17,26,524.00
//   Freight inward (billed by supplier, taxed as goods) =    38,500.00
//   Sub total 44,65,024.00 · IGST 5% 2,23,251.20
//   TDS 194Q 0.1% of 44,65,024.00, to the rupee   =    −4,465.00
//   Round off                                     =        −0.20
//   Grand total (payable to the vendor)           = 46,83,810.00
//
// It is the saved bill PUR/26-27/0418 on the Purchases list.
export const sampleVoucher: DefaultValues<PurchaseVoucher> = {
  mode: "item",
  branchId: "ka",
  voucherTypeId: "purchase",
  voucherNo: "PUR/26-27/0418",
  voucherDate: new Date(2026, 10, 20),
  billDate: new Date(2026, 10, 17),
  dueDate: new Date(2026, 11, 17),
  invoiceNo: "GARL/26-27/07215",
  costCentreByClass: false,
  costCentreId: "harihar-plant",
  vendorId: "gokul-agro",
  vendorCostCentreId: "",
  billingAddressId: "gokul-gandhidham",
  gstTreatment: "regular",
  gstin: "24AAFCG3817M1ZH",
  sourceState: "24",
  destinationState: "29",
  purchaseLedgerId: "raw-materials",
  items: [
    {
      ...emptyItemLine,
      description: "Tanker GJ 12 BW 4471",
      itemId: "crude-sunflower",
      hsn: "1512",
      gstRate: "5",
      costCentreId: "harihar-plant",
      godownId: "harihar-tank-farm",
      qty: "24000",
      rate: "112.50",
      amount: "2700000.00",
    },
    {
      ...emptyItemLine,
      description: "Tanker GJ 12 CA 0937",
      itemId: "crude-palm",
      hsn: "1511",
      gstRate: "5",
      costCentreId: "harihar-plant",
      godownId: "harihar-tank-farm",
      qty: "18000",
      rate: "96.40",
      discount: "0.5",
      amount: "1726524.00",
    },
  ],
  ledgers: [
    {
      ...emptyLedgerLine,
      description: "Gandhidham to Harihar, 2 tankers",
      ledgerId: "freight-inward",
      hsn: "996511",
      gstRate: "5",
      costCentreId: "harihar-plant",
      amount: "38500.00",
    },
  ],
  narration:
    "Crude sunflower and palm oil received at Harihar tank farm against PO SOR/PO/26-27/112. Supplier's freight billed on the same invoice.",
  rcm: false,
  // 194Q: the vendor's sales to us crossed ₹50 lakh earlier this year.
  gstLines: [
    {
      key: "igst-5",
      ledgerId: "input-igst",
      rate: "5",
      amount: "223251.20",
      edited: false,
      itcEligible: true,
      itcLedgerId: "itc-to-cost",
      rcmLedgerId: "rcm-igst",
    },
  ],
  withholdings: [
    {
      kind: "tds",
      sectionId: "194Q",
      label: "",
      amount: "4465.00",
      edited: false,
    },
  ],
  adjustments: [{ ledgerId: "round-off", amount: "-0.20", edited: false }],
  additional: {},
}
