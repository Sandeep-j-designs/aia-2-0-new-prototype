"use client"

import * as React from "react"
import { toast } from "sonner"

import { cn } from "@/lib/utils"
import type { BillFile } from "@/lib/purchases/bills"
import {
  ArrowRightIcon,
  ChevronDownIcon,
  CopyIcon,
  FileTextIcon,
  LightbulbIcon,
  MailIcon,
  MessageCircleIcon,
  ScissorsIcon,
  UploadIcon,
  XIcon,
} from "@/components/icons"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Separator } from "@/components/ui/separator"

const ACCEPT = ".pdf,.jpg,.jpeg,.png"
const MAX_MB = 10

// The company's own intake channels; purchase bills sent to either land here.
const INTAKE_EMAIL = "shakunthalam-oil@inbox.aiaccountant.app"
const INTAKE_WHATSAPP = "+91 98450 12342"

const UPLOAD_TIPS = [
  "One bill per file. For a PDF with several bills, use Split purchases.",
  "Keep the vendor’s GSTIN, bill number and date readable.",
  "Printed, handwritten and e-invoice bills are all read.",
  "Each bill waits in Needs review for you to check before it posts.",
]

type Picked = { key: string; file: BillFile; error?: string }

/** What the dialog says: Purchases asks for bills, Voucher Desk for anything. */
export type UploadCopy = {
  title: string
  description: string
  drop: string
  release: string
  choose: string
  tips: string[]
  upload: (count: number) => string
  other: string
}

const PURCHASE_COPY: UploadCopy = {
  title: "Upload purchases",
  description:
    "Each file is read into a purchase voucher and waits in Needs review.",
  drop: "Drop purchase bills here",
  release: "Release to add your bills",
  choose: "Choose purchase bills",
  tips: UPLOAD_TIPS,
  upload: (count) =>
    count > 1 ? `Upload ${count} purchases` : "Upload purchase",
  other: "Other ways to send purchase bills",
}

export const DESK_COPY: UploadCopy = {
  title: "Upload documents",
  description:
    "Each file is read, sorted by what it is, and waits in Need review.",
  drop: "Drop bills and orders here",
  release: "Release to add your documents",
  choose: "Choose documents",
  tips: [
    "Purchase bills, your purchase orders and customers’ orders can go in together.",
    "Each file is sorted by what it is. If one is sorted wrong, change Post as on its review screen.",
    "Keep the party’s GSTIN, document number and date readable.",
    "Nothing is created until you approve it in Need review.",
  ],
  upload: (count) =>
    count > 1 ? `Upload ${count} documents` : "Upload document",
  other: "Other ways to send documents",
}

/**
 * Pick or drop purchase files; each one is read into a bill for review.
 * Split mode takes one PDF holding several purchases and splits it.
 *
 * Layout follows the Voucher Desk upload dialog (AIA - Prototype,
 * components/inbox/v2), rebuilt on shadcn parts and this app's type roles.
 */
