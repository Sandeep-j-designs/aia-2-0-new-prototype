"use client"

import * as React from "react"

import { cn } from "@/lib/utils"

/**
 * Whether the form is being read rather than edited (a posted voucher in
 * the All bills record panel). Fields that read differently from how they
 * edit — an amount, a choice — ask this and draw their reading face.
 */
export const ReadingContext = React.createContext(false)

export function useReading() {
  return React.useContext(ReadingContext)
}

/** Set inside the record panel, where a form is read as well as edited. */
export const RecordFormContext = React.createContext(false)

/**
 * Two faces in one slot: what a value reads as, and the control that edits
 * it. Both stay mounted and crossfade, so switching moves nothing.
 */
export function ReadSwap({
  read,
  edit,
  className,
}: {
  read: React.ReactNode
  edit: React.ReactNode
  className?: string
}) {
  const reading = useReading()
  const face =
    "transition-opacity duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
  return (
    <span className={cn("grid [&>*]:[grid-area:1/1]", className)}>
      <span inert={!reading} className={cn(face, !reading && "opacity-0")}>
        {read}
      </span>
      <span inert={reading} className={cn(face, reading && "opacity-0")}>
        {edit}
      </span>
    </span>
  )
}

/** ₹2,23,251.20 — an amount as it reads, sign before the rupee. */
export function readAmount(value: string, prefix = "") {
  if (value === "" || value == null) return ""
  const number = Number(value)
  if (!Number.isFinite(number)) return value
  const negative =
    number < 0 || prefix.startsWith("−") || prefix.startsWith("-")
  const unit = prefix.replace(/^[−-]/, "")
  const digits = Math.abs(number).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  return `${negative && number !== 0 ? "−" : ""}${unit}${digits}`
}
