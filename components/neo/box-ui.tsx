import * as React from "react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { ArrowUp } from "./icons"

/**
 * One kit for everything that lives in or on Neo's prompt box, so the box,
 * its questions and its menus read as one thing and stay compact on a small
 * Windows laptop. Radii: containers 12, controls 8, number badges 6.
 * Controls are 32px; text is 14 / 12.
 */

const focus = "outline-none focus-visible:shadow-focus-ring"

/** Cancel, Back and the like: the Foundations ghost button. */
export const GhostButton = ({
  className,
  ...p
}: React.ComponentProps<typeof Button>) => (
  <Button
    type="button"
    variant="ghost"
    size="sm"
    className={className}
    {...p}
  />
)

/** The one primary action of a card: the Foundations primary button. */
export const PrimaryButton = ({
  className,
  ...p
}: React.ComponentProps<typeof Button>) => (
  <Button type="button" size="sm" className={className} {...p} />
)

/** The send / next arrow: the same square wherever it appears. */
export const SendButton = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement>
>(({ className, type = "button", ...p }, ref) => (
  <button
    ref={ref}
    type={type}
    className={cn(
      "grid size-8 flex-none place-items-center rounded-lg bg-primary text-primary-foreground transition-colors hover:bg-primary-hover disabled:bg-disabled disabled:text-(--aia-text-disabled)",
      focus,
      className
    )}
    {...p}
  >
    <ArrowUp className="size-4" />
  </button>
))
SendButton.displayName = "SendButton"

/** The number on an answer row. */
export const Badge = ({
  on,
  children,
}: {
  on?: boolean
  children: React.ReactNode
}) => (
  <span
    className={cn(
      "grid size-6 flex-none place-items-center rounded-md border text-body-small tabular-nums transition-colors duration-200",
      on
        ? "border-primary bg-primary text-primary-foreground"
        : "border-input bg-background text-subtle"
    )}
  >
    {children}
  </span>
)

/**
 * One shell for every question Neo asks: a tinted band with the question, a
 * white body with the answers, "Something else" and the way on.
 */
export const questionShell =
  "overflow-hidden rounded-xl border border-input bg-background"
export const questionBand =
  "flex items-start justify-between gap-3 bg-muted px-4 pb-6 pt-3"
/** The white body rises over the band with its own curved top edge. */
export const questionBody =
  "relative -mt-3 rounded-t-xl border-t border-input bg-background"
export const questionTitle =
  "min-w-0 flex-1 break-words text-body-medium-strong text-foreground"

/** An answer row: grey on hover or under the cursor, tinted once picked. */
export const answerRow = (on: boolean, here: boolean) =>
  cn(
    "flex min-h-10 w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-1.5 text-left transition-colors duration-150 motion-reduce:transition-none [@media(max-height:700px)]:min-h-9",
    on ? "bg-secondary" : here ? "bg-hover" : "hover:bg-hover"
  )
