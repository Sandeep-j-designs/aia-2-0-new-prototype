// Sample masters for the prototype. Replace with the masters API; the shapes
// are what the form reads.

import { findOption, type Option } from "@/lib/options"
import { countries, states } from "@/lib/states"

export type GstTreatment =
  "regular" | "composition" | "unregistered" | "sez" | "overseas"

export type Vendor = Option & {
  /** The TDS section this vendor's bills fall under, if any. */
  tdsSection?: string
  gstin: string
  gstTreatment: GstTreatment
  stateCode: string
  /** Where the vendor bills from; a bill picks one as its billing address. */
  addresses: VendorAddress[]
}
export type VendorAddress = {
  id: string
  line1: string
  line2: string
  line3: string
  /** ISO code, e.g. "IN". */
  country: string
  /** GST state code, e.g. "24". */
  state: string
  city: string
  pincode: string
}
export type Branch = Option & { stateCode: string }
export type Item = Option & { hsn: string; unit: string; gstRate: string }
export type Ledger = Option & { hsn: string; gstRate: string }

export const company = { name: "Shakunthalam Oil and Refineries Pvt Ltd" }

export const gstTreatments: { value: GstTreatment; label: string }[] = [
  { value: "regular", label: "Registered — Regular" },
  { value: "composition", label: "Registered — Composition" },
  { value: "unregistered", label: "Unregistered" },
  { value: "sez", label: "SEZ" },
  { value: "overseas", label: "Overseas" },
]

export const vendors: Vendor[] = [
  {
    value: "gokul-agro",
    tdsSection: "194Q",
    label: "Gokul Agro Resources Ltd",
    description: "24AAFCG3817M1ZH",
    gstin: "24AAFCG3817M1ZH",
    gstTreatment: "regular",
    stateCode: "24",
    addresses: [
      {
        id: "gokul-gandhidham",
        line1: "Plot 64, Sector 9",
        line2: "",
        line3: "",
        country: "IN",
        state: "24",
        city: "Gandhidham",
        pincode: "370201",
      },
      {
        id: "gokul-ahmedabad",
        line1: "801, Shapath Hexa",
        line2: "S G Highway, Sola",
        line3: "",
        country: "IN",
        state: "24",
        city: "Ahmedabad",
        pincode: "380060",
      },
    ],
  },
  {
    value: "ashapura-perfoclay",
    tdsSection: "194Q",
    label: "Ashapura Perfoclay Ltd",
    description: "24AAECA6152K1ZQ",
    gstin: "24AAECA6152K1ZQ",
    gstTreatment: "regular",
    stateCode: "24",
    addresses: [
      {
        id: "ashapura-kukma",
        line1: "Bhuj–Mundra Road",
        line2: "Kukma",
        line3: "",
        country: "IN",
        state: "24",
        city: "Bhuj",
        pincode: "370105",
      },
    ],
  },
  {
    value: "time-technoplast",
    tdsSection: "194Q",
    label: "Time Technoplast Ltd",
    description: "27AAACT2974F1ZA",
    gstin: "27AAACT2974F1ZA",
    gstTreatment: "regular",
    stateCode: "27",
    addresses: [
      {
        id: "time-tarapur",
        line1: "Plot 55, MIDC Tarapur",
        line2: "",
        line3: "",
        country: "IN",
        state: "27",
        city: "Boisar",
        pincode: "401506",
      },
      {
        id: "time-andheri",
        line1: "55, Corporate Avenue",
        line2: "Saki Vihar Road, Andheri East",
        line3: "",
        country: "IN",
        state: "27",
        city: "Mumbai",
        pincode: "400072",
      },
    ],
  },
  {
    value: "tcpl-packaging",
    tdsSection: "194Q",
    label: "TCPL Packaging Ltd",
    description: "26AAACT8129B1ZL",
    gstin: "26AAACT8129B1ZL",
    gstTreatment: "regular",
    stateCode: "26",
    addresses: [
      {
        id: "tcpl-masat",
        line1: "Survey 140",
        line2: "Masat Industrial Estate",
        line3: "",
        country: "IN",
        state: "26",
        city: "Silvassa",
        pincode: "396230",
      },
    ],
  },
  {
    value: "linde-india",
    tdsSection: "194Q",
    label: "Linde India Ltd",
    description: "29AAACL0612H1ZV",
    gstin: "29AAACL0612H1ZV",
    gstTreatment: "regular",
    stateCode: "29",
    addresses: [
      {
        id: "linde-toranagallu",
        line1: "Sy No 101",
        line2: "Toranagallu",
        line3: "",
        country: "IN",
        state: "29",
        city: "Ballari",
        pincode: "583123",
      },
    ],
  },
  {
    value: "vrl-logistics",
    tdsSection: "194C",
    label: "VRL Logistics Ltd",
    description: "29AAACV8253D1Z8",
    gstin: "29AAACV8253D1Z8",
    gstTreatment: "regular",
    stateCode: "29",
    addresses: [
      {
        id: "vrl-hubballi",
        line1: "Giriraj Annexe",
        line2: "Circuit House Road",
        line3: "",
        country: "IN",
        state: "29",
        city: "Hubballi",
        pincode: "580029",
      },
    ],
  },
  {
    value: "blue-dart",
    tdsSection: "194C",
    label: "Blue Dart Express Ltd",
    description: "29AAACB8126L1ZF",
    gstin: "29AAACB8126L1ZF",
    gstTreatment: "regular",
    stateCode: "29",
    addresses: [
      {
        id: "bluedart-peenya",
        line1: "Peenya Industrial Area",
        line2: "Phase II",
        line3: "",
        country: "IN",
        state: "29",
        city: "Bengaluru",
        pincode: "560058",
      },
    ],
  },
  {
    value: "kirloskar",
    tdsSection: "194C",
    label: "Kirloskar Brothers Ltd",
    description: "27AAACK0715M1ZL",
    gstin: "27AAACK0715M1ZL",
    gstTreatment: "regular",
    stateCode: "27",
    addresses: [
      {
        id: "kirloskar-pune",
        line1: "Udyog Bhavan",
        line2: "Tilak Road",
        line3: "",
        country: "IN",
        state: "27",
        city: "Pune",
        pincode: "411002",
      },
    ],
  },
  {
    value: "ravi-transport",
    tdsSection: "194C",
    label: "Ravi Transport",
    description: "Unregistered",
    gstin: "",
    gstTreatment: "unregistered",
    stateCode: "29",
    addresses: [
      {
        id: "ravi-davanagere",
        line1: "APMC Yard",
        line2: "",
        line3: "",
        country: "IN",
        state: "29",
        city: "Davanagere",
        pincode: "577006",
      },
    ],
  },
]

