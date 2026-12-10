"use client"

import * as React from "react"

import { ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable"
import { PaneResizer } from "./pane-resizer"

/**
 * A form's body with the document it was read from on the left, split as
 * the bill review splits it. Without a document, just the body.
 */
export function WithDocument({
  document,
  children,
}: {
  document?: React.ReactNode
  children: React.ReactNode
}) {
  if (!document) return children
  return (
    <ResizablePanelGroup orientation="horizontal" className="min-h-0 flex-1">
      <ResizablePanel defaultSize="36%" minSize="18%" maxSize="60%">
        {document}
      </ResizablePanel>
      <PaneResizer />
      <ResizablePanel defaultSize="60%" minSize="40%">
        {children}
      </ResizablePanel>
    </ResizablePanelGroup>
  )
}
