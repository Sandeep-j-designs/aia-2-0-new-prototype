// Line-level links between procurement documents (P2P PRD, "Data model").
// Links are many-to-many at line level, with the quantity allocated per
// link: one PO line can be received on several receipt notes, one receipt
// note can cover lines from several POs, and a bill line can fulfil a PO
// line and, where goods came in first, a receipt note line.
//
//   receipt note line ──qty──► PO line
//   bill line ─────────qty──► PO line
//   bill line ─────────qty──► receipt note line   (optional: 2-way is fine)
//
// DEV: this is the one table that's expensive to change later; it maps to a
// link table keyed by (from line, to line) with the allocated quantity.

export type DocKind = "po" | "grn" | "bill"

export type LineRef = {
  kind: DocKind
  /** The document's id in its own store. */
  docId: string
  /** Its number, so a link reads without loading the document. */
  docNo: string
  lineId: string
}

export type LineLink = {
  id: string
  /** The later document: a receipt note line or a bill line. */
  from: LineRef
  /** What it fulfils: a PO line, or (bills only) a receipt note line. */
  to: LineRef
  qty: number
  /** The later document's date. */
  date: Date
}

/** Quantity linked into one line from one kind of document. */
export function linkedInto(
  links: LineLink[],
  to: { docId: string; lineId: string },
  fromKind: DocKind
) {
  return links
    .filter(
      (link) =>
        link.from.kind === fromKind &&
        link.to.docId === to.docId &&
        link.to.lineId === to.lineId
    )
    .reduce((total, link) => total + link.qty, 0)
}

/** Every link that points into a document, newest first. */
export function linksInto(links: LineLink[], docId: string) {
  return links
    .filter((link) => link.to.docId === docId)
    .sort((a, b) => b.date.getTime() - a.date.getTime())
}

/** Every link that leaves a document. */
export function linksFrom(links: LineLink[], docId: string) {
  return links.filter((link) => link.from.docId === docId)
}

let counter = 0
export const linkId = () => `link-${Date.now().toString(36)}-${counter++}`