export const branches: Branch[] = [
  {
    value: "ka",
    label: `${company.name} — Karnataka (29)`,
    description: "29AAECS4821K1Z2",
    stateCode: "29",
  },
  {
    value: "mh",
    label: `${company.name} — Maharashtra (27)`,
    description: "27AAECS4821K1Z6",
    stateCode: "27",
  },
]

export const voucherTypes: Option[] = [
  { value: "purchase", label: "Purchase" },
  { value: "purchase-import", label: "Purchase — Import" },
  { value: "purchase-rcm", label: "Purchase — Reverse charge" },
]

export const purchaseLedgers: Option[] = [
  { value: "raw-materials", label: "Purchase — Raw materials" },
  { value: "packing-materials", label: "Purchase — Packing materials" },
  { value: "consumables", label: "Purchase — Consumables" },
]

export const costCentres: Option[] = [
  { value: "harihar-plant", label: "Harihar plant" },
  { value: "davanagere-office", label: "Davanagere office" },
  { value: "bengaluru-sales", label: "Bengaluru sales" },
]

export const costCentreClasses: Option[] = [
  { value: "plant-and-office", label: "Plant and office" },
  { value: "sales-regions", label: "Sales regions" },
]

export const godowns: Option[] = [
  { value: "harihar-main", label: "Harihar main godown" },
  { value: "harihar-tank-farm", label: "Harihar tank farm" },
  { value: "bengaluru-depot", label: "Bengaluru depot" },
]

