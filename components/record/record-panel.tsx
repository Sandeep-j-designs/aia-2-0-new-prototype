"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import {
  ChevronDownIcon,
  ChevronUpIcon,
  MaximizeIcon,
  MinimizeIcon,
  PencilIcon,
  XIcon,
} from "@/components/icons"
import { Button } from "@/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { SYNC } from "@/components/purchases/statuses"

/** The toolbars' crossfade: in on the enter curve, out a touch faster. */
const FADE =
  "transition-opacity duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"

/** The docked width; the list keeps a gutter this wide (RecordLayout).
    Dragging the panel's left edge sets --record-docked on the shared
    container, so the panel and the list's gutter move as one. */
export const DOCKED_WIDTH = "var(--record-docked, clamp(560px, 52cqw, 880px))"
/** Dragged widths stay between these: the form keeps two columns, the
    list keeps its first columns readable on a 1280 laptop. */
const DOCKED_MIN = 480
const LIST_MIN = 440
const DOCKED_KEY = "aia.record-docked-width"
const dockedValue = (px: number) =>
  `clamp(${DOCKED_MIN}px, ${Math.round(px)}px, max(${DOCKED_MIN}px, calc(100cqw - ${LIST_MIN}px)))`
function setDocked(container: HTMLElement | null, px: number | null) {
  if (!container) return
  if (px == null) container.style.removeProperty("--record-docked")
  else container.style.setProperty("--record-docked", dockedValue(px))
}
/** What the panel gains on expanding, less the divider: the form keeps its
    docked width with the document beside it. */
const DOC_WIDTH = `calc(100cqw - ${DOCKED_WIDTH} - 1px)`
/** The form's docked width (the panel less its left border), held while
    the document is beside it. Document + divider + form fill the panel. */
const FORM_WIDTH = `calc(${DOCKED_WIDTH} - 1px)`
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

/**
 * A list and, when one of its records is open, the record panel beside it.
 * Docked, the list keeps a gutter as wide as the panel so the two sit side
 * by side; expanded, the panel simply covers it. Every list in the
 * prototype opens its records this way.
 */
export function RecordLayout({
  open,
  children,
  panel,
}: {
  /** A record is open: the list makes room for the panel. */
  open: boolean
  /** The list, its pager included. */
  children: React.ReactNode
  panel: React.ReactNode
}) {
  return (
    // A size container: the panel's widths are fractions of this row.
    <div className="@container relative flex min-h-0 flex-1">
      <div
        style={open ? { paddingRight: DOCKED_WIDTH } : undefined}
        className="flex min-w-0 flex-1 flex-col"
      >
        {children}
      </div>
      {panel}
    </div>
  )
}

/**
 * One record, docked beside its list — the table stays where it was,
 * narrowed, with this row lit (AIA 2.0's record panel, components/inbox/v2/
 * record-panel.tsx). The toolbar sits on the panel's tinted ground and the
 * record on a sheet above it, so the controls never compete with it. The
 * record reads through its own form, flattened; Edit gives the controls
 * back in place.
 *
 * Up and Down move through the table's rows (the keys do the same while
 * focus is in the panel); expand gives the record the full width.
 */
