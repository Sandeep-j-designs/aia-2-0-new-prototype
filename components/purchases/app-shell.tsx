"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"

import Image from "next/image"

import { motion, useReducedMotion } from "motion/react"

import { cn } from "@/lib/utils"
import { RoleMenu } from "@/components/rbac/role-provider"
import {
  AccountingIcon,
  BankingIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ChevronsUpDownIcon,
  ComplianceIcon,
  DocumentInboxIcon,
  InventoryIcon,
  OverviewIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  PayablesIcon,
  ReceivablesIcon,
  RouteIcon,
  SyncIcon,
  TvMinimalPlayIcon,
  type IconComponent,
} from "@/components/icons"
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover"
import { NeoLauncher } from "@/components/neo/launcher"
import { NeoChat } from "@/components/neo/icons"
import { SyncButton } from "./sync-button"

/**
 * The app frame from Foundations - Screens (21:924): the navy top bar and the
 * sidebar, with the page in the remaining space.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-svh flex-col">
      <TopBar />
      <div className="flex min-h-0 flex-1">
        <Sidebar />
        <main className="flex min-w-0 flex-1 flex-col">{children}</main>
      </div>
    </div>
  )
}

// The bar sits in Light mode; its brand and actions are set in Dark mode, the
// org mark back in Light, exactly as the frame's explicit modes.
function TopBar() {
  return (
    <header className="flex h-top-bar shrink-0 items-center justify-between bg-(image:--aia-gradient-top-bar) px-4">
      <div className="dark flex items-center gap-2">
        {/* The brand mark, not an icon: white in every theme. */}
        <Image
          src={`${process.env.NEXT_PUBLIC_BASE_PATH}/purchases/logo.svg`}
          alt=""
          aria-hidden
          width={21.0835}
          height={22.6743}
          unoptimized
        />
        <span className="text-heading-small text-foreground">
          AI Accountant
        </span>
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          className="flex h-8 items-center gap-2 rounded-md border border-(--aia-border-on-bold) px-2 outline-none hover:bg-(--aia-background-inverse-subtle) focus-visible:shadow-focus-ring"
        >
          <span className="flex size-6 items-center justify-center rounded-md bg-(--aia-background-accent-teal-bolder) text-body-small-strong text-(--aia-text-inverse)">
            S
          </span>
          <span className="dark text-label-medium text-foreground">
            Shakunthalam Oil &amp; Refineries
          </span>
          <ChevronsUpDownIcon className="size-4 text-(--aia-icon-subtlest)" />
        </button>
        <div className="dark contents">
          <span aria-hidden className="h-5 w-px bg-border" />
          <SyncButton />
          <NeoLauncher />
          <button
            type="button"
            className="flex h-8 items-center gap-2 rounded-md px-control-inline text-label-medium text-label outline-none hover:bg-hover focus-visible:shadow-focus-ring"
          >
            <RouteIcon className="size-4 text-(--aia-icon-subtlest)" />
            Guide
          </button>
          <button
            type="button"
            aria-label="Product videos"
            className="flex size-8 items-center justify-center rounded-md outline-none hover:bg-hover focus-visible:shadow-focus-ring"
          >
            <TvMinimalPlayIcon className="size-4 text-(--aia-icon-subtlest)" />
          </button>
          <RoleMenu />
        </div>
      </div>
    </header>
  )
}

type NavLink = {
  label: string
  icon?: IconComponent
  href?: string
  badge?: string
}

type NavEntry = NavLink & {
  /** A group: its children show under it while it's open. */
  children?: NavLink[]
}

const NAV: NavEntry[] = [
  { label: "Dashboard", icon: OverviewIcon },
  {
    label: "Voucher Desk",
    icon: DocumentInboxIcon,
    badge: "New",
    href: "/inbox",
  },
  { label: "Neo", icon: NeoChat, href: "/neo" },
  {
    label: "Payables",
    icon: PayablesIcon,
    children: [
      { label: "Purchases", href: "/purchases" },
      { label: "Purchase Orders", href: "/purchase-orders" },
      { label: "Receipt Notes", href: "/receipt-notes" },
    ],
  },
  {
    label: "Receivables",
    icon: ReceivablesIcon,
    children: [
      { label: "Sales" },
      { label: "Sales Orders", href: "/sales-orders" },
    ],
  },
  { label: "Banking", icon: BankingIcon },
  {
    label: "Accounting",
    icon: AccountingIcon,
    children: [{ label: "Journal Vouchers" }, { label: "Chart of accounts" }],
  },
  { label: "Inventory", icon: InventoryIcon },
  { label: "GST", icon: ComplianceIcon },
  { label: "Sync management", icon: SyncIcon },
]