export const items: Item[] = [
  {
    value: "crude-sunflower",
    label: "Crude sunflower oil",
    description: "HSN 1512",
    hsn: "1512",
    unit: "kg",
    gstRate: "5",
  },
  {
    value: "crude-palm",
    label: "Crude palm oil",
    description: "HSN 1511",
    hsn: "1511",
    unit: "kg",
    gstRate: "5",
  },
  {
    value: "bleaching-earth",
    label: "Bleaching earth",
    description: "HSN 2508",
    hsn: "2508",
    unit: "kg",
    gstRate: "18",
  },
  {
    value: "hdpe-jerry-can",
    label: "HDPE jerry can, 15 L",
    description: "HSN 3923",
    hsn: "3923",
    unit: "nos",
    gstRate: "18",
  },
  {
    value: "hdpe-cap",
    label: "HDPE cap, 38 mm",
    description: "HSN 3923",
    hsn: "3923",
    unit: "nos",
    gstRate: "18",
  },
  {
    value: "corrugated-box",
    label: "Corrugated box, 5-ply",
    description: "HSN 4819",
    hsn: "4819",
    unit: "nos",
    gstRate: "18",
  },
  {
    value: "nitrogen-cylinder",
    label: "Nitrogen gas cylinder",
    description: "HSN 2804",
    hsn: "2804",
    unit: "nos",
    gstRate: "18",
  },
]

export const ledgers: Ledger[] = [
  {
    value: "freight-inward",
    label: "Freight inward",
    description: "SAC 996511",
    hsn: "996511",
    gstRate: "5",
  },
  {
    value: "loading-unloading",
    label: "Loading and unloading",
    description: "SAC 996719",
    hsn: "996719",
    gstRate: "18",
  },
  {
    value: "repairs",
    label: "Repairs and maintenance",
    description: "SAC 998719",
    hsn: "998719",
    gstRate: "18",
  },
  {
    value: "professional-fees",
    label: "Professional fees",
    description: "SAC 998221",
    hsn: "998221",
    gstRate: "18",
  },
  {
    value: "rent",
    label: "Rent — godown",
    description: "SAC 997212",
    hsn: "997212",
    gstRate: "18",
  },
]

export const gstRates: Option[] = ["0", "5", "18", "40"].map((rate) => ({
  value: rate,
  label: `${rate}%`,
}))

export const taxabilities: Option[] = [
  { value: "taxable", label: "Taxable" },
  { value: "exempt", label: "Exempt" },
  { value: "nil-rated", label: "Nil rated" },
  { value: "non-gst", label: "Non-GST" },
]

// Tally's account groups, offered under "Under" when creating a master.
export const ledgerGroups: Option[] = [
  "Capital Account",
  "Current Liabilities",
  "Duties & Taxes",
  "Provisions",
  "Sundry Creditors",
  "Fixed Assets",
  "Current Assets",
  "Sundry Debtors",
  "Purchase Accounts",
  "Direct Expenses",
  "Indirect Expenses",
  "Direct Income",
  "Indirect Income",
].map((group) => ({ value: group, label: group }))

export const ledgerTypes: Option[] = [
  { value: "not-applicable", label: "Not Applicable" },
  { value: "discount", label: "Discount" },
  { value: "invoice-rounding", label: "Invoice Rounding" },
]

export const gstApplicabilities: Option[] = [
  { value: "applicable", label: "Applicable" },
  { value: "not-applicable", label: "Not Applicable" },
]

export type Deductee = "individual" | "firm" | "company"

/** TDS the buyer deducts; the rate depends on who the vendor is. */
export type TdsSection = Option & { rate: Record<Deductee, number> }

export const tdsSections: TdsSection[] = [
  {
    value: "194C",
    label: "194C — Contractors",
    rate: { individual: 1, firm: 2, company: 2 },
  },
  {
    value: "194J-prof",
    label: "194J — Professional fees",
    rate: { individual: 10, firm: 10, company: 10 },
  },
  {
    value: "194J-tech",
    label: "194J — Technical services",
    rate: { individual: 2, firm: 2, company: 2 },
  },
  {
    value: "194H",
    label: "194H — Commission",
    rate: { individual: 2, firm: 2, company: 2 },
  },
  {
    value: "194I-bld",
    label: "194I — Rent, premises",
    rate: { individual: 10, firm: 10, company: 10 },
  },
  {
    value: "194I-pm",
    label: "194I — Rent, plant and machinery",
    rate: { individual: 2, firm: 2, company: 2 },
  },
  {
    value: "194Q",
    label: "194Q — Purchase of goods",
    rate: { individual: 0.1, firm: 0.1, company: 0.1 },
  },
]

/** TCS the vendor collects on top of the bill, at a flat rate. */
export type TcsSection = Option & { rate: number }

