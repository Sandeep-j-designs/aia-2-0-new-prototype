"use client"

import * as ResizablePrimitive from "react-resizable-panels"

/**
 * The divider between a bill and its form, ported from AIA 2.0's inbox
 * (components/inbox/v2/pane-resizer.tsx): a hairline with a slim pill on it,
 * both brand while hovered, focused or dragged, the pill growing as it does.
 * A 12px hit zone straddles the line.
 */
export function PaneResizer() {
  return (
    <ResizablePrimitive.Separator
      data-slot="pane-resizer"
      className="group/resizer relative flex w-px shrink-0 items-center justify-center bg-border transition-[background-color,box-shadow] duration-150 outline-none after:absolute after:inset-y-0 after:left-1/2 after:w-3 after:-translate-x-1/2 data-[separator=active]:bg-primary data-[separator=active]:shadow-[1px_0_0_var(--color-primary)] data-[separator=focus]:bg-primary data-[separator=focus]:shadow-[1px_0_0_var(--color-primary)] data-[separator=hover]:bg-primary data-[separator=hover]:shadow-[1px_0_0_var(--color-primary)]"
    >
      <span
        aria-hidden
        className="z-10 h-7 w-1 shrink-0 rounded-full bg-(--aia-border-bold) transition-[height,background-color] duration-150 group-data-[separator=active]/resizer:h-10 group-data-[separator=active]/resizer:bg-primary group-data-[separator=focus]/resizer:h-10 group-data-[separator=focus]/resizer:bg-primary group-data-[separator=hover]/resizer:h-10 group-data-[separator=hover]/resizer:bg-primary motion-reduce:transition-none"
      />
    </ResizablePrimitive.Separator>
  )
}
