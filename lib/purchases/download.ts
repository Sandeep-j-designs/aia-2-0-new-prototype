import type { PurchaseBill } from "./bills"

/**
 * Saves the file a bill was uploaded as. The prototype keeps no file bytes,
 * so it hands over a stand-in of the same type carrying the file's name: a
 * one-page PDF, or a JPG/PNG for a photo.
 * DEV: fetch the original from the documents endpoint instead.
 */
export function downloadBillFile(bill: PurchaseBill) {
  if (!bill.file) return
  const name = bill.file.name
  const ext = name.split(".").pop()?.toLowerCase()
  if (ext === "jpg" || ext === "jpeg" || ext === "png")
    return saveImage(name, ext === "png" ? "image/png" : "image/jpeg")
  const text = `(${name.replace(/[()\\]/g, "")}) Tj`
  const stream = `BT /F1 14 Tf 72 760 Td ${text} ET`
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ]
  let pdf = "%PDF-1.4\n"
  const offsets = objects.map((body, i) => {
    const at = pdf.length
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`
    return at
  })
  const xref = pdf.length
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  pdf += offsets
    .map((o) => `${String(o).padStart(10, "0")} 00000 n \n`)
    .join("")
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`

  save(new Blob([pdf], { type: "application/pdf" }), name)
}

function saveImage(name: string, type: string) {
  const canvas = document.createElement("canvas")
  canvas.width = 600
  canvas.height = 800
  const context = canvas.getContext("2d")
  if (!context) return
  context.fillStyle = "#ffffff"
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.fillStyle = "#1f1f1f"
  context.font = "20px sans-serif"
  context.fillText(name, 40, 60)
  canvas.toBlob((blob) => blob && save(blob, name), type)
}

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
