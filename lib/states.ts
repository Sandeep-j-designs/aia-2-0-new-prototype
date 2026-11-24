import type { Option } from "@/lib/options"

// GST state codes; the value is the two-digit code that opens a GSTIN.
const STATES: [code: string, abbr: string, name: string][] = [
  ["35", "AN", "Andaman & Nicobar"],
  ["37", "AP", "Andhra Pradesh"],
  ["12", "AR", "Arunachal Pradesh"],
  ["18", "AS", "Assam"],
  ["10", "BR", "Bihar"],
  ["04", "CH", "Chandigarh"],
  ["22", "CG", "Chhattisgarh"],
  ["26", "DN", "Dadra & Nagar Haveli and Daman & Diu"],
  ["07", "DL", "Delhi"],
  ["30", "GA", "Goa"],
  ["24", "GJ", "Gujarat"],
  ["06", "HR", "Haryana"],
  ["02", "HP", "Himachal Pradesh"],
  ["01", "JK", "Jammu & Kashmir"],
  ["20", "JH", "Jharkhand"],
  ["29", "KA", "Karnataka"],
  ["32", "KL", "Kerala"],
  ["38", "LA", "Ladakh"],
  ["31", "LD", "Lakshadweep"],
  ["23", "MP", "Madhya Pradesh"],
  ["27", "MH", "Maharashtra"],
  ["14", "MN", "Manipur"],
  ["17", "ML", "Meghalaya"],
  ["15", "MZ", "Mizoram"],
  ["13", "NL", "Nagaland"],
  ["21", "OD", "Odisha"],
  ["34", "PY", "Puducherry"],
  ["03", "PB", "Punjab"],
  ["08", "RJ", "Rajasthan"],
  ["11", "SK", "Sikkim"],
  ["33", "TN", "Tamil Nadu"],
  ["36", "TS", "Telangana"],
  ["16", "TR", "Tripura"],
  ["09", "UP", "Uttar Pradesh"],
  ["05", "UK", "Uttarakhand"],
  ["19", "WB", "West Bengal"],
  ["97", "OT", "Other Territory"],
]

export const states: Option[] = STATES.map(([code, abbr, name]) => ({
  value: code,
  label: `(${abbr}) ${name}`,
}))

export const countries: Option[] = [
  { value: "IN", label: "India" },
  { value: "SG", label: "Singapore" },
  { value: "AE", label: "United Arab Emirates" },
  { value: "US", label: "United States" },
]