export function UploadDialog({
  open,
  onOpenChange,
  onUpload,
  mode = "upload",
  copy = PURCHASE_COPY,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onUpload: (files: BillFile[]) => void
  mode?: "upload" | "split"
  copy?: UploadCopy
}) {
  const split = mode === "split"
  const accept = split ? ".pdf" : ACCEPT
  const [picked, setPicked] = React.useState<Picked[]>([])
  const [over, setOver] = React.useState(false)
  const ready = picked.filter((p) => !p.error)

  function close(next: boolean) {
    if (!next) setPicked([])
    onOpenChange(next)
  }

  function add(list: FileList | null) {
    if (!list) return
    const next = [...list].map((file): Picked => {
      const ext = file.name.split(".").pop()?.toLowerCase() ?? ""
      const sizeKb = Math.max(1, Math.round(file.size / 1024))
      const error = !accept.includes(`.${ext}`)
        ? split
          ? "Only a PDF can be split"
          : "Only PDF, JPG and PNG files can be read"
        : sizeKb > MAX_MB * 1024
          ? `Larger than ${MAX_MB} MB`
          : undefined
      return {
        key: `${file.name}-${file.size}-${file.lastModified}`,
        file: { name: file.name, sizeKb, pages: 1, blob: file },
        error,
      }
    })
    // Split works on one PDF at a time: a new pick replaces the last.
    if (split) return setPicked(next.slice(0, 1))
    setPicked((current) => [
      ...current,
      ...next.filter((n) => !current.some((c) => c.key === n.key)),
    ])
  }

  async function copyEmail() {
    try {
      await navigator.clipboard.writeText(INTAKE_EMAIL)
      toast("Forwarding address copied. Paste it into your email client.")
    } catch {
      toast.warning(
        "Couldn’t copy the address. Select it and copy it manually."
      )
    }
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent
        className="max-h-[90vh] gap-0 overflow-y-auto p-7 sm:max-w-[650px] [@media(max-height:640px)]:p-5"
        // Opening focuses the dialog, not the hidden file input — otherwise the
        // drop zone wears its keyboard ring before anyone has pressed Tab.
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          ;(event.currentTarget as HTMLElement).focus()
        }}
      >
        <DialogHeader className="mb-3">
          <DialogTitle className="text-heading-medium">
            {split ? "Split a PDF into bills" : copy.title}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {split
              ? "Drop a PDF with many bills. We find where each bill starts for your review."
              : copy.description}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* The whole zone is the control: a label around a hidden input.
              Split takes one PDF, so once it is chosen the zone gives way to it. */}
          {!(split && picked.length > 0) && (
            <label
              className={cn(
                "group/drop flex min-h-[clamp(150px,calc(90vh-330px),238px)] cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-brand-edge bg-card bg-[radial-gradient(ellipse_60%_55%_at_50%_0%,var(--aia-background-selected),transparent)] p-6 text-center transition-colors duration-200 ease-out hover:border-primary-edge hover:bg-selected has-[input:focus-visible]:shadow-focus-ring max-[480px]:px-4 [@media(max-height:640px)]:py-3.5",
                over &&
                  "border-primary-edge bg-(--aia-background-brand-subtlest-hovered)"
              )}
              onDragOver={(event) => {
                event.preventDefault()
                setOver(true)
              }}
              onDragLeave={() => setOver(false)}
              onDrop={(event) => {
                event.preventDefault()
                setOver(false)
                add(event.dataTransfer.files)
              }}
            >
              {split ? (
                <SplitArtwork over={over} />
              ) : (
                <DropArtwork over={over} />
              )}
              <span className="text-body-medium-strong text-foreground">
                {over
                  ? split
                    ? "Release to add the PDF"
                    : copy.release
                  : split
                    ? "Drop a PDF with many bills"
                    : copy.drop}
              </span>
              <span className="mt-1 text-body-small text-label">
                or{" "}
                <span className="inline-flex items-center gap-1 font-semibold text-primary">
                  {split ? "browse" : "browse files"}
                  <ArrowRightIcon className="size-3.5" />
                </span>
              </span>
              {split ? (
                <span className="mt-4 text-body-small text-label [@media(max-height:640px)]:mt-3">
                  We find where each bill starts, for your review.
                </span>
              ) : (
                <span className="mt-4 flex flex-wrap items-center justify-center gap-1.5 [@media(max-height:640px)]:mt-3">
                  <Badge variant="outline" className="bg-card text-label">
                    PDF
                  </Badge>
                  <Badge variant="outline" className="bg-card text-label">
                    JPG
                  </Badge>
                  <Badge variant="outline" className="bg-card text-label">
                    PNG
                  </Badge>
                  <Separator
                    orientation="vertical"
                    className="mx-1.5 h-3.5 data-vertical:self-center"
                  />
                  <span className="text-body-small text-label">
                    Up to {MAX_MB} MB each
                  </span>
                </span>
              )}
              <input
                aria-label={split ? "Choose a PDF" : copy.choose}
                type="file"
                accept={accept}
                multiple={!split}
                className="sr-only"
                onChange={(event) => {
                  add(event.target.files)
                  // Cleared so re-picking a removed file fires change again.
                  event.target.value = ""
                }}
              />
            </label>
          )}

          {split && picked[0] && (
            <SplitFile picked={picked[0]} onRemove={() => setPicked([])} />
          )}

          {!split && picked.length > 0 && (
            <ul className="flex max-h-48 flex-col divide-y overflow-y-auto rounded-md border">
              {picked.map((p) => (
                <li key={p.key} className="flex items-center gap-3 px-3 py-2">
                  <FileTextIcon className="size-4 shrink-0 text-icon" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate">{p.file.name}</span>
                    <span
                      className={cn(
                        "text-body-small",
                        p.error ? "text-destructive" : "text-label"
                      )}
                    >
                      {p.error ?? `${p.file.sizeKb.toLocaleString("en-IN")} KB`}
                    </span>
                  </span>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove ${p.file.name}`}
                    onClick={() =>
                      setPicked((list) => list.filter((x) => x.key !== p.key))
                    }
                  >
                    <XIcon />
                  </Button>
                </li>
              ))}
            </ul>
          )}

          {split ? (
            <p className="text-body-small text-label">
              You review every bill split before anything is created.
            </p>
          ) : (
            /* Closed by default: the drop zone stays the one thing the panel is about. */
            <Collapsible className="group/tips rounded-lg border bg-card">
              <CollapsibleTrigger className="flex w-full items-center gap-2 rounded-lg px-4 py-3 text-left text-body-medium-strong text-foreground outline-none focus-visible:shadow-focus-ring">
                <LightbulbIcon className="size-4 shrink-0 text-icon" />
                Tips for smooth upload
                <ChevronDownIcon className="ml-auto size-4 shrink-0 text-icon transition-transform duration-(--aia-motion-duration-short) group-data-[state=open]/tips:rotate-180 motion-reduce:transition-none" />
              </CollapsibleTrigger>
              <CollapsibleContent>
                <ul className="flex list-disc flex-col gap-1.5 pr-4 pb-3.5 pl-10 text-body-small text-muted-foreground marker:text-icon">
                  {copy.tips.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </CollapsibleContent>
            </Collapsible>
          )}
        </div>

        {picked.length > 0 ? (
          <DialogFooter className="mt-5">
            <Button variant="outline" onClick={() => close(false)}>
              Cancel
            </Button>
            <Button
              disabled={ready.length === 0}
              onClick={() => {
                // The viewer shows the real file; its URL lives as long as the tab.
                onUpload(
                  ready.map((p) => ({
                    ...p.file,
                    url: p.file.blob && URL.createObjectURL(p.file.blob),
                  }))
                )
                close(false)
              }}
            >
              {split ? (
                <>
                  <ScissorsIcon />
                  Split PDF
                </>
              ) : (
                copy.upload(ready.length)
              )}
            </Button>
          </DialogFooter>
        ) : (
          !split && (
            <section
              aria-label={copy.other}
              className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t pt-3 text-body-small text-label"
            >
              <span className="text-body-small-strong">Or send in</span>
              <span className="flex min-w-0 items-center gap-1.5">
                <MailIcon className="size-4 shrink-0 text-icon" />
                <span className="truncate text-foreground">{INTAKE_EMAIL}</span>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="shrink-0"
                  aria-label="Copy forwarding email address"
                  onClick={copyEmail}
                >
                  <CopyIcon />
                </Button>
              </span>
              <Separator
                orientation="vertical"
                className="h-3.5 max-[560px]:hidden data-vertical:self-center"
              />
              <span className="flex min-w-0 items-center gap-1.5">
                <MessageCircleIcon className="size-4 shrink-0 text-icon" />
                WhatsApp
                <span className="text-foreground tabular-nums">
                  {INTAKE_WHATSAPP}
                </span>
              </span>
            </section>
          )
        )}
      </DialogContent>
    </Dialog>
  )
}

// Transform-only motion on the enter curve; retargets cleanly when hover and
// drag flip quickly. Hover fans the sheets a little, a drag fans them more.
const SHEET_MOTION =
  "transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"

/** Two bills and an upload badge; hidden on very short screens. */
function DropArtwork({ over }: { over: boolean }) {
  return (
    <span
      aria-hidden="true"
      data-over={over || undefined}
      className="group/art relative mb-3.5 h-[82px] w-[92px] [@media(max-height:540px)]:hidden [@media(max-height:640px)]:-mb-2.5 [@media(max-height:640px)]:origin-top [@media(max-height:640px)]:scale-70"
    >
      {/* Back bill: swings out to the left. */}
      <span
        className={cn(
          "absolute top-[3px] left-[17px] h-[65px] w-[52px] -translate-x-[5px] -rotate-15 rounded-lg border bg-selected shadow-raised",
          SHEET_MOTION,
          "motion-safe:group-hover/drop:-translate-x-[9px] motion-safe:group-hover/drop:-rotate-[19deg] motion-safe:group-data-over/art:-translate-x-[13px] motion-safe:group-data-over/art:-rotate-[24deg]"
        )}
      />
      {/* Front bill: a header band and line items. Leans right and lifts. */}
      <span
        className={cn(
          "absolute top-[3px] left-[17px] flex h-[65px] w-[52px] rotate-7 flex-col gap-[5px] rounded-lg border bg-card p-[9px] shadow-raised",
          SHEET_MOTION,
          "motion-safe:group-hover/drop:-translate-y-[2px] motion-safe:group-hover/drop:rotate-[10deg] motion-safe:group-data-over/art:-translate-y-[4px] motion-safe:group-data-over/art:rotate-[13deg]"
        )}
      >
        <i className="h-[5px] w-[20px] rounded-full bg-primary" />
        <i className="mt-[3px] h-[3px] w-full rounded-full bg-border" />
        <i className="h-[3px] w-full rounded-full bg-border" />
        <i className="h-[3px] w-[70%] rounded-full bg-border" />
      </span>
      <ArtBadge icon={UploadIcon} />
    </span>
  )
}

/** The artwork's corner badge: rises with a touch of overshoot, more on a drag. */
function ArtBadge({
  icon: Icon,
}: {
  icon: React.FC<React.SVGProps<SVGSVGElement>>
}) {
  return (
    <span
      className={cn(
        "absolute right-2 bottom-1 z-10 grid size-[34px] place-items-center rounded-[11px] border-[3px] border-card bg-primary text-primary-foreground shadow-raised",
        "transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] motion-reduce:transition-none",
        "motion-safe:group-hover/drop:-translate-y-[4px] motion-safe:group-data-over/art:-translate-y-[7px] motion-safe:group-data-over/art:scale-110"
      )}
    >
      <Icon strokeWidth={2} className="size-[18px]" />
    </span>
  )
}

/** One bill sheet: a header band and line items. */
function Sheet({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "absolute top-[6px] left-[20px] flex h-[62px] w-[48px] flex-col gap-[5px] rounded-lg border bg-card p-[8px] shadow-raised",
        SHEET_MOTION,
        className
      )}
    >
      <i className="h-[5px] w-[18px] rounded-full bg-primary" />
      <i className="mt-[3px] h-[3px] w-full rounded-full bg-border" />
      <i className="h-[3px] w-full rounded-full bg-border" />
      <i className="h-[3px] w-[70%] rounded-full bg-border" />
    </span>
  )
}

/**
 * Three bills squared up as one PDF; hover pulls them apart sideways, a drag
 * pulls them further — the split, before it happens.
 */
function SplitArtwork({ over }: { over: boolean }) {
  return (
    <span
      aria-hidden="true"
      data-over={over || undefined}
      className="group/art relative mb-3.5 h-[82px] w-[92px] [@media(max-height:540px)]:hidden [@media(max-height:640px)]:-mb-2.5 [@media(max-height:640px)]:origin-top [@media(max-height:640px)]:scale-70"
    >
      <Sheet className="translate-x-[-4px] translate-y-[4px] motion-safe:group-hover/drop:translate-x-[-16px] motion-safe:group-hover/drop:-rotate-6 motion-safe:group-data-over/art:translate-x-[-24px] motion-safe:group-data-over/art:-rotate-10" />
      <Sheet className="translate-x-[4px] translate-y-[2px] motion-safe:group-hover/drop:translate-x-[14px] motion-safe:group-hover/drop:rotate-6 motion-safe:group-data-over/art:translate-x-[22px] motion-safe:group-data-over/art:rotate-10" />
      <Sheet className="motion-safe:group-hover/drop:-translate-y-[3px] motion-safe:group-data-over/art:-translate-y-[6px]" />
      <ArtBadge icon={ScissorsIcon} />
    </span>
  )
}

/** The chosen PDF, standing in for the drop zone. */
function SplitFile({
  picked,
  onRemove,
}: {
  picked: Picked
  onRemove: () => void
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-xl border bg-card p-3",
        picked.error && "border-destructive"
      )}
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-selected text-primary">
        <FileTextIcon className="size-5" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-body-medium-strong">
          {picked.file.name}
        </span>
        <span
          className={cn(
            "text-body-small",
            picked.error ? "text-destructive" : "text-label"
          )}
        >
          {picked.error ??
            `${picked.file.sizeKb.toLocaleString("en-IN")} KB · Ready to split`}
        </span>
      </span>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Remove ${picked.file.name}`}
        onClick={onRemove}
      >
        <XIcon />
      </Button>
    </div>
  )
}
