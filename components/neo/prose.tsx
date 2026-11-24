import React, { useLayoutEffect, useMemo, useRef, useState } from "react"
import ReactMarkdown, { type Components } from "react-markdown"
import remarkGfm from "remark-gfm"
import { Check, Copy } from "@/components/neo/icons"
import { stores } from "@/lib/neo/bridge"
import type { NeoRef } from "@/lib/neo/types"
import { cn } from "@/lib/utils"
import { SourcePill, recordOf } from "./source-pill"

type Props = {
  text: string
  onRef: (ref: NeoRef) => void
  streaming?: boolean
  className?: string
}

const CITE = "#neo-ref="

type HNode = {
  type: string
  value?: string
  tagName?: string
  properties?: Record<string, unknown>
  children?: HNode[]
}

/**
 * While an answer streams (22 Oct 2026), every word is its own span, so a
 * word that has landed keeps its place and only the new ones mount — each
 * rising out of a soft blur as it arrives. Settled, the plugin is dropped and
 * the answer is plain text again.
 */
const rehypeWords = () => (tree: HNode) => {
  const walk = (node: HNode) => {
    if (!node.children) return
    const out: HNode[] = []
    node.children.forEach((c) => {
      if (c.type !== "text") {
        walk(c)
        out.push(c)
        return
      }
      ;(c.value || "").split(/(\s+)/).forEach((p) => {
        if (!p) return
        out.push(
          p.trim()
            ? {
                type: "element",
                tagName: "span",
                properties: { className: ["neo-w"] },
                children: [{ type: "text", value: p }],
              }
            : { type: "text", value: p }
        )
      })
    })
    node.children = out
  }
  walk(tree)
}
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

/** A cell that holds a figure: ₹, digits, separators, a sign or a %. */
const NUMERIC = /^[-−+]?\s*₹?\s*[\d,]+(\.\d+)?\s*%?$|^[-−]$|^—$/

const textOf = (node: React.ReactNode): string =>
  typeof node === "string" || typeof node === "number"
    ? String(node)
    : Array.isArray(node)
      ? node.map(textOf).join("")
      : React.isValidElement(node)
        ? textOf((node.props as { children?: React.ReactNode }).children)
        : ""

/**
 * A table in an answer, with a way out of the chat: Copy as CSV puts the
 * rows on the clipboard to paste into Excel or Tally's import.
 */
const Table = ({ children }: { children?: React.ReactNode }) => {
  const ref = useRef<HTMLTableElement>(null)
  const [copied, setCopied] = useState(false)
  // A column of figures aligns right, header and all.
  useLayoutEffect(() => {
    const t = ref.current
    if (!t?.tHead || !t.tBodies[0]) return
    const head = t.tHead.rows[0]
    Array.from(head?.cells || []).forEach((th, i) => {
      const cells = Array.from(t.tBodies[0].rows).map((r) => r.cells[i])
      const num = cells.length > 0 && cells.every((c) => c?.dataset.num)
      if (num) th.dataset.num = "true"
    })
  })
  const copy = () => {
    const rows = Array.from(ref.current?.rows || []).map((r) =>
      Array.from(r.cells)
        .map((c) => {
          const v = c.innerText.trim()
          return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
        })
        .join(",")
    )
    void navigator.clipboard?.writeText(rows.join("\n"))
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1600)
  }
  return (
    <div className="neo-table not-prose group/table relative my-4 overflow-hidden rounded-lg border border-border">
      <div className="overflow-x-auto">
        <table ref={ref}>{children}</table>
      </div>
      <button
        type="button"
        onClick={copy}
        className="absolute top-1.5 right-1.5 flex h-6 items-center gap-1 rounded-sm bg-background/90 px-1.5 font-sans text-body-small font-medium text-subtle opacity-0 shadow-raised transition-opacity group-hover/table:opacity-100 hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
        {copied ? "Copied" : "Copy as CSV"}
      </button>
    </div>
  )
}

/**
 * Neo's words, read as prose (19 Oct 2026): Markdown with GitHub tables, set
 * in the reading face. Any record number that appears in the text — a bill,
 * an invoice, an Inbox id — becomes a citation pill that previews the record
 * on hover, so a figure always shows where it came from.
 *
 * Neo's tasks write plain sentences with blank lines between paragraphs; a
 * single line break is kept as a break rather than folded away.
 */
export const Prose = ({ text, onRef, streaming, className }: Props) => {
  // Every number a record goes by, longest first so "PO/26-27/0041" wins
  // over anything shorter inside it.
  const s = stores()
  const ids = new Map<string, string>()
  s.orders.orders.forEach((po) => ids.set(po.poNo, po.id))
  s.orders.receipts.forEach((grn) => ids.set(grn.grnNo, grn.id))
  s.sales.orders.forEach((so) => ids.set(so.soNo, so.id))
  s.bills.bills.forEach((b) => {
    if (b.voucherNo && b.status !== "deleted") ids.set(b.voucherNo, b.id)
  })
  const key = [...ids.keys()].join("|")

  const source = useMemo(() => {
    let out = text.replace(/([^\n])\n(?!\n|\s*([-*]|\d+\.)\s|\|)/g, "$1  \n")
    if (ids.size) {
      const keys = [...ids.keys()].sort((a, b) => b.length - a.length)
      const re = new RegExp(
        `(^|[\\s(,:;·*])(${keys.map(escape).join("|")})(?=$|[\\s),.;:·*])`,
        "g"
      )
      out = out.replace(
        re,
        (_, pre: string, k: string) =>
          `${pre}[${k}](${CITE}${encodeURIComponent(ids.get(k)!)})`
      )
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, key])

  const components: Components = useMemo(
    () => ({
      a: ({ href, children }) => {
        if (href?.startsWith(CITE)) {
          const itemId = decodeURIComponent(href.slice(CITE.length))
          return (
            <SourcePill
              source={{
                label: textOf(children),
                itemId,
                href: recordOf(itemId)?.href,
              }}
              onRef={onRef}
            />
          )
        }
        return (
          <a href={href} target="_blank" rel="noreferrer">
            {children}
          </a>
        )
      },
      table: ({ children }) => <Table>{children}</Table>,
      th: ({ children, style }) => (
        <th
          style={style}
          data-num={NUMERIC.test(textOf(children).trim()) || undefined}
        >
          {children}
        </th>
      ),
      td: ({ children, style }) => (
        <td
          style={style}
          data-num={NUMERIC.test(textOf(children).trim()) || undefined}
        >
          {children}
        </td>
      ),
    }),
    [onRef]
  )

  return (
    <div
      className={cn("neo-prose", streaming && "is-streaming", className)}
      aria-busy={streaming || undefined}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={streaming ? [rehypeWords] : undefined}
        components={components}
      >
        {source}
      </ReactMarkdown>
    </div>
  )
}
