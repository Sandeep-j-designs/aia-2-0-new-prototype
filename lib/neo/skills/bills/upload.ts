import { vendorName } from "@/lib/purchase-orders/orders"
import type { PurchaseBill } from "@/lib/purchases/bills"
import { settle, stores } from "../../bridge"
import { money, plural } from "../../records"
import type { NeoTask } from "../../types"
// DEV: a read bill goes straight to PO matching for now. The document
// intake slice routes it instead, so bills stop importing a skill.
import { matchAndApprove, ready } from "../purchase-orders/bills"

/** Bills dropped in the chat: uploaded to Purchases, read, then matched. */
export const billUpload: NeoTask = {
  id: "bill-upload",
  title: "Upload purchase bills",
  match: (_p, _ctx, attachments) => (attachments?.length ? 90 : 0),
  run: async (api) => {
    const s = stores()
    const files = api.attachments.map((a) => ({
      name: a.name,
      pages: 1,
      sizeKb: Math.max(1, Math.round((a.size ?? 120_000) / 1024)),
    }))
    const up = await api.step(
      `Uploading ${plural(files.length, "file")} to Purchases`,
      undefined,
      "upload"
    )
    const added = s.bills.upload(files)
    up(`Uploaded ${plural(files.length, "file")}`)
    api.touch(added.map((b) => b.id))
    const read = await api.step(
      `Reading ${plural(files.length, "bill")}`,
      undefined,
      "read"
    )
    // The prototype's reader takes 2.6s, plus a beat per extra file.
    await api.wait(2800 + (files.length - 1) * 900)
    await settle()
    const bills = added
      .map((b) => stores().bills.get(b.id))
      .filter((b): b is PurchaseBill => !!b)
    read(
      bills
        .map(
          (b) =>
            `${b.voucherNo} · ${vendorName(b.vendorId)} · ${money(b.amount)}`
        )
        .join("; ")
    )
    const readable = bills.filter(ready)
    if (!readable.length) {
      await api.say(
        "I couldn't read these yet. They're in Purchases › Needs review.",
        [{ label: "Open Needs review", href: "/purchases?tab=review" }]
      )
      return "Uploaded"
    }
    return matchAndApprove(api, readable)
  },
}
