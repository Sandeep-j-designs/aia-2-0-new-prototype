"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { PanelLeftOpen } from "../icons"
import { NeoNav } from "./nav"

/**
 * Brings Neo's column back: as a sheet where there's no room to keep it
 * open, or into place when it was hidden. `hidden` says the column is put
 * away on a wide screen, so the button has to show there too.
 */
const MenuContext = React.createContext<{ open: () => void; hidden: boolean }>({
  open: () => undefined,
  hidden: false,
})

/** Whether the column is hidden on a wide screen. */
export const useNeoColumnHidden = () => React.useContext(MenuContext).hidden

const HIDDEN_KEY = "aia.neo.columnHidden"
const HIDDEN_EVENT = "aia:neo-column"

// The column's hidden state lives in storage, so every page agrees.
function readHidden() {
  try {
    return window.localStorage.getItem(HIDDEN_KEY) === "1"
  } catch {
    return false
  }
}
function subscribeHidden(onChange: () => void) {
  window.addEventListener(HIDDEN_EVENT, onChange)
  return () => window.removeEventListener(HIDDEN_EVENT, onChange)
}

/**
 * The button that brings Neo's column in: below 1024px as a sheet, and from
 * 1024px when the column has been hidden.
 */
export function NeoMenuButton({ className }: { className?: string }) {
  const { open, hidden } = React.useContext(MenuContext)
  return (
    <button
      type="button"
      onClick={open}
      aria-label="Show chats"
      title="Show chats"
      className={cn(
        "grid size-9 flex-none place-items-center rounded-md text-subtle outline-none hover:bg-hover hover:text-foreground focus-visible:shadow-focus-ring",
        !hidden && "lg:hidden",
        className
      )}
    >
      <PanelLeftOpen className="size-[18px]" />
    </button>
  )
}

/**
 * Neo as a place: Neo's own column — New chat and the recent chats — beside
 * the conversation. The docked panel stays for asking from any other
 * screen; it holds the same conversation.
 *
 * Below 1024px the column would leave the chat a sliver, so it becomes a
 * sheet over the page, opened from the page's header and closed by picking
 * anything in it, the scrim or Esc.
 */
export function NeoPage({ children }: { children: React.ReactNode }) {
  const [menu, setMenu] = React.useState(false)
  const hidden = React.useSyncExternalStore(
    subscribeHidden,
    readHidden,
    () => false
  )
  const hide = (on: boolean) => {
    try {
      window.localStorage.setItem(HIDDEN_KEY, on ? "1" : "0")
    } catch {
      /* not kept; fine for this session */
    }
    window.dispatchEvent(new Event(HIDDEN_EVENT))
  }
  const bringBack = () =>
    window.matchMedia("(min-width: 1024px)").matches
      ? hide(false)
      : setMenu(true)
  React.useEffect(() => {
    if (!menu) return
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false)
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [menu])
  return (
    <MenuContext.Provider value={{ open: bringBack, hidden }}>
      <div className="neo-scope flex h-full min-h-0 min-w-0 flex-1 bg-background">
        {!hidden && (
          <div className="hidden lg:flex">
            <NeoNav onPick={() => setMenu(false)} onHide={() => hide(true)} />
          </div>
        )}
        {menu && (
          <div className="fixed inset-0 z-(--aia-layer-modal) lg:hidden">
            <button
              type="button"
              aria-label="Close"
              onClick={() => setMenu(false)}
              className="absolute inset-0 animate-in bg-blanket duration-200 fade-in-0"
            />
            <div className="absolute inset-y-0 left-0 flex max-w-[85vw] animate-in shadow-overlay duration-200 slide-in-from-left-4 motion-reduce:animate-none">
              <NeoNav onPick={() => setMenu(false)} />
            </div>
          </div>
        )}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
      </div>
    </MenuContext.Provider>
  )
}