export const tcsSections: TcsSection[] = [
  { value: "206C1-scrap", label: "206C(1) — Scrap", rate: 1 },
  {
    value: "206C1-minerals",
    label: "206C(1) — Coal, lignite, iron ore",
    rate: 1,
  },
  { value: "206C1-timber", label: "206C(1) — Timber, forest lease", rate: 2.5 },
  { value: "206C1F", label: "206C(1F) — Motor vehicle over ₹10 lakh", rate: 1 },
]

export type GstTax = "igst" | "cgst" | "sgst"

/** Input tax ledgers a GST line posts to. */
export const gstLedgers: (Option & { tax: GstTax })[] = [
  { value: "input-igst", label: "Input IGST", tax: "igst" },
  {
    value: "input-igst-capital",
    label: "Input IGST — Capital goods",
    tax: "igst",
  },
  { value: "input-cgst", label: "Input CGST", tax: "cgst" },
  {
    value: "input-cgst-capital",
    label: "Input CGST — Capital goods",
    tax: "cgst",
  },
  { value: "input-sgst", label: "Input SGST", tax: "sgst" },
  {
    value: "input-sgst-capital",
    label: "Input SGST — Capital goods",
    tax: "sgst",
  },
]

/** Under reverse charge the buyer owes the tax: the liability side. */
export const rcmLedgers: (Option & { tax: GstTax })[] = [
  { value: "rcm-igst", label: "IGST payable (RCM)", tax: "igst" },
  {
    value: "rcm-igst-import",
    label: "IGST payable — Import of services",
    tax: "igst",
  },
  { value: "rcm-cgst", label: "CGST payable (RCM)", tax: "cgst" },
  { value: "rcm-sgst", label: "SGST payable (RCM)", tax: "sgst" },
]

/** Where GST goes when its credit can't be claimed. */
export const ineligibleItcLedgers: Option[] = [
  { value: "itc-to-cost", label: "Add to purchase cost" },
  { value: "itc-expensed", label: "Ineligible ITC (expense)" },
  { value: "itc-blocked", label: "Blocked credit, sec 17(5)" },
]

export const adjustmentLedgers: Option[] = [
  { value: "round-off", label: "Round off" },
  { value: "discount-received", label: "Discount received" },
  { value: "rate-difference", label: "Rate difference" },
  { value: "other-charges", label: "Other charges" },
]

/**
 * The fourth letter of a PAN is the holder's status: P (person) and H (HUF)
 * deduct at the individual rate, F at the firm rate, the rest as companies.
 * A vendor without a GSTIN is taken as an individual.
 */
export function deducteeOf(gstin: string): Deductee {
  const status = gstin.charAt(5)
  if (!status || status === "P" || status === "H") return "individual"
  return status === "F" ? "firm" : "company"
}

export const tdsNatures: Option[] = [
  { value: "none", label: "No TDS" },
  { value: "194C", label: "194C — Contractors" },
  { value: "194J", label: "194J — Professional fees" },
  { value: "194I", label: "194I — Rent" },
  { value: "194Q", label: "194Q — Purchase of goods" },
]

// Tally stock groups and units, offered when creating an item master.
export const stockGroups: Option[] = [
  "Primary",
  "Raw Materials",
  "Packing Materials",
  "Finished Goods",
  "Stores & Spares",
  "Services",
].map((group) => ({ value: group, label: group }))

export const units: Option[] = [
  { value: "kg", label: "kg — Kilograms" },
  { value: "ltr", label: "ltr — Litres" },
  { value: "mt", label: "mt — Metric tonnes" },
  { value: "nos", label: "nos — Numbers" },
  { value: "box", label: "box — Boxes" },
  { value: "hrs", label: "hrs — Hours" },
]

/** One line, as it prints on a bill: lines, city, state and pincode. */
export function formatAddress(address: VendorAddress) {
  // State options read "(GJ) Gujarat"; a printed address wants the name.
  const state = findOption(states, address.state)?.label.replace(
    /^\(\w+\)\s*/,
    ""
  )
  const country =
    address.country === "IN"
      ? ""
      : findOption(countries, address.country)?.label
  const place = [state, address.pincode].filter(Boolean).join(" ")
  return [
    address.line1,
    address.line2,
    address.line3,
    address.city,
    place,
    country,
  ]
    .filter(Boolean)
    .join(", ")
}
