"use client"

import * as React from "react"
import { format } from "date-fns"

import { cn } from "@/lib/utils"
import { formatINR } from "@/lib/format"
import {
  branches,
  company,
  formatAddress,
  items as itemMasters,
  ledgers as ledgerMasters,
  vendors,
} from "@/lib/purchase-voucher/masters"
import type { BillFile, PurchaseBill } from "@/lib/purchases/bills"
import { computeTotals } from "@/lib/purchase-voucher/totals"
import type { PurchaseVoucher } from "@/lib/purchase-voucher/schema"
import {
  ChevronDownIcon,
  MaximizeIcon,
  MinimizeIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from "@/components/icons"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { reviewState } from "@/lib/purchases/table"
import { OrderPaper } from "@/components/voucher-desk/order-paper"
import { DotLabel, REVIEW } from "./statuses"

/** An A4 page at 72 dpi. */
const PAGE_WIDTH = 595
const PAGE_HEIGHT = 842
/** The body's padding on each side, which a fit leaves clear. */
const GUTTER = 40
const ZOOM_STEPS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4]
const ZOOM_MENU = [0.5, 0.75, 1, 1.25, 1.5, 2]

type Mode = "fit-width" | "fit-page" | "level"

/**
 * The bill as it came in, in AIA 2.0's document viewer (components/inbox/v2/
 * preview.tsx): a white card on the page canvas, the name, status and tools
 * in a bar inside it, the page as paper on the card. The prototype draws the
 * vendor's invoice from the voucher it was read into; DEV: show the uploaded
 * file from the documents endpoint instead.
 */
export function BillDocument({ bill }: { bill: PurchaseBill }) {
  const status =
    bill.status === "approved"
      ? { label: "Approved", tone: "success" as const }
      : REVIEW[reviewState(bill)]
  return (
    <DocumentViewer name={bill.file?.name} status={status}>
      {bill.file?.url ? (
        <UploadedFile file={bill.file} />
      ) : bill.status === "failed" ? (
        <BlurredPhoto />
      ) : bill.paper && bill.paper.kind !== "bill" ? (
        // Came in as an order and was posted as a bill: still that paper.
        <OrderPaper paper={bill.paper} />
      ) : (
        <InvoicePage voucher={bill.voucher as PurchaseVoucher} />
      )}
    </DocumentViewer>
  )
}

/**
 * The viewer itself, for any document: name, status, zoom and full screen
 * over an A4 page. Voucher Desk shows purchase and customer orders in it.
 */