export function RecordPanel({
  label,
  noun,
  at,
  count,
  onStep,
  onClose,
  expanded,
  onExpandedChange,
  editing,
  onEdit,
  onCancelEdit,
  formId,
  tools,
  actions,
  document,
  children,
}: {
  /** What the panel is, for assistive tech: "Approved voucher". */
  label: string
  /** What a row is, in the controls' names: "bill", "order". */
  noun: string
  /** This record's place in the table's rows, and how many there are. */
  at: number
  count: number
  /** Opens the row this many places away. */
  onStep: (by: number) => void
  /** Back to the table at full width. */
  onClose: () => void
  expanded: boolean
  onExpandedChange: (expanded: boolean) => void
  editing: boolean
  /** Left out where the record can't be edited here: no pencil. */
  onEdit?: () => void
  onCancelEdit: () => void
  /** The form the edit bar's Save submits. */
  formId: string
  /** The record's own tools, after the pencil: delete, more, sync. */
  tools?: React.ReactNode
  /** Its next step, before expand: Record receipt. */
  actions?: React.ReactNode
  /**
   * The source document. Editing on the expanded panel, it comes in beside
   * the form; docked, there is no room for it.
   */
  document?: React.ReactNode
  /** The record: its form, flattened while reading. */
  children: React.ReactNode
}) {
  const [leaving, setLeaving] = React.useState(false)
  const hasDocument = Boolean(document)

  const step = (by: number) => {
    if (editing) return
    const next = at + by
    if (at >= 0 && next >= 0 && next < count) onStep(by)
  }

  const close = () => {
    if (leaving) return
    setLeaving(true)
    window.setTimeout(onClose, prefersReducedMotion() ? 0 : EXIT_MS)
  }

  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return
      // An open dialog or menu takes Escape for itself.
      if (
        globalThis.document.querySelector(
          "[role=dialog], [role=alertdialog], [role=menu], [role=listbox]"
        )
      )
        return
      // Escape leaves the edit first, the panel second.
      if (editing) onCancelEdit()
      else close()
    }
    // Capture: a control further in can stop Escape from bubbling, and the
    // check above already lets an open dialog or menu keep it.
    window.addEventListener("keydown", onKey, true)
    return () => window.removeEventListener("keydown", onKey, true)
  })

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
  const [resizing, setResizing] = React.useState(false)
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

  // The width someone last dragged the panel to, kept across visits.
  React.useLayoutEffect(() => {
    let saved: number | null = null
    try {
      saved = Number(localStorage.getItem(DOCKED_KEY)) || null
    } catch {}
    if (saved) setDocked(panelRef.current?.parentElement ?? null, saved)
  }, [])

  function saveDocked(px: number | null) {
    try {
      if (px == null) localStorage.removeItem(DOCKED_KEY)
      else localStorage.setItem(DOCKED_KEY, String(Math.round(px)))
    } catch {}
  }

  /** Drag the panel's left edge: the panel and the list's gutter follow. */
  function startResize(event: React.PointerEvent) {
    const panel = panelRef.current
    if (event.button !== 0 || !panel) return
    event.preventDefault()
    const container = panel.parentElement
    const startX = event.clientX
    const start = panel.getBoundingClientRect().width
    const room = container?.getBoundingClientRect().width ?? 1200
    const clamp = (px: number) =>
      Math.min(Math.max(px, DOCKED_MIN), Math.max(DOCKED_MIN, room - LIST_MIN))
    let width = start
    setResizing(true)
    const move = (e: PointerEvent) => {
      width = clamp(start - (e.clientX - startX))
      setDocked(container, width)
    }
    const up = () => {
      setResizing(false)
      saveDocked(width)
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", up)
    }
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", up)
  }

  function nudgeDocked(by: number) {
    const panel = panelRef.current
    if (!panel) return
    const room = panel.parentElement?.getBoundingClientRect().width ?? 1200
    const width = Math.min(
      Math.max(panel.getBoundingClientRect().width + by, DOCKED_MIN),
      Math.max(DOCKED_MIN, room - LIST_MIN)
    )
    setDocked(panel.parentElement, width)
    saveDocked(width)
  }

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

  const expandTool = (
    <ToolButton
      label={expanded ? "Show the table" : "Expand to full width"}
      onClick={() => onExpandedChange(!expanded)}
    >
      {expanded ? <MinimizeIcon /> : <MaximizeIcon />}
    </ToolButton>
  )

  return (
    <aside
      ref={panelRef}
      aria-label={label}
      // Over the table, not beside it: expanding grows this one box and the
      // table underneath never reflows. The list keeps a gutter the docked
      // width wide (RecordLayout), so docked, the two sit side by side.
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
        // One white surface, docked edge to edge; the left border separates
        // it from the list.
        "absolute inset-y-0 right-0 z-(--aia-layer-panel) flex min-h-0 min-w-0 flex-col border-l bg-background",
        // Off while dragging, explicitly: animate-in's duration-300 would
        // otherwise turn the default `transition: all` on and the width
        // would trail the pointer.
        !dragging && !resizing ? SLIDE : "transition-none",
        "animate-in duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] fade-in-0 slide-in-from-right-6 motion-reduce:animate-none",
        leaving &&
          "animate-out duration-150 fade-out-0 fill-mode-forwards slide-out-to-right-6"
      )}
    >
      {!expanded && (
        <PanelEdge
          dragging={resizing}
          onPointerDown={startResize}
          onNudge={nudgeDocked}
          onReset={() => {
            setDocked(panelRef.current?.parentElement ?? null, null)
            saveDocked(null)
          }}
        />
      )}
      {/* Two toolbars in one slot, crossfading: reading tools and the edit
          bar never shift the sheet below. */}
      {/* Editing, the bar turns white, a header over the form: the same
          slot and height, so nothing below moves. */}
      <div
        className={cn(
          "grid h-14 shrink-0 items-center border-b bg-background px-6 [&>*]:[grid-area:1/1]"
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
              label={`Previous ${noun}`}
              disabled={at <= 0}
              onClick={() => step(-1)}
            >
              <ChevronUpIcon />
            </ToolButton>
            <ToolButton
              label={`Next ${noun}`}
              disabled={at < 0 || at >= count - 1}
              onClick={() => step(1)}
            >
              <ChevronDownIcon />
            </ToolButton>
            {(onEdit || tools) && (
              <span aria-hidden className="mx-1.5 h-5 w-px bg-border" />
            )}
            {onEdit && (
              <ToolButton label={`Edit ${noun}`} onClick={onEdit}>
                <PencilIcon />
              </ToolButton>
            )}
            {tools}
          </div>
          <div className="flex items-center gap-1.5">
            {actions}
            {expandTool}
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
          <h2 className="text-heading-xsmall">Edit {noun}</h2>
          <div className="flex items-center gap-2">
            {hasDocument && !expanded ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                title={`Expand to edit beside the ${noun}`}
                onClick={() => onExpandedChange(true)}
              >
                <MaximizeIcon data-icon="inline-start" />
                Show document
              </Button>
            ) : (
              expandTool
            )}
            <Button type="button" variant="outline" onClick={onCancelEdit}>
              Cancel
            </Button>
            <Button type="submit" form={formId}>
              Save
            </Button>
          </div>
        </div>
      </div>

      {/* The sheet fills the panel under the toolbar — the same frame
          reading and editing, so Edit moves nothing. */}
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1 overflow-hidden bg-background">
          {/* The document takes whatever the form leaves. Opening, the form
              holds its docked width while the panel widens, so the panel's
              own width is the only thing animating and the document is
              revealed in exact step with it. It is laid out at its final
              width inside a clip, so it slides in whole instead of
              re-fitting every frame. */}
          {hasDocument && (
            <>
              <div
                ref={docColumn}
                inert={!showDocument}
                aria-hidden={!showDocument}
                className="flex min-w-0 flex-1 justify-end overflow-hidden"
              >
                <div style={{ width: docSize }} className="h-full shrink-0">
                  {docMounted && document}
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
            </>
          )}
          <div
            style={{
              width: !hasDocument
                ? "100%"
                : !hold
                  ? "calc(100% - 1px)"
                  : docWidth != null
                    ? `calc(100% - ${docWidth + 1}px)`
                    : FORM_WIDTH,
            }}
            className={cn(
              "flex min-w-0 shrink-0 flex-col",
              !dragging && !panelMoving ? SLIDE : "transition-none"
            )}
          >
            {children}
          </div>
        </div>
      </div>
    </aside>
  )
}