const COLLAPSED_KEY = "aia-sidebar-collapsed"
const COLLAPSED_EVENT = "aia-sidebar-collapsed-change"

// Fallback for when storage is blocked, so the button still works.
let collapsedInMemory = false

function readCollapsed() {
  try {
    const stored = localStorage.getItem(COLLAPSED_KEY)
    return stored === null ? collapsedInMemory : stored === "1"
  } catch {
    return collapsedInMemory
  }
}

function writeCollapsed(collapsed: boolean) {
  collapsedInMemory = collapsed
  try {
    localStorage.setItem(COLLAPSED_KEY, collapsed ? "1" : "0")
  } catch {}
  window.dispatchEvent(new Event(COLLAPSED_EVENT))
}

function subscribeCollapsed(onChange: () => void) {
  window.addEventListener(COLLAPSED_EVENT, onChange)
  window.addEventListener("storage", onChange)
  return () => {
    window.removeEventListener(COLLAPSED_EVENT, onChange)
    window.removeEventListener("storage", onChange)
  }
}

function Sidebar() {
  // The module the page belongs to: /purchase-orders/new is Purchase Orders.
  const current = "/" + (usePathname().split("/")[1] ?? "")
  // Collapsed, the sidebar is a rail of icons; the choice sticks across pages.
  const stored = React.useSyncExternalStore(
    subscribeCollapsed,
    readCollapsed,
    () => false
  )
  // Neo's page has its own column (chats), so the app's folds to a rail
  // there, as in the source prototype.
  const collapsed = stored || current === "/neo"
  const toggleCollapsed = () => writeCollapsed(!collapsed)
  // The group holding the current page starts open.
  const [open, setOpen] = React.useState<Set<string>>(
    () =>
      new Set(
        NAV.filter((entry) =>
          entry.children?.some((child) => child.href === current)
        ).map((entry) => entry.label)
      )
  )

  const row = (
    entry: NavLink,
    child: boolean,
    trailing?: React.ReactNode,
    onClick?: () => void,
    expanded?: boolean,
    /** A collapsed group holding the current page: marked on the rail. */
    holdsCurrent?: boolean
  ) => {
    const selected =
      (entry.href !== undefined && entry.href === current) ||
      (collapsed && !!holdsCurrent)
    const className = cn(
      "flex h-10 w-full items-center gap-2 rounded-md px-2 text-left outline-none focus-visible:shadow-focus-ring",
      collapsed && "relative justify-center",
      child
        ? cn(
            // Children sit on the guide line; the indicator marks them, not a fill.
            "pl-8 transition-colors duration-(--aia-motion-duration-short)",
            // The current page stays primary blue on hover; only the others darken.
            selected
              ? "text-body-medium-strong text-primary"
              : "text-body-medium text-label hover:text-foreground"
          )
        : selected
          ? "bg-selected text-body-medium-strong text-(--aia-text-selected)"
          : "text-body-medium text-label hover:bg-hover"
    )
    const content = (
      <>
        {entry.icon && <entry.icon className="size-4 shrink-0 text-icon" />}
        <span className={collapsed ? "sr-only" : "min-w-0 flex-1 truncate"}>
          {entry.label}
        </span>
        {!collapsed && entry.badge && (
          <span className="rounded-sm bg-(--aia-background-accent-blue-subtler) py-0.5 pr-1.5 pl-1 text-label-small text-(--aia-text-brand)">
            {entry.badge}
          </span>
        )}
        {!collapsed && trailing}
        {/* On the rail, a group's corner tick says "more inside". */}
        {collapsed && trailing && (
          <span
            aria-hidden
            className="absolute right-1.5 bottom-1.5 size-1.5 bg-brand-edge [clip-path:polygon(100%_0,100%_100%,0_100%)]"
          />
        )}
      </>
    )
    return entry.href ? (
      <Link
        href={entry.href}
        aria-current={selected ? "page" : undefined}
        className={className}
      >
        {content}
      </Link>
    ) : (
      <button
        type="button"
        aria-expanded={collapsed ? undefined : expanded}
        onClick={onClick}
        className={className}
      >
        {content}
      </button>
    )
  }

  return (
    <nav
      className={cn(
        "flex shrink-0 flex-col gap-1 overflow-hidden border-r bg-background px-3 pt-4 transition-[width] duration-(--aia-motion-duration-short) motion-reduce:transition-none",
        collapsed
          ? "w-(--aia-layout-sidebar-collapsed)"
          : "w-(--aia-layout-sidebar)"
      )}
    >
      {/* gap-0.5: neighbouring fills (a selected row, a hovered row) never touch. */}
      <ul className="flex flex-1 flex-col gap-0.5 overflow-y-auto">
        {NAV.map((entry) => {
          if (!entry.children)
            return (
              <li key={entry.label}>
                {collapsed ? (
                  <RailHover
                    label={entry.label}
                    content={
                      <span className="text-body-medium text-foreground">
                        {entry.label}
                      </span>
                    }
                  >
                    {row(entry, false)}
                  </RailHover>
                ) : (
                  row(entry, false)
                )}
              </li>
            )
          const isOpen = open.has(entry.label)
          const Chevron = isOpen ? ChevronDownIcon : ChevronRightIcon
          const holdsCurrent = entry.children.some(
            (child) => child.href === current
          )
          const groupRow = row(
            entry,
            false,
            <Chevron className="size-4 shrink-0 text-(--aia-icon-subtlest)" />,
            () => {
              // On the rail the flyout opens instead (RailHover handles it).
              if (collapsed) return
              setOpen((list) => {
                const next = new Set(list)
                if (isOpen) next.delete(entry.label)
                else next.add(entry.label)
                return next
              })
            },
            isOpen,
            holdsCurrent
          )
          return (
            <li key={entry.label}>
              {collapsed ? (
                <RailHover
                  label={entry.label}
                  content={
                    <RailGroup
                      title={entry.label}
                      items={entry.children}
                      current={current}
                    />
                  }
                >
                  {groupRow}
                </RailHover>
              ) : (
                groupRow
              )}
              {!collapsed && isOpen && (
                <NavChildren
                  items={entry.children}
                  current={current}
                  row={row}
                />
              )}
            </li>
          )
        })}
      </ul>
      <div
        className={cn(
          "flex h-10 shrink-0 items-center",
          collapsed ? "justify-center" : "justify-end"
        )}
      >
        <button
          type="button"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          onClick={toggleCollapsed}
          className="flex size-8 items-center justify-center rounded-md outline-none hover:bg-hover focus-visible:shadow-focus-ring"
        >
          {collapsed ? (
            <PanelLeftOpenIcon className="size-4 text-icon" />
          ) : (
            <PanelLeftCloseIcon className="size-4 text-icon" />
          )}
        </button>
      </div>
    </nav>
  )
}

