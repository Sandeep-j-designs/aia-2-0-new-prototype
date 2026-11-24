"use client"

import * as React from "react"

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
import { Kbd } from "@/components/ui/kbd"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"

/** Delete one or several bills. Red is kept for this and nothing else. */
export function DeleteDialog({
  names,
  onConfirm,
  onOpenChange,
}: {
  /** Voucher nos. or file names; none = closed. */
  names: string[] | null
  onConfirm: () => void
  onOpenChange: (open: boolean) => void
}) {
  const count = names?.length ?? 0
  const title = count === 1 ? `Delete ${names![0]}?` : `Delete ${count} bills?`
  return (
    <AlertDialog open={count > 0} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>
            {count === 1 ? "It's" : "They're"} removed from Purchases. This
            can&apos;t be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={onConfirm}>
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/**
 * What the list binds (use-grid-keyboard.ts and the page's own U / N / X).
 * Groups side by side are pressed together; "/" between groups means either.
 */
const SHORTCUTS: [string[][], string][] = [
  [[["Shift", "/"]], "Show these shortcuts"],
  [[["/"]], "Search bills"],
  [[["Alt", "T"]], "Jump into the table"],
  [[["←", "↑", "↓", "→"]], "Move between cells"],
  [[["Shift", "←", "↑", "↓", "→"]], "Select a range of cells"],
  [[["Ctrl", "C"]], "Copy the selected range"],
  [[["Home"], ["End"]], "First / last column"],
  [
    [
      ["Ctrl", "Home"],
      ["Ctrl", "End"],
    ],
    "First / last row",
  ],
  [[["PgUp"], ["PgDn"]], "Jump 10 rows"],
  [[["Enter"], ["Space"]], "Open the bill, or use the cell's control"],
  [[["F2"]], "Edit the cell (voucher no., invoice no., vendor)"],
  [[["Enter"]], "In an edit: save. Esc cancels"],
  [[["X"]], "Select or clear the row"],
  [[["U"]], "Upload purchases"],
  [[["N"]], "Create a bill"],
  [[["Esc"]], "Leave the table and clear the selection"],
]

const MAC: Record<string, string> = { Ctrl: "⌘", Alt: "⌥", Shift: "⇧" }

export function ShortcutsSheet({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const mac = React.useSyncExternalStore(
    () => () => {},
    () => /Mac|iPhone|iPad/.test(navigator.platform),
    () => false
  )
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-sm">
        <SheetHeader>
          <SheetTitle>Keyboard shortcuts</SheetTitle>
          <SheetDescription>For the Purchases list.</SheetDescription>
        </SheetHeader>
        <dl className="flex flex-col overflow-y-auto px-4">
          {SHORTCUTS.map(([groups, label]) => (
            <div
              key={label}
              className="flex min-h-10 items-center justify-between gap-4 border-b py-2 last:border-b-0"
            >
              <dt>{label}</dt>
              <dd className="flex shrink-0 items-center gap-1">
                {groups.map((keys, index) => (
                  <React.Fragment key={index}>
                    {index > 0 && (
                      <span className="text-body-small text-muted-foreground">
                        /
                      </span>
                    )}
                    {keys.map((key) => (
                      <Kbd key={key}>{(mac && MAC[key]) || key}</Kbd>
                    ))}
                  </React.Fragment>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      </SheetContent>
    </Sheet>
  )
}
