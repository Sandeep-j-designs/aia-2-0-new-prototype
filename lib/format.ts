import { format } from "date-fns"

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
})

/** ₹ with Indian grouping; negatives take a true minus (−), not a hyphen. */
export function formatINR(value: number) {
  return inr.format(value).replace("-", "−")
}

/** "19/11/2026": day-first, the way Indian books and Tally write dates. */
export function formatDate(date: Date) {
  return format(date, "dd/MM/yyyy")
}