/**
 * Where an expanded panel goes back to docked when an edit ends: the
 * document folds away with it.
 */
export function useRecordEditing({
  recordId,
  expanded,
  onExpandedChange,
  hasDocument = false,
}: {
  recordId: string
  expanded: boolean
  onExpandedChange: (expanded: boolean) => void
  hasDocument?: boolean
}) {
  const [editing, setEditing] = React.useState(false)
  // Bumped on Cancel: the form starts over from the record as it is stored.
  const [version, setVersion] = React.useState(0)
  // Each record opens at its top, reading.
  const [shownId, setShownId] = React.useState(recordId)
  if (shownId !== recordId) {
    setShownId(recordId)
    setEditing(false)
  }
  const leaveEdit = () => {
    setEditing(false)
    if (expanded && hasDocument) onExpandedChange(false)
  }
  return {
    editing,
    version,
    startEdit: () => setEditing(true),
    leaveEdit,
    cancelEdit: () => {
      leaveEdit()
      setVersion((v) => v + 1)
    },
  }
}

/** One round icon control in the panel's toolbar. */
export function ToolButton({
  label,
  danger,
  className,
  ...props
}: React.ComponentProps<typeof Button> & {
  label: string
  danger?: boolean
}) {
  // Rest props: a menu trigger (asChild) hands its state and handlers down.
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={label}
      title={label}
      {...props}
      className={cn(
        "size-8 rounded-full text-icon hover:bg-accent hover:text-foreground disabled:opacity-35 [&_svg]:size-4!",
        danger && "hover:text-destructive",
        className
      )}
    />
  )
}

