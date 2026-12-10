"use client"

import Link from "next/link"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { ChevronLeftIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

export type VoucherHeaderProps = {
  title: string
  /** In the title's place: Voucher Desk's "Post as" picker. */
  heading?: React.ReactNode
  /** Muted, after the title: the file or voucher no. */
  detail?: string
  backHref?: string
  backLabel?: string
  /** Between the title and Delete: a pager, a document toggle. */
  actions?: React.ReactNode
  onDelete: () => void
  deleteTitle?: string
  deleteDescription?: string
  submitLabel?: string
  /** Between Delete and the submit button: Save as draft. */
  secondaryAction?: React.ReactNode
  /** Why the voucher can't be approved yet; disables the button. */
  submitBlocked?: string
}

export function VoucherHeader({
  title,
  heading,
  detail,
  backHref = "/purchases",
  backLabel = "Back to Purchases",
  actions,
  onDelete,
  deleteTitle = "Delete this voucher?",
  deleteDescription = "Everything entered on this voucher will be cleared. This can't be undone.",
  submitLabel = "Approve",
  submitBlocked,
  secondaryAction,
}: VoucherHeaderProps) {
  const submit = (
    <Button type="submit" disabled={Boolean(submitBlocked)}>
      {submitLabel}
    </Button>
  )
  return (
    <header className="flex h-top-bar shrink-0 items-center gap-2 border-b bg-background pr-6 pl-4">
      <Button variant="ghost" size="icon" asChild>
        <Link href={backHref} aria-label={backLabel}>
          <ChevronLeftIcon />
        </Link>
      </Button>
      {heading ?? (
        <h1 className="flex min-w-0 items-baseline gap-2 text-heading-xsmall">
          <span className="shrink-0">{title}</span>
          {detail && (
            <span className="truncate text-body-medium text-label">
              {detail}
            </span>
          )}
        </h1>
      )}
      <div className="ml-auto flex items-center gap-2">
        {actions}
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button type="button" variant="destructive-ghost">
              Delete
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{deleteTitle}</AlertDialogTitle>
              <AlertDialogDescription>
                {deleteDescription}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep editing</AlertDialogCancel>
              <AlertDialogAction variant="destructive" onClick={onDelete}>
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        {secondaryAction}
        {submitBlocked ? (
          <Tooltip>
            {/* A disabled button gets no pointer events; the span does. */}
            <TooltipTrigger asChild>
              <span
                tabIndex={0}
                className="rounded-md outline-none focus-visible:shadow-focus-ring"
              >
                {submit}
              </span>
            </TooltipTrigger>
            <TooltipContent>{submitBlocked}</TooltipContent>
          </Tooltip>
        ) : (
          submit
        )}
      </div>
    </header>
  )
}
