// Sales-side masters for the prototype: who buys from Shakunthalam, what it
// sells and what it charges on top. A customer has the vendor master's shape,
// so the voucher form's party, address and line parts read it unchanged.
// DEV: replace with the customers / stock items / ledgers masters API.

import type { Item, Ledger, Vendor } from "@/lib/purchase-voucher/masters"

export type Customer = Vendor

/** Made-up GSTINs that pass the checksum; the companies are real buyers. */
export const customers: Customer[] = [
  {
    value: "britannia",
    label: "Britannia Industries Ltd",
    description: "29AADCB2601R1ZG",
    gstin: "29AADCB2601R1ZG",
    gstTreatment: "regular",
    stateCode: "29",
    addresses: [
      {
        id: "britannia-bidadi",
        line1: "Plot 23, Bidadi Industrial Area",
        line2: "Ramanagara Taluk",
        line3: "",
        country: "IN",
        state: "29",
        city: "Bidadi",
        pincode: "562109",
      },
    ],
  },
  {
    value: "itc-foods",
    label: "ITC Ltd — Foods Division",
    description: "29AACCI9083B1ZH",
    gstin: "29AACCI9083B1ZH",
    gstTreatment: "regular",
    stateCode: "29",
    addresses: [
      {
        id: "itc-malur",
        line1: "Plot 4, KIADB Industrial Area",
        line2: "Malur",
        line3: "",
        country: "IN",
        state: "29",
        city: "Kolar",
        pincode: "563130",
      },
    ],
  },
  {
    value: "mtr-foods",
    label: "MTR Foods Pvt Ltd",
    description: "29AAJCM6281S1ZD",
    gstin: "29AAJCM6281S1ZD",
    gstTreatment: "regular",
    stateCode: "29",
    addresses: [
      {
        id: "mtr-bommasandra",
        line1: "No. 1, 2nd Cross, Bommasandra Industrial Area",
        line2: "Hosur Road",
        line3: "",
        country: "IN",
        state: "29",
        city: "Bengaluru",
        pincode: "560099",
      },
    ],
  },
  {
    value: "reliance-retail",
    label: "Reliance Retail Ltd",
    description: "29AAECR6030R1ZS",
    gstin: "29AAECR6030R1ZS",
    gstTreatment: "regular",
    stateCode: "29",
    addresses: [
      {
        id: "reliance-nelamangala",
        line1: "Survey 61, Reliance Fresh DC",
        line2: "Tumkur Road, Nelamangala",
        line3: "",
        country: "IN",
        state: "29",
        city: "Bengaluru",
        pincode: "562123",
      },
    ],
  },
  {
    value: "haldiram",
    label: "Haldiram Foods International Pvt Ltd",
    description: "27AANCH6131R1ZV",
    gstin: "27AANCH6131R1ZV",
    gstTreatment: "regular",
    stateCode: "27",
    addresses: [
      {
        id: "haldiram-nagpur",
        line1: "Plot B-1, MIDC Hingna",
        line2: "",
        line3: "",
        country: "IN",
        state: "27",
        city: "Nagpur",
        pincode: "440016",
      },
    ],
  },
  {
    value: "dmart",
    label: "Avenue Supermarts Ltd (DMart)",
    description: "27AASCA9139B1ZG",
    gstin: "27AASCA9139B1ZG",
    gstTreatment: "regular",
    stateCode: "27",
    addresses: [
      {
        id: "dmart-bhiwandi",
        line1: "Gala 4, Building A, Arihant Logistics Park",
        line2: "Mumbai–Nashik Highway",
        line3: "",
        country: "IN",
        state: "27",
        city: "Bhiwandi",
        pincode: "421302",
      },
    ],
  },
  {
    value: "parle",
    label: "Parle Products Pvt Ltd",
    description: "27AAGCP2199U1ZC",
    gstin: "27AAGCP2199U1ZC",
    gstTreatment: "regular",
    stateCode: "27",
    addresses: [
      {
        id: "parle-vile-parle",
        line1: "North Level Crossing",
        line2: "Vile Parle East",
        line3: "",
        country: "IN",
        state: "27",
        city: "Mumbai",
        pincode: "400057",
      },
    ],
  },
  {
    value: "jubilant",
    label: "Jubilant FoodWorks Ltd",
    description: "09AATCJ1819B1ZH",
    gstin: "09AATCJ1819B1ZH",
    gstTreatment: "regular",
    stateCode: "09",
    addresses: [
      {
        id: "jubilant-noida",
        line1: "Plot 1A, Sector 16A",
        line2: "Film City",
        line3: "",
        country: "IN",
        state: "09",
        city: "Noida",
        pincode: "201301",
      },
    ],
  },
]

/** What the refinery sells: packed and bulk oil, and the by-product. */
export const salesItems: Item[] = [
  {
    value: "sunflower-15l",
    label: "Refined sunflower oil, 15 L tin",
    description: "HSN 1512",
    hsn: "1512",
    unit: "tin",
    gstRate: "5",
  },
  {
    value: "sunflower-1l",
    label: "Refined sunflower oil, 1 L pouch",
    description: "HSN 1512",
    hsn: "1512",
    unit: "nos",
    gstRate: "5",
  },
  {
    value: "sunflower-bulk",
    label: "Refined sunflower oil, bulk",
    description: "HSN 1512",
    hsn: "1512",
    unit: "kg",
    gstRate: "5",
  },
  {
    value: "palmolein-15kg",
    label: "RBD palmolein, 15 kg tin",
    description: "HSN 1511",
    hsn: "1511",
    unit: "tin",
    gstRate: "5",
  },
  {
    value: "palmolein-bulk",
    label: "RBD palmolein, bulk",
    description: "HSN 1511",
    hsn: "1511",
    unit: "kg",
    gstRate: "5",
  },
  {
    value: "pfad",
    label: "Palm fatty acid distillate",
    description: "HSN 3823",
    hsn: "3823",
    unit: "kg",
    gstRate: "18",
  },
]

/** Charges billed to the customer on top of the goods. */
export const salesLedgers: Ledger[] = [
  {
    value: "freight-outward",
    label: "Freight outward",
    description: "SAC 996511",
    hsn: "996511",
    gstRate: "18",
  },
  {
    value: "packing-forwarding",
    label: "Packing and forwarding",
    description: "SAC 998540",
    hsn: "998540",
    gstRate: "18",
  },
  {
    value: "transit-insurance",
    label: "Transit insurance",
    description: "SAC 997136",
    hsn: "997136",
    gstRate: "18",
  },
]