/** The record's Tally sync state, as an icon with its reason on hover. */
export function SyncTool({
  status,
  error,
}: {
  status: keyof typeof SYNC
  error?: string
}) {
  const sync = SYNC[status]
  const SyncIcon = sync.icon
  return (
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
              status === "syncing" && "animate-pulse"
            )}
          />
        </span>
      </TooltipTrigger>
      <TooltipContent side="bottom">
        {status === "failed" && error ? `${sync.label}: ${error}` : sync.label}
      </TooltipContent>
    </Tooltip>
  )
}

/**
 * The divider between the document and the form, as the review screen draws
 * it (pane-resizer): a hairline with a slim pill, brand while hovered,
 * focused or dragged. Drag it, or nudge it with the arrow keys.
 */
/**
 * The docked panel's left edge, as a resize handle: the border turns brand
 * with the divider's pill while hovered, focused or dragged. Drag it, nudge
 * it with the arrow keys, or double-click to go back to the default width.
 */
function PanelEdge({
  dragging,
  onPointerDown,
  onNudge,
  onReset,
}: {
  dragging: boolean
  onPointerDown: (event: React.PointerEvent) => void
  onNudge: (by: number) => void
  onReset: () => void
}) {
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize the panel"
      tabIndex={0}
      data-dragging={dragging || undefined}
      onPointerDown={onPointerDown}
      onDoubleClick={onReset}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault()
          event.stopPropagation()
          onNudge(event.key === "ArrowLeft" ? 24 : -24)
        }
      }}
      className="group/edge absolute inset-y-0 -left-px z-20 flex w-px cursor-col-resize touch-none items-center justify-center transition-colors duration-150 outline-none after:absolute after:inset-y-0 after:left-1/2 after:w-3 after:-translate-x-1/2 hover:bg-primary focus-visible:bg-primary data-dragging:bg-primary"
    >
      <span
        aria-hidden
        className="h-7 w-1 shrink-0 rounded-full bg-(--aia-border-bold) opacity-0 transition-[height,background-color,opacity] duration-150 group-hover/edge:h-10 group-hover/edge:bg-primary group-hover/edge:opacity-100 group-focus-visible/edge:h-10 group-focus-visible/edge:bg-primary group-focus-visible/edge:opacity-100 group-data-dragging/edge:h-10 group-data-dragging/edge:bg-primary group-data-dragging/edge:opacity-100 motion-reduce:transition-none"
      />
    </div>
  )
}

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
      aria-label="Resize the document"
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
