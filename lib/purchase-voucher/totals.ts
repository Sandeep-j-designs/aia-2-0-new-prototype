import { deducteeOf, tcsSections, tdsSections, type Deductee } from "./masters"
import type {
  GstLine,
  ItemLine,
  PurchaseVoucher,
  WithholdingLine,
} from "./schema"

type TotalsInput = Pick<
  PurchaseVoucher,
  | "mode"
  | "sourceState"
  | "destinationState"
  | "gstin"
  | "items"
  | "ledgers"
  | "rcm"
  | "gstLines"
  | "withholdings"
  | "adjustments"
>

/** One breakup line: signed, so TDS and deductions are negative. */
export type WithholdingFigure = {
  amount: number
  /** TDS/TCS only: what the rate gives, before anyone types over it. */
  calculated?: number
  rate?: number
  base?: number
}

export type Totals = {
  subTotal: number
  gst: number
  /** The GST lines the voucher's lines call for, with amounts worked out. */
  expectedGst: ExpectedGstLine[]
  interState: boolean
  deductee: Deductee
  withholdings: WithholdingFigure[]
  withholdingTotal: number
  adjustmentTotal: number
  /** Everything before adjustments; round off rounds this. */
  beforeAdjustments: number
  grandTotal: number
}

const num = (value: string) => Number(value) || 0
const paise = (value: number) => Math.round(value * 100) / 100

/** Quantity × rate less discount, as the amount a line defaults to. */
export function itemAmount(line: Pick<ItemLine, "qty" | "rate" | "discount">) {
  const gross = num(line.qty) * num(line.rate)
  const net = paise(gross - (gross * num(line.discount)) / 100)
  return net ? net.toFixed(2) : ""
}

// TDS is on the value before GST and comes off what the vendor is paid; TCS
// is on the bill including GST and is added to it. Both are rounded to the
// rupee (section 288B). A typed-over amount stands as entered.
function withholdingFigure(
  line: WithholdingLine,
  subTotal: number,
  billValue: number,
  deductee: Deductee
): WithholdingFigure {
  const sign = line.kind === "tcs" ? 1 : -1
  const amount = sign * num(line.amount)
  if (line.kind === "others") return { amount }
  const rate =
    line.kind === "tds"
      ? tdsSections.find((s) => s.value === line.sectionId)?.rate[deductee]
      : tcsSections.find((s) => s.value === line.sectionId)?.rate
  if (rate === undefined) return { amount }
  const base = line.kind === "tds" ? subTotal : billValue
  return { amount, calculated: Math.round((base * rate) / 100), rate, base }
}

export type ExpectedGstLine = Pick<GstLine, "key" | "rate" | "amount"> & {
  tax: "igst" | "cgst" | "sgst"
}

// One IGST line per rate across states; a CGST and an SGST line at half the
// rate each within one.
function expectedGstLines(
  lines: { amount: string; gstRate: string; taxability: string }[],
  interState: boolean
): ExpectedGstLine[] {
  const bases = new Map<number, number>()
  for (const line of lines) {
    const rate = num(line.gstRate)
    if (line.taxability !== "taxable" || !rate || !num(line.amount)) continue
    bases.set(rate, (bases.get(rate) ?? 0) + num(line.amount))
  }
  return [...bases.entries()]
    .sort(([a], [b]) => a - b)
    .flatMap(([rate, base]): ExpectedGstLine[] => {
      if (interState)
        return [
          {
            key: `igst-${rate}`,
            tax: "igst" as const,
            rate: String(rate),
            amount: paise((base * rate) / 100).toFixed(2),
          },
        ]
      const half = paise((base * rate) / 200).toFixed(2)
      return (["cgst", "sgst"] as const).map((tax) => ({
        key: `${tax}-${rate / 2}`,
        tax,
        rate: String(rate / 2),
        amount: half,
      }))
    })
}

// IGST across states, CGST + SGST within one; under reverse charge the tax is
// the buyer's to pay, so it stays off the bill. The server recomputes all of
// this; these figures are for display.
export function computeTotals(voucher: TotalsInput): Totals {
  const lines = [
    ...(voucher.mode === "item" ? voucher.items : []),
    ...voucher.ledgers,
  ]
  const subTotal = paise(lines.reduce((sum, line) => sum + num(line.amount), 0))
  const interState = Boolean(
    voucher.sourceState &&
    voucher.destinationState &&
    voucher.sourceState !== voucher.destinationState
  )
  const expectedGst = expectedGstLines(lines, interState)
  // The GST lines as entered; until they exist, what the lines call for.
  const gstLines = voucher.gstLines?.length ? voucher.gstLines : expectedGst
  const gst = paise(gstLines.reduce((sum, line) => sum + num(line.amount), 0))
  const billValue = paise(subTotal + (voucher.rcm ? 0 : gst))
  const deductee = deducteeOf(voucher.gstin ?? "")
  const withholdings = (voucher.withholdings ?? []).map((line) =>
    withholdingFigure(line, subTotal, billValue, deductee)
  )
  const withholdingTotal = paise(
    withholdings.reduce((sum, figure) => sum + figure.amount, 0)
  )
  const adjustmentTotal = paise(
    (voucher.adjustments ?? []).reduce((sum, line) => sum + num(line.amount), 0)
  )
  const beforeAdjustments = paise(billValue + withholdingTotal)

  return {
    subTotal,
    gst,
    expectedGst,
    interState,
    deductee,
    withholdings,
    withholdingTotal,
    adjustmentTotal,
    beforeAdjustments,
    grandTotal: paise(beforeAdjustments + adjustmentTotal),
  }
}

/** What a round off line should hold to bring the total to whole rupees. */
export function roundOffFor(beforeRoundOff: number) {
  const difference = paise(Math.round(beforeRoundOff) - beforeRoundOff)
  return difference ? difference.toFixed(2) : ""
}
