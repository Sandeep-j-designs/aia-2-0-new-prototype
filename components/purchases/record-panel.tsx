"use client"

import * as React from "react"
import { toast } from "sonner"

import { cn } from "@/lib/utils"
import { formatINR } from "@/lib/format"
import type { PurchaseBill } from "@/lib/purchases/bills"
import {
  ChevronDownIcon,
  ChevronUpIcon,
  MaximizeIcon,
  MinimizeIcon,
  PencilIcon,
  Trash2Icon,
  XIcon,
} from "@/components/icons"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { MastersProvider } from "@/components/purchase-voucher/masters-provider"
import { PurchaseVoucherForm } from "@/components/purchase-voucher/purchase-voucher-form"
import {
  OrderMatchCard,
  resolveMatch,
  withMatch,
} from "@/components/purchase-orders/order-match-card"
import { useOrders } from "@/components/purchase-orders/orders-provider"
import { BillDocument } from "./bill-document"
import { useBills } from "./bills-provider"
import { DotLabel, SYNC } from "./statuses"

/** The toolbars' crossfade: in on the enter curve, out a touch faster. */
const FADE =
  "transition-opacity duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"

/** The docked width; the list keeps a gutter this wide (purchases-page). */
export const DOCKED_WIDTH = "clamp(560px, 52cqw, 880px)"
/** What the panel gains on expanding, less the divider: the form keeps its
    docked width with the bill beside it. */
const DOC_WIDTH = `calc(100cqw - ${DOCKED_WIDTH} - 1px)`
/** The form's docked width (the panel less its gutters, border and the
    divider), held while the bill is beside it. */
const FORM_WIDTH = `calc(${DOCKED_WIDTH} - 51px)`
/** Panel width and document reveal move as one, on a drawer curve. */
const SLIDE =
  "transition-[width] duration-[320ms] ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none"
const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches
const clampDoc = (width: number, room: number) =>
  Math.round(Math.min(Math.max(width, 280), room * 0.6))

/** Matches the exit animation below. */
const EXIT_MS = 150
const FORM_ID = "record-panel-form"

/**
 * An approved bill, docked beside All bills — the table stays where it was,
 * narrowed, with this row lit (AIA 2.0's record panel, components/inbox/v2/
 * record-panel.tsx). The toolbar sits on the panel's tinted ground and the
 * voucher on a sheet above it, so the controls never compete with the
 * record. The voucher reads through its own form, flattened; Edit gives the
 * controls back in place.
 *
 * Up and Down move through the table's rows (the keys do the same while
 * focus is in the panel); expand gives the record the full width.
 */