export function DocumentViewer({
  name,
  status,
  children,
}: {
  name?: string
  status: { label: string; tone: React.ComponentProps<typeof DotLabel>["tone"] }
  /** The page, drawn at A4 width. */
  children: React.ReactNode
}) {
  const [mode, setMode] = React.useState<Mode>("fit-width")
  const [level, setLevel] = React.useState(1)
  const [fit, setFit] = React.useState({ width: 1, page: 1 })
  const [full, setFull] = React.useState(false)
  const card = React.useRef<HTMLDivElement>(null)
  const body = React.useRef<HTMLDivElement>(null)
  const page = React.useRef<HTMLDivElement>(null)
  // The page's own height at 100%: a long bill runs past one A4.
  const [natural, setNatural] = React.useState(PAGE_HEIGHT)

  // A fit is a question about the box, so it is re-asked whenever the box
  // changes: the divider, the window, full screen.
  React.useEffect(() => {
    const element = body.current
    const sheet = page.current
    if (!element || !sheet) return
    const measure = () => {
      const pageHeight = sheet.offsetHeight || PAGE_HEIGHT
      setNatural(pageHeight)
      const width = (element.clientWidth - GUTTER) / PAGE_WIDTH
      const height = (element.clientHeight - GUTTER) / pageHeight
      setFit({
        width: Math.max(0.1, width),
        page: Math.max(0.1, Math.min(width, height)),
      })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    observer.observe(sheet)
    return () => observer.disconnect()
  }, [])

  React.useEffect(() => {
    const onChange = () => {
      const on = document.fullscreenElement === card.current
      setFull(on)
      // Full screen is a different box: a fit there shows the whole page.
      setMode((m) => (m === "level" ? m : on ? "fit-page" : "fit-width"))
    }
    document.addEventListener("fullscreenchange", onChange)
    return () => document.removeEventListener("fullscreenchange", onChange)
  }, [])

  const scale =
    mode === "level" ? level : mode === "fit-width" ? fit.width : fit.page
  const setZoom = (z: number) => {
    setMode("level")
    setLevel(Math.min(4, Math.max(0.25, z)))
  }
  const step = (direction: 1 | -1) => {
    const next =
      direction > 0
        ? ZOOM_STEPS.find((z) => z > scale + 1e-4)
        : [...ZOOM_STEPS].reverse().find((z) => z < scale - 1e-4)
    if (next != null) setZoom(next)
  }

  return (
    <section
      aria-label="Bill document"
      className="flex h-full min-h-0 min-w-0 flex-col bg-muted p-5"
    >
      <div
        ref={card}
        className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border bg-card"
      >
        <header className="flex shrink-0 items-center gap-3 px-4 py-3">
          <h2
            className="min-w-0 flex-[0_1_auto] truncate text-label-small tracking-[0.1em] text-label uppercase"
            title={name}
          >
            {name ?? "No document"}
          </h2>
          <span className="mr-auto shrink-0">
            <DotLabel tone={status.tone}>{status.label}</DotLabel>
          </span>
          <div className="flex shrink-0 items-center gap-0.5">
            <ViewerAction
              label="Zoom out"
              disabled={scale <= ZOOM_STEPS[0] + 1e-4}
              onClick={() => step(-1)}
            >
              <ZoomOutIcon />
            </ViewerAction>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  title="Zoom level"
                  className="min-w-[70px] justify-between gap-1 pr-1.5 pl-2.5 text-body-medium-strong tabular-nums data-[state=open]:bg-hover"
                >
                  {Math.round(scale * 100)}%
                  <ChevronDownIcon className="size-3.5 text-icon" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="min-w-[150px]">
                <DropdownMenuRadioGroup
                  value={mode === "level" ? String(level) : mode}
                  onValueChange={(value) =>
                    value === "fit-width" || value === "fit-page"
                      ? setMode(value)
                      : setZoom(Number(value))
                  }
                >
                  <DropdownMenuRadioItem value="fit-width">
                    Fit width
                  </DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="fit-page">
                    Fit page
                  </DropdownMenuRadioItem>
                  <DropdownMenuSeparator />
                  {ZOOM_MENU.map((z) => (
                    <DropdownMenuRadioItem key={z} value={String(z)}>
                      {Math.round(z * 100)}%
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
            <ViewerAction
              label="Zoom in"
              disabled={scale >= ZOOM_STEPS[ZOOM_STEPS.length - 1] - 1e-4}
              onClick={() => step(1)}
            >
              <ZoomInIcon />
            </ViewerAction>
            <span
              aria-hidden
              className="mx-1 h-[18px] w-px shrink-0 bg-border"
            />
            <ViewerAction
              label={full ? "Exit full screen" : "Full screen"}
              onClick={() => {
                if (document.fullscreenElement) void document.exitFullscreen()
                else void card.current?.requestFullscreen()
              }}
            >
              {full ? <MinimizeIcon /> : <MaximizeIcon />}
            </ViewerAction>
          </div>
        </header>
        {/* The mat. The gutter is held open so Fit width doesn't overflow by
            the width of the scrollbar it caused. */}
        <div
          ref={body}
          className="min-h-0 flex-1 [scrollbar-gutter:stable] overflow-auto p-5"
        >
          <div
            className="mx-auto"
            style={{ width: PAGE_WIDTH * scale, height: natural * scale }}
          >
            <div
              ref={page}
              className="origin-top-left overflow-hidden rounded-sm shadow-overlay"
              style={{ width: PAGE_WIDTH, transform: `scale(${scale})` }}
            >
              {children}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

/** A header control: icon only, no chrome until you reach for it. */
function ViewerAction({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string
  onClick: () => void
  disabled?: boolean
  children: React.ReactNode
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="text-icon hover:text-foreground disabled:opacity-35 [&_svg]:size-[18px]!"
    >
      {children}
    </Button>
  )
}

const money = (value: number) => formatINR(value).replace("₹", "")

export function InvoicePage({ voucher }: { voucher: PurchaseVoucher }) {
  const vendor = vendors.find((v) => v.value === voucher.vendorId)
  const address = vendor?.addresses.find(
    (a) => a.id === voucher.billingAddressId
  )
  // A vendor not in the masters yet prints as the bill named it.
  const vendorLabel = vendor?.label ?? voucher.newVendor?.name
  const newAddress = voucher.newVendor
    ? [voucher.newVendor.address, voucher.newVendor.pincode]
        .filter(Boolean)
        .join(" ")
    : ""
  const branch = branches.find((b) => b.value === voucher.branchId)
  const totals = computeTotals(voucher)
  const lines = [
    ...(voucher.mode === "item" ? voucher.items : []).map((line) => {
      const item = itemMasters.find((i) => i.value === line.itemId)
      return {
        description: [item?.label ?? line.newItem?.name, line.description]
          .filter(Boolean)
          .join(" · "),
        hsn: line.hsn,
        qty: line.qty
          ? `${Number(line.qty).toLocaleString("en-IN")} ${item?.unit ?? line.newItem?.unit ?? ""}`
          : "",
        rate: line.rate ? money(Number(line.rate)) : "",
        amount: Number(line.amount) || 0,
      }
    }),
    ...voucher.ledgers
      .filter((line) => line.ledgerId || line.newLedger)
      .map((line) => ({
        description: [
          ledgerMasters.find((l) => l.value === line.ledgerId)?.label ??
            line.newLedger?.name,
          line.description,
        ]
          .filter(Boolean)
          .join(" · "),
        hsn: line.hsn,
        qty: "",
        rate: "",
        amount: Number(line.amount) || 0,
      })),
  ]
  const tax = voucher.gstLines.reduce(
    (sum, l) => sum + (Number(l.amount) || 0),
    0
  )
  const invoiceTotal = Math.round(totals.subTotal + tax)

  return (
    // A vendor's paper, not app chrome: fixed print colours and a serif face.
    <article className="flex min-h-[842px] flex-col gap-5 bg-white p-10 font-serif text-[11px] leading-snug text-[#1f1f1f]">
      <header className="flex items-start justify-between border-b border-[#d4d4d4] pb-4">
        <div className="flex flex-col gap-1">
          <p className="text-[17px] font-semibold tracking-tight">
            {vendorLabel ?? "—"}
          </p>
          {(address || newAddress) && (
            <p className="max-w-64 text-[#555]">
              {address ? formatAddress(address) : newAddress}
            </p>
          )}
          {(vendor?.gstin ?? (voucher.newVendor && voucher.gstin)) && (
            <p>GSTIN: {vendor?.gstin ?? voucher.gstin}</p>
          )}
        </div>
        <div className="flex flex-col items-end gap-1 text-right">
          <p className="text-[13px] font-semibold tracking-[0.12em]">
            TAX INVOICE
          </p>
          <p>Invoice no. {voucher.invoiceNo}</p>
          {voucher.billDate && (
            <p>Date {format(voucher.billDate, "dd/MM/yyyy")}</p>
          )}
          {voucher.dueDate && (
            <p>Due {format(voucher.dueDate, "dd/MM/yyyy")}</p>
          )}
        </div>
      </header>

      <section className="flex flex-col gap-0.5">
        <p className="text-[9px] tracking-[0.12em] text-[#777]">BILL TO</p>
        <p className="font-semibold">{company.name}</p>
        {branch && <p>GSTIN: {branch.description}</p>}
        <p className="text-[#555]">
          Place of supply: state {voucher.destinationState}
        </p>
      </section>

      <table className="w-full border-collapse">
        <thead>
          <tr className="border-y border-[#1f1f1f] text-left">
            <th className="py-1.5 pr-2 font-semibold">#</th>
            <th className="py-1.5 pr-2 font-semibold">Description</th>
            <th className="py-1.5 pr-2 font-semibold">HSN/SAC</th>
            <th className="py-1.5 pr-2 text-right font-semibold">Qty</th>
            <th className="py-1.5 pr-2 text-right font-semibold">Rate</th>
            <th className="py-1.5 text-right font-semibold">Amount</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((line, index) => (
            <tr key={index} className="border-b border-[#e2e2e2] align-top">
              <td className="py-1.5 pr-2">{index + 1}</td>
              <td className="py-1.5 pr-2">{line.description}</td>
              <td className="py-1.5 pr-2">{line.hsn}</td>
              <td className="py-1.5 pr-2 text-right whitespace-nowrap">
                {line.qty}
              </td>
              <td className="py-1.5 pr-2 text-right">{line.rate}</td>
              <td className="py-1.5 text-right">{money(line.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <dl className="ml-auto grid w-56 grid-cols-[1fr_auto] gap-x-4 gap-y-1">
        <dt>Taxable value</dt>
        <dd className="text-right">{money(totals.subTotal)}</dd>
        {voucher.gstLines.map((line) => (
          <React.Fragment key={line.key}>
            <dt>
              {line.key.split("-")[0].toUpperCase()} @ {line.rate}%
            </dt>
            <dd className="text-right">{money(Number(line.amount) || 0)}</dd>
          </React.Fragment>
        ))}
        <dt className={cn("border-t border-[#1f1f1f] pt-1 font-semibold")}>
          Invoice total
        </dt>
        <dd className="border-t border-[#1f1f1f] pt-1 text-right font-semibold">
          ₹{money(invoiceTotal)}
        </dd>
      </dl>

      <footer className="mt-auto flex items-end justify-between border-t border-[#d4d4d4] pt-4 text-[#555]">
        <p className="max-w-64">
          Goods once sold will not be taken back. Interest at 18% p.a. on
          payments made after the due date.
        </p>
        <p className="text-right">
          For {vendorLabel}
          <br />
          <br />
          Authorised signatory
        </p>
      </footer>
    </article>
  )
}

/** A phone photo of a bill, too soft to read. */
/** The file someone uploaded, at A4 width: a PDF in the browser's viewer. */
function UploadedFile({ file }: { file: BillFile }) {
  return /\.pdf$/i.test(file.name) ? (
    <iframe
      title={file.name}
      src={`${file.url}#toolbar=0&navpanes=0&view=FitH`}
      className="block h-[842px] w-[595px] border-0 bg-white"
    />
  ) : (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={file.url} alt={file.name} className="block w-[595px] bg-white" />
  )
}

function BlurredPhoto() {
  return (
    <div className="min-h-[842px] overflow-hidden bg-[#3a3a3a] p-6">
      <div className="flex min-h-[760px] rotate-[-2deg] flex-col gap-4 bg-[#f1ede4] p-8 blur-[2.5px]">
        <div className="h-5 w-48 rounded-xs bg-[#9a968e]" />
        <div className="h-3 w-64 rounded-xs bg-[#bdb8ae]" />
        <div className="h-3 w-40 rounded-xs bg-[#bdb8ae]" />
        <div className="mt-6 h-px bg-[#9a968e]" />
        {Array.from({ length: 9 }, (_, i) => (
          <div key={i} className="flex gap-4">
            <div className="h-3 flex-1 rounded-xs bg-[#c9c4ba]" />
            <div className="h-3 w-16 rounded-xs bg-[#c9c4ba]" />
          </div>
        ))}
        <div className="mt-6 ml-auto h-4 w-32 rounded-xs bg-[#9a968e]" />
      </div>
    </div>
  )
}
