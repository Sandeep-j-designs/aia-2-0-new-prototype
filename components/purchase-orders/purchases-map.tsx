"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { formatINR } from "@/lib/format"
import { findOption } from "@/lib/options"
import { items as itemMasters } from "@/lib/purchase-voucher/masters"
import { BankingIcon, TriangleAlertIcon } from "@/components/icons"
import {
  COLUMN_LABELS,
  COLUMN_W,
  COLUMN_X,
  SIZE,
  type EdgeTone,
  type MapNode,
  type PurchasesMap,
} from "@/lib/purchase-orders/map"
import { statusOf, vendorName } from "@/lib/purchase-orders/orders"
import type { LineLink } from "@/lib/purchase-orders/links"
import { receiptStatus } from "@/lib/purchase-orders/receipt-notes"
import {
  TruckIcon, ClipboardListIcon, PackageCheckIcon, ReceiptIcon, HandIcon, Maximize2Icon,
  ChevronDownIcon,
  ChevronRightIcon,
  MinusIcon,
  PlusIcon,
} from "@/components/icons"
import { DotLabel } from "@/components/purchases/statuses"
import { ReceiptStatusCell, StatusCell } from "./statuses"

export type MapPick = { kind: "po" | "grn" | "bill"; id: string }

const STROKE: Record<EdgeTone, string> = {
  plain: "stroke-(--aia-icon-disabled)",
  wait: "stroke-(--aia-icon-warning)",
  over: "stroke-(--aia-icon-danger)",
  quiet: "stroke-(--aia-border-bold)",
}
const INK: Record<EdgeTone, string> = {
  plain: "text-label",
  wait: "text-(--aia-text-warning)",
  over: "text-(--aia-text-danger)",
  quiet: "text-label",
}

const MIN_ZOOM = 0.5
const MAX_ZOOM = 1.4
const FIT_MIN = 0.8
const PAD = 24
const HEADER = 44
const stages = [
  { Icon: TruckIcon, color: "bg-(--aia-background-accent-gray-subtler) text-(--aia-text-accent-gray)" },
  { Icon: ClipboardListIcon, color: "bg-(--aia-background-accent-blue-subtler) text-(--aia-text-accent-blue)" },
  { Icon: PackageCheckIcon, color: "bg-(--aia-background-accent-teal-subtler) text-(--aia-text-accent-teal)" },
  { Icon: ReceiptIcon, color: "bg-(--aia-background-accent-purple-subtler) text-(--aia-text-accent-purple)" },
  { Icon: BankingIcon, color: "bg-(--aia-background-accent-green-subtler) text-(--aia-text-accent-green)" },
]

type View = { x: number; y: number; k: number }

/**
 * Purchase Orders' Map view: the canvas. Drag to pan, ⌘/Ctrl + scroll to
 * zoom, scroll to move. A document opens in the record panel and its chain
 * stays at full strength while the rest of the map steps back.
 */
