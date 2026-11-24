"use client"

import * as React from "react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { NeoChat as Chat } from "@/lib/neo/types"
import { cn } from "@/lib/utils"
import {
  Download,
  Ellipsis,
  NeoChat,
  PanelLeftClose,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from "../icons"
import { useNeo } from "../provider"
import { exportChat } from "./chat-title"

const ROW =
  "flex h-8 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-body-medium outline-none transition-[background-color,color] duration-150 focus-visible:shadow-focus-ring"

/** Today, Yesterday, Previous 7 days, Older — as the chat apps file them. */
const groupOf = (iso: string, now = new Date()) => {
  const d = new Date(iso)
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const days = Math.floor((start.getTime() - d.getTime()) / 86400000) + 1
  if (d >= start) return "Today"
  if (days <= 1) return "Yesterday"
  if (days <= 7) return "Previous 7 days"
  return "Older"
}
const GROUPS = ["Starred", "Today", "Yesterday", "Previous 7 days", "Older"]

/**
 * Neo's own column: a new chat, Chat, and the conversations so far —
 * starred first, then by day, with a search over titles and messages. Each
 * chat has a ⋯ menu on hover: Star, Rename, Export, Delete. Opening one
 * carries it on.
 */
export function NeoNav({
  onPick,
  onHide,
}: {
  onPick: () => void
  onHide?: () => void
}) {
  const neo = useNeo()
  const busy = !!neo.busy
  const [query, setQuery] = React.useState("")
  const [renaming, setRenaming] = React.useState<string | null>(null)

  const grouped = React.useMemo(() => {
    const q = query.trim().toLowerCase()
    const hits = neo.chats.filter(
      (c) =>
        !q ||
        c.title.toLowerCase().includes(q) ||
        c.messages.some((m) => m.text?.toLowerCase().includes(q))
    )
    const by = new Map<string, Chat[]>()
    hits
      .slice()
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .forEach((c) => {
        const g = c.starred ? "Starred" : groupOf(c.updatedAt)
        by.set(g, [...(by.get(g) || []), c])
      })
    return GROUPS.filter((g) => by.has(g)).map((g) => [g, by.get(g)!] as const)
  }, [neo.chats, query])

  return (
    <nav
      aria-label="Neo"
      className="flex w-60 flex-none flex-col border-r border-border bg-background"
    >
      <div className="flex flex-col gap-3 px-3 pt-4 pb-3">
        <div className="flex items-center gap-1">
          {/* Outline: New chat is always there, so it shouldn't outweigh
              the page's own primary action. */}
          <Button
            variant="outline"
            disabled={busy}
            title={busy ? "Neo is working on the current chat" : undefined}
            onClick={() => {
              neo.reset()
              onPick()
            }}
            className="min-w-0 flex-1"
          >
            <Plus />
            New chat
          </Button>
          {onHide && (
            <button
              type="button"
              onClick={onHide}
              aria-label="Hide chats"
              title="Hide chats"
              className="grid size-9 flex-none place-items-center rounded-md text-subtle outline-none hover:bg-hover hover:text-foreground focus-visible:shadow-focus-ring"
            >
              <PanelLeftClose className="size-4" />
            </button>
          )}
        </div>
        <ul className="flex flex-col gap-0.5">
          <li>
            <span
              aria-current="page"
              className={cn(
                ROW,
                "bg-selected text-body-medium-strong text-(--aia-text-selected)"
              )}
            >
              <NeoChat className="size-[18px] flex-none" />
              <span className="flex-1 truncate">Chat</span>
            </span>
          </li>
        </ul>
      </div>

      <div className="mx-4 border-t border-border" />
      <div className="flex items-center justify-between px-[18px] pt-4 pb-2">
        <h2 className="text-body-small-strong text-muted-foreground">
          Recents
        </h2>
        {neo.chats.length > 0 && (
          <span className="text-body-small text-muted-foreground tabular-nums">
            {neo.chats.length}
          </span>
        )}
      </div>
      {/* Search only once there's history to search. */}
      {neo.chats.length > 0 && (
        <div className="px-3 pb-1">
          <label className="flex h-8 items-center gap-2 rounded-lg border border-input bg-background px-2.5 text-muted-foreground transition-shadow focus-within:shadow-focus-field">
            <Search className="size-3.5 flex-none" />
            <span className="sr-only">Search chats</span>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setQuery("")}
              placeholder="Search chats"
              className="min-w-0 flex-1 bg-transparent text-body-small text-foreground outline-none placeholder:text-muted-foreground"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setQuery("")}
                className="grid size-4 place-items-center rounded-sm hover:text-foreground"
              >
                <X className="size-3" />
              </button>
            )}
          </label>
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        {grouped.length === 0 && (
          <p className="flex items-center gap-2 truncate px-2.5 py-2 text-body-small text-muted-foreground">
            {query ? (
              <Search className="size-3.5 flex-none" />
            ) : (
              <NeoChat className="size-3.5 flex-none" />
            )}
            {query ? "No chats match" : "No chats yet"}
          </p>
        )}
        {grouped.map(([group, list]) => (
          <section key={group} className="mt-4 first:mt-2">
            <h3 className="px-2.5 pb-1 text-label-small text-muted-foreground">
              {group}
            </h3>
            <ul>
              {list.map((c) => (
                <ChatRow
                  key={c.id}
                  chat={c}
                  current={c.id === neo.chatId}
                  disabled={busy && c.id !== neo.chatId}
                  renaming={renaming === c.id}
                  onRenaming={(on) => setRenaming(on ? c.id : null)}
                  onOpen={() => {
                    neo.openChat(c.id)
                    onPick()
                  }}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </nav>
  )
}

/** One chat in the list, with its ⋯ menu and in-place rename. */
function ChatRow({
  chat: c,
  current,
  disabled,
  renaming,
  onRenaming,
  onOpen,
}: {
  chat: Chat
  current: boolean
  disabled: boolean
  renaming: boolean
  onRenaming: (on: boolean) => void
  onOpen: () => void
}) {
  const neo = useNeo()
  const [draft, setDraft] = React.useState(c.title)
  if (renaming)
    return (
      <li>
        <input
          autoFocus
          aria-label="Chat name"
          value={draft}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => {
            neo.renameChat(c.id, draft)
            onRenaming(false)
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur()
            if (e.key === "Escape") {
              setDraft(c.title)
              onRenaming(false)
            }
          }}
          className="h-9 w-full rounded-md border border-ring bg-background px-2.5 text-body-medium text-foreground outline-none"
        />
      </li>
    )
  return (
    <li className="group/chat relative">
      {/* Neo is working in this chat: a quiet pulse where the ⋯ will be. */}
      {current && neo.busy && (
        <span
          aria-label="Neo is working"
          className="pointer-events-none absolute top-1/2 right-3 size-1.5 -translate-y-1/2 animate-pulse rounded-full bg-primary transition-opacity group-hover/chat:opacity-0"
        />
      )}
      <button
        type="button"
        disabled={disabled}
        title={c.title}
        aria-current={current ? "true" : undefined}
        onClick={onOpen}
        className={cn(
          ROW,
          "h-[30px] pr-8 text-body-small disabled:opacity-(--aia-opacity-disabled)",
          current
            ? "bg-hover text-label-small text-foreground"
            : "text-subtle hover:bg-hover hover:text-foreground"
        )}
      >
        <span
          key={c.title}
          className="animate-in truncate duration-500 fade-in-0"
        >
          {c.title}
        </span>
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`Options for ${c.title}`}
            className="absolute top-1/2 right-1 grid size-7 -translate-y-1/2 place-items-center rounded-md text-subtle opacity-0 transition-opacity outline-none group-hover/chat:opacity-100 hover:bg-hover hover:text-foreground focus-visible:opacity-100 focus-visible:shadow-focus-ring data-[state=open]:opacity-100"
          >
            <Ellipsis className="size-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-44">
          <DropdownMenuItem onSelect={() => neo.toggleStar(c.id)}>
            <Star className={cn(c.starred && "fill-current")} />
            {c.starred ? "Unstar" : "Star"}
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              setDraft(c.title)
              window.setTimeout(() => onRenaming(true), 0)
            }}
          >
            <Pencil />
            Rename
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() =>
              exportChat(
                c.id === neo.chatId ? { ...c, messages: neo.messages } : c
              )
            }
          >
            <Download />
            Export as Markdown
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            disabled={!!neo.busy && c.id === neo.chatId}
            onSelect={() => neo.deleteChat(c.id)}
          >
            <Trash2 />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  )
}
