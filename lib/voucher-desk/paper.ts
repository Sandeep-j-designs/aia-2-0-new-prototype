// What a document looked like when it came in. Posting it as something else
// re-reads the fields, but the paper in the viewer stays the paper.

import type { DefaultValues } from "react-hook-form"

import type { PurchaseOrderForm } from "@/lib/purchase-orders/schema"
import type { PurchaseVoucher } from "@/lib/purchase-voucher/schema"
import type { SalesOrderForm } from "@/lib/sales-orders/schema"

export type DocumentPaper =
  | { kind: "bill"; voucher: DefaultValues<PurchaseVoucher> }
  | { kind: "purchase-order"; po?: DefaultValues<PurchaseOrderForm> }
  | { kind: "sales-order"; so?: DefaultValues<SalesOrderForm> }