export function RecordPanel({
  bill,
  rows,
  onOpen,
  onClose,
  onDelete,
  expanded,
  onExpandedChange,
}: {
  bill: PurchaseBill
  /** All bills' rows, in the order the table shows them. */
  rows: PurchaseBill[]
  onOpen: (bill: PurchaseBill) => void
  /** Back to the table at full width. */
  onClose: () => void
  onDelete: (bill: PurchaseBill) => void
  expanded: boolean
  onExpandedChange: (expanded: boolean) => void
}) {
  const store = useBills()
  const orders = useOrders()
  const [editing, setEditing] = React.useState(false)
  const [leaving, setLeaving] = React.useState(false)
  const [confirming, setConfirming] = React.useState(false)
  // Bumped on Cancel: the form starts over from the bill as it is stored.
  const [version, setVersion] = React.useState(0)
  const scroller = React.useRef<HTMLDivElement>(null)

  // Each bill opens at its top, reading.
  const [shownId, setShownId] = React.useState(bill.id)
  if (shownId !== bill.id) {
    setShownId(bill.id)
    setEditing(false)
  }

  const at = rows.findIndex((row) => row.id === bill.id)
  const step = (by: number) => {
    if (editing) return
    const next = rows[at + by]
    if (next) onOpen(next)
  }

  const close = () => {
    if (leaving) return
    setLeaving(true)
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches
    window.setTimeout(onClose, reduced ? 0 : EXIT_MS)
  }

  const hasDocument = Boolean(bill.file)
  // Leaving the edit folds the bill away with the panel, back to docked.
  const leaveEdit = () => {
    setEditing(false)
    if (expanded && hasDocument) onExpandedChange(false)
  }
  const cancelEdit = () => {
    leaveEdit()
    setVersion((v) => v + 1)
  }

  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return
      // An open dialog or menu takes Escape for itself.
      if (
        document.querySelector(
          "[role=dialog], [role=alertdialog], [role=menu], [role=listbox]"
        )
      )
        return
      // Escape leaves the edit first, the panel second.
      if (editing) cancelEdit()
      else close()
    }
    // Capture: a control further in can stop Escape from bubbling, and the
    // check above already lets an open dialog or menu keep it.
    window.addEventListener("keydown", onKey, true)
    return () => window.removeEventListener("keydown", onKey, true)
  })

  const sync = SYNC[bill.syncStatus]
  const SyncIcon = sync.icon
  // Docked, there is no room for the bill beside the form: it comes in only
  // when the panel is expanded and the voucher is being edited.
  const showDocument = editing && expanded && hasDocument
  // Mounted, folded, from the first Edit on, so the slide only has to move
  // it: a viewer laying out its page in the slide's first frame stutters.
  const [docMounted, setDocMounted] = React.useState(false)
  if (editing && hasDocument && !docMounted) setDocMounted(true)
  // A width someone dragged the divider to; until then the document takes
  // exactly the width the panel gains on expanding, so the form beside it
  // keeps its width and nothing in it moves.
  const [docWidth, setDocWidth] = React.useState<number | null>(null)
  const [dragging, setDragging] = React.useState(false)
  const docColumn = React.useRef<HTMLDivElement>(null)
  const panelRef = React.useRef<HTMLElement>(null)
  const docSize = docWidth != null ? `${docWidth}px` : DOC_WIDTH

  // While the panel's width is moving it drives the reveal, so the form
  // holds its width (no transition of its own) until the move ends — on the
  // way out too, or the form would snap wide as it starts closing. With the
  // panel standing still (already expanded), the form's width animates.
  const [shownExpanded, setShownExpanded] = React.useState(expanded)
  const [moving, setMoving] = React.useState(false)
  // Read in this same render: the move starts now, not on the next one.
  const startsMoving = shownExpanded !== expanded && !prefersReducedMotion()
  if (shownExpanded !== expanded) {
    setShownExpanded(expanded)
    if (startsMoving) setMoving(true)
  }
  const panelMoving = moving || startsMoving
  const [hold, setHold] = React.useState(false)
  if (showDocument && !hold) setHold(true)
  if (!showDocument && hold && !panelMoving) setHold(false)

  function startDrag(event: React.PointerEvent) {
    if (event.button !== 0 || !docColumn.current) return
    event.preventDefault()
    const startX = event.clientX
    const start = docColumn.current.getBoundingClientRect().width
    const room = panelRef.current?.getBoundingClientRect().width ?? 1200
    setDragging(true)
    const move = (e: PointerEvent) =>
      setDocWidth(clampDoc(start + e.clientX - startX, room))
    const up = () => {
      setDragging(false)
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", up)
    }
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", up)
  }

  return (
    <aside
      ref={panelRef}
      aria-label="Approved voucher"
      // Over the table, not beside it: expanding grows this one box and the
      // table underneath never reflows. The list keeps a gutter the docked
      // width wide (purchases-page), so docked, the two sit side by side.
      style={{ width: expanded ? "100cqw" : DOCKED_WIDTH }}
      onTransitionEnd={(event) => {
        if (
          event.target === event.currentTarget &&
          event.propertyName === "width"
        )
          setMoving(false)
      }}
      onKeyDown={(event) => {
        const target = event.target as HTMLElement
        if (target.closest("input, textarea, [role=combobox], [role=menu]"))
          return
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault()
          step(event.key === "ArrowDown" ? 1 : -1)
        }
      }}
      className={cn(
        // The ground: a soft blue (proposed Foundations token, globals.css)
        // so the white sheet lifts off it.
        "absolute inset-y-0 right-0 z-(--aia-layer-panel) flex min-h-0 min-w-0 flex-col border-l bg-(--aia-elevation-surface-ground)",
        !dragging && SLIDE,
        "animate-in duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] fade-in-0 slide-in-from-right-6 motion-reduce:animate-none",
        leaving &&
          "animate-out duration-150 fade-out-0 fill-mode-forwards slide-out-to-right-6"
      )}
    >
      {/* Two toolbars in one slot, crossfading: reading tools and the edit
          bar never shift the sheet below. */}
      {/* Editing, the bar turns white, a header over the form: the same
          slot and height, so nothing below moves. */}
      <div
        className={cn(
          "grid h-14 shrink-0 items-center border-b px-6 transition-[background-color,border-color] duration-200 motion-reduce:transition-none [&>*]:[grid-area:1/1]",
          editing ? "bg-background" : "border-transparent"
        )}
      >
        <div
          inert={editing}
          className={cn(
            FADE,
            "flex items-center justify-between gap-3",
            editing && "opacity-0"
          )}
        >
          <div className="flex items-center gap-1.5">
            <ToolButton
              label="Previous bill"
              disabled={at <= 0}
              onClick={() => step(-1)}
            >
              <ChevronUpIcon />
            </ToolButton>
            <ToolButton
              label="Next bill"
              disabled={at < 0 || at >= rows.length - 1}
              onClick={() => step(1)}
            >
              <ChevronDownIcon />
            </ToolButton>
            <span aria-hidden className="mx-1.5 h-5 w-px bg-border" />
            <ToolButton label="Edit bill" onClick={() => setEditing(true)}>
              <PencilIcon />
            </ToolButton>
            <ToolButton
              label="Delete bill"
              danger
              onClick={() => setConfirming(true)}
            >
              <Trash2Icon />
            </ToolButton>
            <Tooltip>
              <TooltipTrigger asChild>
                <span
                  tabIndex={0}
                  aria-label={sync.label}
                  className="grid size-8 place-items-center rounded-full outline-none focus-visible:shadow-focus-ring"
                >
                  <SyncIcon
                    className={cn(
                      "size-4",
                      sync.iconTone,
                      bill.syncStatus === "syncing" && "animate-pulse"
                    )}
                  />
                </span>
              </TooltipTrigger>
              <TooltipContent side="bottom">
                {bill.syncStatus === "failed" && bill.syncError
                  ? `${sync.label}: ${bill.syncError}`
                  : sync.label}
              </TooltipContent>
            </Tooltip>
          </div>
          <div className="flex items-center gap-1.5">
            <ToolButton
              label={expanded ? "Show the table" : "Expand to full width"}
              onClick={() => onExpandedChange(!expanded)}
            >
              {expanded ? <MinimizeIcon /> : <MaximizeIcon />}
            </ToolButton>
            <ToolButton label="Close" onClick={close}>
              <XIcon />
            </ToolButton>
          </div>
        </div>
        <div
          inert={!editing}
          className={cn(
            FADE,
            "flex items-center justify-between gap-3",
            !editing && "opacity-0"
          )}
        >
          <h2 className="text-heading-xsmall">Edit bill</h2>
          <div className="flex items-center gap-2">
            {hasDocument && !expanded ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                title="Expand to edit beside the bill"
                onClick={() => onExpandedChange(true)}
              >
                <MaximizeIcon data-icon="inline-start" />
                Show document
              </Button>
            ) : (
              <ToolButton
                label={expanded ? "Show the table" : "Expand to full width"}
                onClick={() => onExpandedChange(!expanded)}
              >
                {expanded ? <MinimizeIcon /> : <MaximizeIcon />}
              </ToolButton>
            )}
            <Button type="button" variant="outline" onClick={cancelEdit}>
              Cancel
            </Button>
            <Button type="submit" form={FORM_ID}>
              Save
            </Button>
          </div>
        </div>
      </div>

      {/* The sheet: white, inset from the panel's ground — the same frame
          reading and editing, so Edit moves nothing. */}
      <div ref={scroller} className="flex min-h-0 flex-1 flex-col px-6 pt-6 pb-6">
        <div className="flex min-h-0 flex-1 overflow-hidden rounded-xl border bg-background">
          {/* The bill takes whatever the form leaves. Opening, the form holds
              its docked width while the panel widens, so the panel's own
              width is the only thing animating and the bill is revealed in
              exact step with it. It is laid out at its final width inside a
              clip, so it slides in whole instead of re-fitting every frame. */}
          <div
            ref={docColumn}
            inert={!showDocument}
            aria-hidden={!showDocument}
            className="flex min-w-0 flex-1 justify-end overflow-hidden"
          >
            <div style={{ width: docSize }} className="h-full shrink-0">
              {docMounted && <BillDocument bill={bill} />}
            </div>
          </div>
          <DocDivider
            visible={showDocument}
            dragging={dragging}
            onPointerDown={startDrag}
            onNudge={(by) =>
              setDocWidth((width) =>
                clampDoc(
                  (width ??
                    docColumn.current?.getBoundingClientRect().width ??
                    400) + by,
                  panelRef.current?.getBoundingClientRect().width ?? 1200
                )
              )
            }
          />
          <div
            style={{
              width: !hold
                ? "calc(100% - 1px)"
                : docWidth != null
                  ? `calc(100% - ${docWidth + 1}px)`
                  : FORM_WIDTH,
            }}
            className={cn(
              "flex min-w-0 shrink-0 flex-col",
              !dragging && !panelMoving && SLIDE
            )}
          >
            <MastersProvider>
              <PurchaseVoucherForm
                key={bill.id}
                resetKey={version}
                embedded
                reading={!editing}
                formId={FORM_ID}
                defaultValues={bill.voucher}
                intro={
                  // The record's name over its form; on Edit it crossfades
                  // into the mode bar in the same slot.
                  <header className="flex items-center gap-3 border-b pb-5">
                    <h1 className="truncate text-heading-xlarge font-light">
                      {bill.voucherNo}
                    </h1>
                    <DotLabel tone="success">Approved</DotLabel>
                    <span className="ml-auto text-heading-medium tabular-nums">
                      {formatINR(bill.amount)}
                    </span>
                  </header>
                }
                matching={<OrderMatchCard billId={bill.id} />}
                onSubmit={(voucher) => {
                  // An edit re-links: the flags show on the card as it's
                  // edited, so saving doesn't ask again.
                  const match = resolveMatch(orders, voucher, bill.id)
                  const linked = withMatch(voucher, match)
                  store.approve(bill.id, linked)
                  orders.linkBill(
                    {
                      id: bill.id,
                      voucherNo: linked.voucherNo,
                      date: linked.billDate,
                    },
                    linked,
                    linked.orderId,
                    match.pairs
                  )
                  leaveEdit()
                  toast.success(`${voucher.voucherNo} saved`, {
                    description:
                      bill.syncStatus === "synced"
                        ? "Sync it to Tally again to update the voucher there."
                        : "Ready to sync to Tally.",
                  })
                }}
              />
            </MastersProvider>
          </div>
        </div>
      </div>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {bill.voucherNo}?</AlertDialogTitle>
            <AlertDialogDescription>
              It&apos;s removed from Purchases. This can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => onDelete(bill)}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </aside>
  )
}

