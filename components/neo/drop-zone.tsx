"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { Upload } from "./icons"

/**
 * Files dropped anywhere on the chat attach to the next message. While files
 * are dragged over it the whole chat says so.
 */
export function DropZone({
  onFiles,
  disabled,
  className,
  children,
}: {
  onFiles: (files: FileList) => void
  disabled?: boolean
  className?: string
  children: React.ReactNode
}) {
  const [over, setOver] = React.useState(false)
  const depth = React.useRef(0)
  const hasFiles = (e: React.DragEvent) =>
    Array.from(e.dataTransfer.types).includes("Files")
  return (
    <div
      className={cn("relative", className)}
      onDragEnter={(e) => {
        if (disabled || !hasFiles(e)) return
        e.preventDefault()
        depth.current += 1
        setOver(true)
      }}
      onDragOver={(e) => {
        if (disabled || !hasFiles(e)) return
        e.preventDefault()
        e.dataTransfer.dropEffect = "copy"
      }}
      onDragLeave={() => {
        depth.current = Math.max(0, depth.current - 1)
        if (!depth.current) setOver(false)
      }}
      onDrop={(e) => {
        if (disabled || !hasFiles(e)) return
        e.preventDefault()
        depth.current = 0
        setOver(false)
        if (e.dataTransfer.files.length) onFiles(e.dataTransfer.files)
      }}
    >
      {children}
      {over && (
        <div className="pointer-events-none absolute inset-2 z-30 grid animate-in place-items-center rounded-2xl border-2 border-dashed border-brand-edge bg-background/90 duration-150 fade-in-0">
          <div className="flex flex-col items-center gap-2 text-center">
            <span className="grid size-11 place-items-center rounded-full bg-secondary text-brand">
              <Upload className="size-5" />
            </span>
            <p className="text-heading-small text-foreground">
              Drop purchase bills
            </p>
            <p className="text-body-small text-subtle">
              Neo uploads them to Purchases and matches each to its PO
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