/**
 * A group's children on a hairline guide, with a brand indicator on the
 * current page that glides to whichever child the pointer is over and springs
 * back when it leaves. A group without the current page shows it on hover only.
 */
function NavChildren({
  items,
  current,
  row,
  guide = "sidebar",
}: {
  items: NavLink[]
  current: string
  row: (entry: NavLink, child: boolean) => React.ReactNode
  /** Where the guide sits: under the sidebar icon, or the flyout's edge. */
  guide?: "sidebar" | "flyout"
}) {
  const reduce = useReducedMotion()
  const refs = React.useRef<(HTMLLIElement | null)[]>([])
  const [hovered, setHovered] = React.useState<number | null>(null)
  const active = items.findIndex((item) => item.href === current)
  const target = hovered ?? (active >= 0 ? active : null)
  const [box, setBox] = React.useState<{ y: number; height: number } | null>(
    null
  )

  React.useLayoutEffect(() => {
    const element = target === null ? null : refs.current[target]
    if (element) setBox({ y: element.offsetTop, height: element.offsetHeight })
  }, [target])

  return (
    <ul
      className={cn(
        "relative flex flex-col",
        guide === "sidebar" && "mt-0.5 gap-0.5"
      )}
      onPointerLeave={() => setHovered(null)}
    >
      {/* The guide, centred under the parent's icon. */}
      <span
        aria-hidden
        className={cn(
          "absolute inset-y-0 w-px bg-border",
          guide === "sidebar" ? "left-4" : "left-1"
        )}
      />
      {box && (
        <motion.span
          aria-hidden
          className={cn(
            "absolute top-0 w-0.5 rounded-full bg-primary",
            guide === "sidebar" ? "left-[15.5px]" : "left-[3.5px]"
          )}
          initial={false}
          animate={{
            y: box.y + 6,
            height: box.height - 12,
            opacity: target === null ? 0 : 1,
          }}
          transition={
            reduce
              ? { duration: 0 }
              : {
                  y: { type: "spring", stiffness: 520, damping: 40, mass: 0.6 },
                  height: {
                    type: "spring",
                    stiffness: 520,
                    damping: 40,
                    mass: 0.6,
                  },
                  opacity: { duration: 0.15 },
                }
          }
        />
      )}
      {items.map((item, index) => (
        <li
          key={item.label}
          ref={(element) => {
            refs.current[index] = element
          }}
          onPointerEnter={() => setHovered(index)}
          onFocus={() => setHovered(index)}
          onBlur={() => setHovered(null)}
        >
          {row(item, true)}
        </li>
      ))}
    </ul>
  )
}