export function PurchasesMapCanvas({
  map,
  links,
  focus,
  highlight,
  onPick,
  onClear,
  onToggleLines,
  onUnfold,
  onToggleVendor,
}: {
  map: PurchasesMap
  links: LineLink[]
  focus: MapPick | null
  /** Document ids a highlight filter keeps; null keeps everything. */
  highlight: Set<string> | null
  onPick: (pick: MapPick, review?: boolean) => void
  onClear: () => void
  onToggleLines: (poId: string) => void
  onUnfold: (vendorId: string) => void
  /** Opens a folded vendor, or folds an open one to its summary row. */
  onToggleVendor: (vendorId: string, open: boolean) => void
}) {
  const box = React.useRef<HTMLDivElement>(null)
  const [size, setSize] = React.useState({ w: 0, h: 0 })
  const [view, setView] = React.useState<View>({ x: PAD, y: 16, k: 1 })
  const moved = React.useRef(false)
  const [hover, setHover] = React.useState<string | null>(null)

  const fit = React.useCallback(
    (w: number) => {
      const k = Math.min(
        1,
        // Cards stay readable: past this the map pans instead of shrinking.
        Math.max(FIT_MIN, (w - PAD * 2) / Math.max(1, map.width))
      )
      setView({ x: PAD, y: 16, k })
    },
    [map.width]
  )

  // Fitted to the width on arrival and whenever the panel opens or closes,
  // until someone pans or zooms by hand.
  React.useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setSize({ w: width, h: height })
      if (!moved.current) fit(width)
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [fit])

  // A focused document scrolls into view if the panel covered it.
  const focusNode = focus
    ? map.nodes.find((node) => node.id === focus.id)
    : undefined
  // Worked out while rendering when the focus or the canvas size changes.
  const revealKey = `${focusNode?.id}|${size.w}|${size.h}`
  const [revealed, setRevealed] = React.useState("")
  if (revealKey !== revealed) {
    setRevealed(revealKey)
    if (focusNode && size.w)
      setView((v) => {
        const left = focusNode.x * v.k + v.x
        const right = (focusNode.x + focusNode.w) * v.k + v.x
        const top = focusNode.y * v.k + v.y
        const bottom = (focusNode.y + focusNode.h) * v.k + v.y
        let { x, y } = v
        if (right > size.w - PAD) x -= right - (size.w - PAD)
        if (left + (x - v.x) < PAD) x = PAD - focusNode.x * v.k
        if (bottom > size.h - HEADER - PAD)
          y -= bottom - (size.h - HEADER - PAD)
        if (top + (y - v.y) < PAD) y = PAD - focusNode.y * v.k
        return x === v.x && y === v.y ? v : { ...v, x, y }
      })
  }

  // Wheel: scroll pans, ⌘/Ctrl + scroll (and pinch) zooms at the pointer.
  React.useEffect(() => {
    const el = box.current
    if (!el) return
    function onWheel(event: WheelEvent) {
      event.preventDefault()
      moved.current = true
      const rect = el!.getBoundingClientRect()
      setView((v) => {
        if (event.ctrlKey || event.metaKey) {
          const k = clamp(v.k * Math.exp(-event.deltaY * 0.0025))
          const px = event.clientX - rect.left
          const py = event.clientY - rect.top - HEADER
          return {
            k,
            x: px - ((px - v.x) / v.k) * k,
            y: py - ((py - v.y) / v.k) * k,
          }
        }
        return { ...v, x: v.x - event.deltaX, y: v.y - event.deltaY }
      })
    }
    el.addEventListener("wheel", onWheel, { passive: false })
    return () => el.removeEventListener("wheel", onWheel)
  }, [])

  // Drag on empty canvas pans; a click there clears the focus.
  const drag = React.useRef<{
    x: number
    y: number
    vx: number
    vy: number
    far: boolean
  } | null>(null)
  function onPointerDown(event: React.PointerEvent) {
    if ((event.target as HTMLElement).closest("button")) return
    drag.current = {
      x: event.clientX,
      y: event.clientY,
      vx: view.x,
      vy: view.y,
      far: false,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  function onPointerMove(event: React.PointerEvent) {
    const d = drag.current
    if (!d) return
    const dx = event.clientX - d.x
    const dy = event.clientY - d.y
    if (Math.abs(dx) + Math.abs(dy) > 3) d.far = true
    if (!d.far) return
    moved.current = true
    setView((v) => ({ ...v, x: d.vx + dx, y: d.vy + dy }))
  }
  function onPointerUp() {
    if (drag.current && !drag.current.far) onClear()
    drag.current = null
  }

  function zoomBy(factor: number) {
    moved.current = true
    setView((v) => {
      const k = clamp(v.k * factor)
      const cx = size.w / 2
      const cy = (size.h - HEADER) / 2
      return {
        k,
        x: cx - ((cx - v.x) / v.k) * k,
        y: cy - ((cy - v.y) / v.k) * k,
      }
    })
  }

  // What stays at full strength: the focused chain, else the highlight.
  const focusGroup = focusNode?.group
  const hoverNode = hover
    ? map.nodes.find((node) => node.id === hover)
    : undefined
  const kept = (node: MapNode) => {
    if (focusGroup)
      return node.kind === "vendor"
        ? focusGroup.startsWith(`${node.vendorId}:`)
        : node.group === focusGroup
    if (highlight)
      return node.kind === "vendor"
        ? map.nodes.some(
            (n) => n.vendorId === node.vendorId && highlight.has(n.id)
          )
        : highlight.has(node.id)
    return true
  }
  const keptIds = new Set(map.nodes.filter(kept).map((node) => node.id))
  const edgeKept = (e: PurchasesMap["edges"][number]) =>
    keptIds.has(e.from) && keptIds.has(e.to)
  const edgeLit = (e: PurchasesMap["edges"][number]) =>
    hoverNode ? e.from === hover || e.to === hover : false

  return (
    <div
      ref={box}
      className="@container relative min-h-0 flex-1 touch-none overflow-hidden border-t bg-(--aia-elevation-surface-sunken) select-none cursor-grab active:cursor-grabbing [&_button]:cursor-pointer"
      style={{ backgroundImage: "radial-gradient(color-mix(in srgb, var(--aia-icon-disabled) 44%, transparent) 0.8px, transparent 0.8px)", backgroundSize: "16px 16px" }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onKeyDown={(event) => event.key === "Escape" && onClear()}
    >
      {/* Column names ride along with the canvas sideways. */}
      <div
        className="absolute inset-x-0 top-0 z-[2] h-11 border-b bg-background"
      >
        {COLUMN_LABELS.map((label, i) => (
          <span
            key={label}
            className="absolute top-0 flex h-11 items-center gap-2 whitespace-nowrap text-heading-xsmall text-foreground"
            style={{
              left: COLUMN_X[i] * view.k + view.x,
              width: COLUMN_W[i] * view.k,
            }}
          >
            <span className={cn("grid size-6 shrink-0 place-items-center rounded-sm", stages[i].color)}>
              {React.createElement(stages[i].Icon, { className: "size-4", "aria-hidden": true })}
            </span>
            {label}
          </span>
        ))}
      </div>

      <div
        className="absolute left-0 origin-top-left"
        style={{
          top: HEADER,
          width: map.width,
          height: map.height,
          transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})`,
        }}
      >
        <svg
          aria-hidden
          width={map.width}
          height={map.height}
          className="pointer-events-none absolute inset-0 overflow-visible"
        >
          {[...map.edges]
            .sort((a, b) => Number(edgeLit(a)) - Number(edgeLit(b)))
            .map((edge) => {
              const mid = (edge.x1 + edge.x2) / 2
              return (
                <path
                  key={edge.id}
                  d={`M${edge.x1},${edge.y1} C${mid},${edge.y1} ${mid},${edge.y2} ${edge.x2},${edge.y2}`}
                  fill="none"
                  strokeWidth={
                    edgeLit(edge)
                      ? 2
                      : edge.tone === "plain" || edge.tone === "quiet"
                        ? 1.25
                        : 1.5
                  }
                  strokeDasharray={edge.dashed ? "4 4" : undefined}
                  className={cn(
                    "transition-opacity duration-200 motion-reduce:transition-none",
                    edgeLit(edge) && edge.tone === "plain"
                      ? "stroke-(--aia-border-selected)"
                      : STROKE[edge.tone],
                    !edgeKept(edge) && "opacity-25"
                  )}
                />
              )
            })}
        </svg>
        {/* Labels on the branches, on a pill so lines pass behind them. */}
        {map.edges.map((edge) =>
          edge.label ? (
            <span
              key={`label:${edge.id}`}
              className={cn(
                "pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-sm border bg-(--aia-elevation-surface-raised) px-1 text-body-small whitespace-nowrap tabular-nums transition-opacity duration-200 motion-reduce:transition-none",
                INK[edge.tone],
                !edgeKept(edge) && "opacity-25"
              )}
              style={{
                left: (edge.x1 + edge.x2) / 2,
                top: (edge.y1 + edge.y2) / 2,
              }}
            >
              {edge.label}
            </span>
          ) : null
        )}

        {map.nodes.map((node) => (
          <div
            key={node.id}
            className={cn(
              "absolute transition-opacity duration-200 motion-reduce:transition-none",
              !keptIds.has(node.id) && "opacity-25"
            )}
            style={{ left: node.x, top: node.y, width: node.w, height: node.h }}
            onPointerEnter={() => setHover(node.id)}
            onPointerLeave={() => setHover(null)}
          >
            <Node
              node={node}
              links={links}
              focused={focus?.id === node.id}
              onPick={onPick}
              onToggleLines={onToggleLines}
              onUnfold={onUnfold}
              onToggleVendor={onToggleVendor}
            />
          </div>
        ))}
      </div>

      {map.nodes.length === 0 && (
        <p className="absolute inset-0 flex items-center justify-center text-body-medium text-label">
          No orders match.
        </p>
      )}

      <div className="pointer-events-none absolute bottom-4 left-4 hidden items-center gap-2 rounded-md border bg-background px-3 py-1.5 text-body-small text-label shadow-raised @min-[600px]:flex">
        <HandIcon className="size-3.5" /> Drag to pan
      </div>
      <div className="absolute right-4 bottom-4 z-[2] flex items-center rounded-lg border bg-background p-1 shadow-overlay">
        <MapButton label="Zoom out" onClick={() => zoomBy(1 / 1.2)}>
          <MinusIcon />
        </MapButton>
        <span className="w-12 text-center text-body-small text-label tabular-nums">
          {Math.round(view.k * 100)}%
        </span>
        <MapButton label="Zoom in" onClick={() => zoomBy(1.2)}>
          <PlusIcon />
        </MapButton>
        <span aria-hidden className="h-5 w-px bg-border" />
        <button
          type="button"
          onClick={() => {
            moved.current = false
            fit(size.w)
          }}
          className="h-8 rounded-r-md px-3 text-label-small outline-none hover:bg-hover-layer focus-visible:shadow-focus-ring"
        >
          <Maximize2Icon className="mr-1.5 inline size-3.5" /> Fit
        </button>
      </div>
    </div>
  )
}

const clamp = (k: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, k))

function MapButton({
  label,
  onClick,
  children,
}: {
  label: string
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="flex size-8 items-center justify-center text-icon outline-none hover:bg-hover-layer focus-visible:shadow-focus-ring [&_svg]:size-4"
    >
      {children}
    </button>
  )
}

/** Document cards: Foundations panel radius and raised elevation. */
const cardSurface =
  "rounded-lg border bg-(--aia-elevation-surface-raised) shadow-raised"
const card = cn(
  cardSurface,
  "flex h-full w-full flex-col justify-center px-3 py-2 text-left outline-none transition-colors hover:border-(--aia-border-bold) focus-visible:shadow-focus-ring motion-reduce:transition-none"
)
const picked =
  "border-(--aia-border-selected) bg-(--aia-background-selected-hovered) shadow-[inset_3px_0_0_var(--aia-border-selected)] hover:border-(--aia-border-selected)"

function Node({
  node,
  links,
  focused,
  onPick,
  onToggleLines,
  onUnfold,
  onToggleVendor,
}: {
  node: MapNode
  links: LineLink[]
  focused: boolean
  onPick: (pick: MapPick, review?: boolean) => void
  onToggleLines: (poId: string) => void
  onUnfold: (vendorId: string) => void
  onToggleVendor: (vendorId: string, open: boolean) => void
}) {
  switch (node.kind) {
    case "vendor":
      return (
        <button
          type="button"
          aria-expanded={!node.collapsed}
          title={node.collapsed ? "Show this vendor's documents" : "Fold to one row"}
          onClick={() => onToggleVendor(node.vendorId, node.collapsed)}
          className="flex h-full w-full items-center gap-2 rounded-lg border bg-(--aia-elevation-surface-raised) py-2 pr-2 pl-3 text-left shadow-raised outline-none hover:bg-(--aia-elevation-surface-raised-hovered) focus-visible:shadow-focus-ring"
        >
          <span className="flex min-w-0 flex-1 flex-col">
            <span title={vendorName(node.vendorId)} className="truncate text-heading-xsmall text-foreground">
              {vendorName(node.vendorId)}
            </span>
            <span className="truncate text-body-small text-label tabular-nums">
              {node.open
                ? `${node.open} open · ${formatINR(node.ordered).replace(/\.\d+$/, "")}`
                : "Nothing open"}
            </span>
          </span>
          {node.collapsed ? (
            <ChevronRightIcon className="size-4 shrink-0 text-icon" />
          ) : (
            <ChevronDownIcon className="size-4 shrink-0 text-icon" />
          )}
        </button>
      )
    case "summary":
      return (
        <button
          type="button"
          onClick={() => onToggleVendor(node.vendorId, true)}
          className="flex h-full w-full items-center rounded-lg border bg-(--aia-elevation-surface-raised) px-3 text-left text-body-small text-label tabular-nums outline-none hover:border-(--aia-border-bold) hover:text-foreground focus-visible:shadow-focus-ring"
        >
          <span className="truncate">{node.text}</span>
        </button>
      )
    case "pay":
      return (
        <div
          className={cn(
            "flex h-full items-center gap-2 rounded-lg border px-3 text-body-small tabular-nums",
            node.tone === "wait"
              ? "border-(--aia-border-warning) bg-(--aia-background-warning) text-(--aia-text-warning)"
              : node.tone === "done"
                ? "bg-(--aia-elevation-surface-raised) text-foreground"
                : "border-dashed border-(--aia-border-bold) bg-(--aia-elevation-surface-raised) text-label"
          )}
        >
          <span
            aria-hidden
            className={cn(
              "size-1.5 shrink-0 rounded-full",
              node.tone === "done"
                ? "bg-(--aia-icon-success)"
                : node.tone === "wait"
                  ? "bg-(--aia-icon-warning)"
                  : "bg-(--aia-icon-disabled)"
            )}
          />
          <span className="truncate">{node.text}</span>
        </div>
      )
    case "gap":
      return (
        <div
          className={cn(
            "flex h-full items-center rounded-lg border border-dashed px-3 text-body-small tabular-nums",
            node.tone === "over"
              ? "border-(--aia-border-danger) bg-(--aia-background-danger) text-(--aia-text-danger)"
              : node.tone === "wait"
                ? "border-(--aia-border-warning) bg-(--aia-background-warning) text-(--aia-text-warning)"
                : "border-(--aia-border-bold) bg-(--aia-elevation-surface-raised) text-label"
          )}
        >
          <span className="truncate">{node.text}</span>
        </div>
      )
    case "via":
      // The branch's own dashes run across; the label sits on them.
      return (
        <div className="relative flex h-full items-center justify-center">
          <span
            aria-hidden
            className={cn(
              "absolute inset-x-0 top-1/2 border-t-[1.5px] border-dashed",
              node.tone === "over"
                ? "border-(--aia-icon-danger)"
                : node.tone === "wait"
                  ? "border-(--aia-icon-warning)"
                  : "border-(--aia-border-bold)"
            )}
          />
          <span
            className={cn(
              "relative max-w-full truncate rounded-sm bg-(--aia-elevation-surface-sunken) px-1.5 text-body-small tabular-nums",
              INK[node.tone]
            )}
          >
            {node.text}
          </span>
        </div>
      )
    case "fold":
      return (
        <button
          type="button"
          onClick={() => onUnfold(node.vendorId)}
          className="flex h-full w-full items-center gap-1.5 rounded-md px-3 text-body-small text-label outline-none hover:bg-hover-layer hover:text-foreground focus-visible:shadow-focus-ring"
        >
          <ChevronRightIcon className="size-3.5" />
          {node.count} finished {node.count === 1 ? "order" : "orders"}
        </button>
      )
    case "po": {
      const status = statusOf(node.po, links)
      return (
        <div
          className={cn(
            cardSurface, "flex h-full flex-col overflow-hidden",
            focused && picked
          )}
        >
          <div
            className="flex shrink-0 items-stretch"
            style={{ height: SIZE.h }}
          >
            <button
              type="button"
              aria-current={focused || undefined}
              onClick={() => onPick({ kind: "po", id: node.id })}
              className="flex min-w-0 flex-1 flex-col justify-center py-2 pl-3 text-left outline-none hover:bg-hover-layer focus-visible:shadow-focus-ring"
            >
              <span className="truncate text-body-medium-strong text-foreground tabular-nums">
                {node.po.poNo}
              </span>
              <StatusCell status={status} />
              <Left text={node.left} />
            </button>
            <button
              type="button"
              aria-expanded={node.opened}
              aria-label={
                node.opened
                  ? `Hide lines of ${node.po.poNo}`
                  : `Show lines of ${node.po.poNo}`
              }
              title={node.opened ? "Hide lines" : "Show lines"}
              onClick={() => onToggleLines(node.id)}
              className="flex w-8 shrink-0 items-center justify-center text-icon outline-none hover:bg-hover-layer focus-visible:shadow-focus-ring"
            >
              {node.opened ? (
                <ChevronDownIcon className="size-4" />
              ) : (
                <ChevronRightIcon className="size-4" />
              )}
            </button>
          </div>
          {node.opened && (
            <ul className="border-t py-1">
              {node.lines.map((line) => {
                const master = findOption(itemMasters, line.itemId)
                return (
                  <li
                    key={line.lineId}
                    className="flex items-center gap-2 px-3 text-body-small"
                    style={{ height: SIZE.line }}
                  >
                    <span
                      className="min-w-0 flex-1 truncate"
                      title={master?.label}
                    >
                      {master?.label ?? "—"}
                    </span>
                    <span className="shrink-0 text-label tabular-nums">
                      {line.ordered.toLocaleString("en-IN")} {master?.unit}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )
    }
    case "grn":
      return (
        <button
          type="button"
          aria-current={focused || undefined}
          onClick={() => onPick({ kind: "grn", id: node.id })}
          className={cn(card, focused && picked)}
        >
          <span className="truncate text-body-medium-strong text-foreground tabular-nums">
            {node.grn.grnNo}
          </span>
          <ReceiptStatusCell status={receiptStatus(node.grn, links)} />
          <Left text={node.left} />
        </button>
      )
    case "bill":
      return (
        <button
          type="button"
          aria-current={focused || undefined}
          onClick={() => onPick({ kind: "bill", id: node.id }, node.review)}
          className={cn(
            card,
            node.review && "border-dashed border-(--aia-border-bold)",
            focused && picked
          )}
        >
          <span className="flex items-baseline justify-between gap-2">
            <span className="shrink-0 text-body-medium-strong text-foreground tabular-nums">
              {node.bill.voucherNo}
            </span>
            <span className="min-w-0 truncate text-body-small text-label tabular-nums">
              {formatINR(node.bill.amount).replace(/\.\d+$/, "")}
            </span>
          </span>
          {node.review ? (
            <DotLabel tone="warning">In review</DotLabel>
          ) : (
            <DotLabel tone="success">Approved</DotLabel>
          )}
          <Left
            text={node.note.text}
            tone={node.note.tone}
            title={node.note.detail.join("\n") || undefined}
          />
        </button>
      )
  }
}

/** A card's third line: what's still open on it, or what's off. */
function Left({
  text,
  tone = "quiet",
  title,
}: {
  text: string
  tone?: "quiet" | "amber" | "red"
  title?: string
}) {
  if (!text) return null
  return (
    <span
      title={title ?? text}
      className={cn(
        "flex min-w-0 items-center gap-1 text-body-small tabular-nums",
        tone === "red"
          ? "text-(--aia-text-danger)"
          : tone === "amber"
            ? "text-(--aia-text-warning)"
            : "text-muted-foreground"
      )}
    >
      {tone !== "quiet" && (
        <TriangleAlertIcon aria-hidden className="size-3 shrink-0" />
      )}
      <span className="truncate">{text}</span>
    </span>
  )
}
