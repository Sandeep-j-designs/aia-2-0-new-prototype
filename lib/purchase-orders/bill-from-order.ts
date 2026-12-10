// Create bill from an order: Zoho's "Convert to Bill" (zone 10, screen 01).
// The new bill takes the vendor, the PO no. and each order line that can
// still be billed, for what's left: received and unbilled once goods are
// in, else ordered and unbilled (bills and receipts come in either order).
// The invoice no. and bill date stay empty; they come off the invoice.

import type { DefaultValues } from "react-hook-form"

import { buildVoucher, TODAY } from "@/lib/purchases/bills"
import type { PurchaseVoucher } from "@/lib/purchase-voucher/schema"
import type { LineLink } from "./links"
import { lineBillable } from "./matching"
import { lineQuantities, orderLines, type PurchaseOrder } from "./orders"
import { paymentTerms } from "./schema"

/** Whether an order has anything left to bill. */
export function canBill(po: PurchaseOrder, links: LineLink[]) {
  return (
    po.state === "open" &&
    lineQuantities(po, links).some((q) => lineBillable(q) > 0)
  )
}

export function billFromOrder(
  po: PurchaseOrder,
  links: LineLink[]
): DefaultValues<PurchaseVoucher> {
  const quantities = lineQuantities(po, links)
  const open = orderLines(po.order)
    .map((line, i) => ({ line, billable: lineBillable(quantities[i]) }))
    .filter(({ billable }) => billable > 0)
  const days =
    paymentTerms.find((t) => t.value === po.order.paymentTermsId)?.days ?? 30
  const voucher = buildVoucher({
    vendorId: po.vendorId,
    voucherNo: "",
    invoiceNo: "",
    voucherDate: TODAY,
    billDate: TODAY,
    creditDays: days,
    poNo: po.poNo,
    lines: open.map(({ line, billable }) => ({
      itemId: line.itemId,
      qty: billable,
      rate: Number(line.rate) || 0,
      discount: Number(line.discount) || undefined,
      gstRate: line.gstRate,
    })),
  })
  return {
    ...voucher,
    billDate: undefined,
    dueDate: undefined,
    orderIds: [po.id],
    items: (voucher.items ?? []).map((item, i) => ({
      ...item,
      description: open[i].line.description ?? "",
      costCentreId: open[i].line.costCentreId || item?.costCentreId,
      godownId: open[i].line.godownId || item?.godownId,
      orderId: po.id,
      orderLineId: open[i].line.lineId ?? "",
    })),
  }
}
