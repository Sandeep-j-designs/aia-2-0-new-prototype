"use client"

import * as React from "react"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { NeoChat } from "@/lib/neo/types"
import { cn } from "@/lib/utils"
import { ChevronDown, Download, Pencil, Star, Trash2 } from "../icons"
import { useNeo } from "../provider"

/** The chat as Markdown, for Export: each request, then Neo's words. */
export const chatMarkdown = (chat: NeoChat) =>
  [
    `# ${chat.title}`,
    ...chat.messages
      .filter((m) => m.text)
      .map((m) =>
        m.role === "user" ? `**You:** ${m.text}` : `**Neo:** ${m.text}`
      ),
  ].join("\n\n")

export const exportChat = (chat: NeoChat) => {
  const blob = new Blob([chatMarkdown(chat)], { type: "text/markdown" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = `${chat.title.replace(/[^\w\s-]/g, "").trim() || "Neo chat"}.md`
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * The chat's name, at the top of the conversation. It is written once Neo
 * has answered, and fades in when it is; click it to rename. The caret
 * opens Star, Rename, Export and Delete.
 */
export function ChatTitle({ compact }: { compact?: boolean }) {
  const neo = useNeo()
  const chat = neo.chats.find((c) => c.id === neo.chatId)
  const title = neo.messages.length ? chat?.title || "New chat" : "New chat"
  const [renaming, setRenaming] = React.useState(false)
  const [draft, setDraft] = React.useState(title)
  const field = React.useRef<HTMLInputElement>(null)

  const rename = () => {
    setDraft(title)
    setRenaming(true)
  }
  React.useEffect(() => {
    if (renaming) window.setTimeout(() => field.current?.select(), 0)
  }, [renaming])

  const save = () => {
    if (chat && draft.trim()) neo.renameChat(chat.id, draft)
    setRenaming(false)
  }

  if (renaming)
    return (
      <input
        ref={field}
        aria-label="Chat name"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Enter") save()
          if (e.key === "Escape") {
            e.stopPropagation()
            setRenaming(false)
          }
        }}
        className={cn(
          "h-8 max-w-md min-w-0 flex-1 rounded-md border border-ring bg-background px-2 text-foreground outline-none",
          compact ? "text-body-medium-strong" : "text-heading-small"
        )}
      />
    )

  return (
    <div className="flex min-w-0 items-center">
      <button
        type="button"
        disabled={!chat || !neo.messages.length}
        onClick={rename}
        title={chat ? "Rename" : undefined}
        className={cn(
          "h-8 min-w-0 truncate rounded-l-md px-2 text-left text-foreground transition-colors outline-none focus-visible:shadow-focus-ring enabled:hover:bg-hover",
          compact ? "text-body-medium-strong" : "text-heading-small",
          !chat?.messages.length && "rounded-md"
        )}
      >
        <span key={title} className="animate-in duration-500 fade-in-0">
          {chat?.starred && (
            <Star className="mr-1.5 inline size-3.5 -translate-y-px fill-current text-warning" />
          )}
          {title}
        </span>
      </button>
      {chat && neo.messages.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Chat options"
              className="grid h-8 w-6 flex-none place-items-center rounded-r-md text-subtle outline-none hover:bg-hover hover:text-foreground focus-visible:shadow-focus-ring data-[state=open]:bg-hover"
            >
              <ChevronDown className="size-3.5" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-48">
            <DropdownMenuItem onSelect={() => neo.toggleStar(chat.id)}>
              <Star className={cn(chat.starred && "fill-current")} />
              {chat.starred ? "Unstar" : "Star"}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={rename}>
              <Pencil />
              Rename
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => exportChat({ ...chat, messages: neo.messages })}
            >
              <Download />
              Export as Markdown
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              disabled={!!neo.busy}
              onSelect={() => neo.deleteChat(chat.id)}
            >
              <Trash2 />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  )
}