/** One round icon control in the panel's toolbar. */
function ToolButton({
  label,
  disabled,
  danger,
  onClick,
  children,
}: {
  label: string
  disabled?: boolean
  danger?: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "size-8 rounded-full text-icon hover:bg-background hover:text-foreground disabled:opacity-35 [&_svg]:size-4!",
        danger && "hover:text-destructive"
      )}
    >
      {children}
    </Button>
  )
}

/**
 * The divider between the bill and the form, as the review screen draws it
 * (pane-resizer): a hairline with a slim pill, brand while hovered, focused
 * or dragged. Drag it, or nudge it with the arrow keys.
 */
function DocDivider({
  visible,
  dragging,
  onPointerDown,
  onNudge,
}: {
  visible: boolean
  dragging: boolean
  onPointerDown: (event: React.PointerEvent) => void
  onNudge: (by: number) => void
}) {
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize the bill"
      tabIndex={visible ? 0 : -1}
      data-dragging={dragging || undefined}
      onPointerDown={onPointerDown}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault()
          event.stopPropagation()
          onNudge(event.key === "ArrowLeft" ? -24 : 24)
        }
      }}
      className={cn(
        "group/divider relative flex w-px shrink-0 cursor-col-resize touch-none items-center justify-center bg-border transition-[background-color,opacity] duration-150 outline-none after:absolute after:inset-y-0 after:left-1/2 after:w-3 after:-translate-x-1/2 hover:bg-primary focus-visible:bg-primary data-dragging:bg-primary",
        !visible && "pointer-events-none opacity-0"
      )}
    >
      <span
        aria-hidden
        className="z-10 h-7 w-1 shrink-0 rounded-full bg-(--aia-border-bold) transition-[height,background-color] duration-150 group-hover/divider:h-10 group-hover/divider:bg-primary group-focus-visible/divider:h-10 group-focus-visible/divider:bg-primary group-data-dragging/divider:h-10 group-data-dragging/divider:bg-primary motion-reduce:transition-none"
      />
    </div>
  )
}
