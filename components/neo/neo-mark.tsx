"use client"

import { cn } from "@/lib/utils"
import { NeoStar } from "./icons"

/**
 * Neo's mark: the N, white on the brand blue. While a run is live, a ring
 * turns round the mark — the one piece of motion that says "working",
 * visible from anywhere on the screen.
 */
export function NeoMark({
  className,
  live,
}: {
  className?: string
  live?: boolean
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "relative grid size-7 flex-none place-items-center rounded-lg bg-primary text-primary-foreground",
        className
      )}
    >
      <NeoStar className="size-[54%]" />
      {live && (
        <span className="absolute -inset-1 animate-spin rounded-xl border-2 border-transparent border-t-brand-edge [animation-duration:1.6s] motion-reduce:animate-none" />
      )}
    </span>
  )
}