/**
 * Collapsed rail: a card beside the icon on hover or keyboard focus. A plain
 * item shows its name; a group shows its title and child links. Clicking (or
 * Enter) opens it with focus inside, so the children are reachable by keyboard.
 */
function RailHover({
  label,
  content,
  children,
}: {
  label: string
  content: React.ReactNode
  children: React.ReactNode
}) {
  const [open, setOpen] = React.useState(false)
  const focusInside = React.useRef(false)
  const closeTimer = React.useRef<number | undefined>(undefined)

  const show = (withFocus = false) => {
    window.clearTimeout(closeTimer.current)
    focusInside.current = withFocus
    setOpen(true)
  }
  // A short grace period lets the pointer cross the gap into the card.
  const hide = () => {
    window.clearTimeout(closeTimer.current)
    closeTimer.current = window.setTimeout(() => setOpen(false), 120)
  }
  React.useEffect(() => () => window.clearTimeout(closeTimer.current), [])

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <div
          onPointerEnter={() => show()}
          onPointerLeave={hide}
          onFocus={(event) => {
            if (event.target.matches(":focus-visible")) show()
          }}
          onBlur={hide}
          onClick={() => show(true)}
        >
          {children}
        </div>
      </PopoverAnchor>
      <PopoverContent
        side="right"
        align="start"
        sideOffset={8}
        aria-label={label}
        onPointerEnter={() => show()}
        onPointerLeave={hide}
        onFocus={() => show()}
        onBlur={hide}
        onOpenAutoFocus={(event) => {
          if (!focusInside.current) event.preventDefault()
        }}
        onCloseAutoFocus={(event) => event.preventDefault()}
        className="w-auto min-w-0 gap-0 rounded-lg border border-brand-edge px-3 py-2 shadow-raised"
      >
        {content}
      </PopoverContent>
    </Popover>
  )
}

/** A group's flyout on the rail: its name, then its children on a guide line. */
function RailGroup({
  title,
  items,
  current,
}: {
  title: string
  items: NavLink[]
  current: string
}) {
  return (
    <div className="flex min-w-44 flex-col gap-1 py-1">
      <span className="px-1 pb-1 text-body-medium-strong text-foreground">
        {title}
      </span>
      {/* Same gliding indicator as the expanded sidebar's children. */}
      <NavChildren
        items={items}
        current={current}
        guide="flyout"
        row={(item) => {
          const selected = item.href !== undefined && item.href === current
          const className = cn(
            "flex h-9 w-full items-center rounded-md pr-2 pl-4 text-left transition-colors duration-(--aia-motion-duration-short) outline-none focus-visible:shadow-focus-ring",
            selected
              ? "text-body-medium-strong text-primary"
              : "text-body-medium text-label hover:text-foreground"
          )
          return item.href ? (
            <Link
              href={item.href}
              aria-current={selected ? "page" : undefined}
              className={className}
            >
              {item.label}
            </Link>
          ) : (
            <button type="button" className={className}>
              {item.label}
            </button>
          )
        }}
      />
    </div>
  )
}
