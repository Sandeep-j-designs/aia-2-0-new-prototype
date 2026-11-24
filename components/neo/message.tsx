import { BillMatchDoc, OrderDoc, ReceiptDoc, SalesOrderDoc } from "./cards"
import { DecisionsCard, replyOf } from "./decisions-card"
import React, { useState } from "react"
import {
  ArrowUpRight,
  ChevronRight,
  CirclePause,
  CornerDownLeft,
  Lock,
  MessageCircle,
  PackageCheck,
  Play,
  Receipt,
  RotateCcw,
  ShieldCheck,
  ShoppingCart,
  Truck,
} from "@/components/neo/icons"
import type {
  NeoCard,
  NeoDecisionItem,
  NeoMessage,
  NeoRef,
  NeoRisk,
} from "@/lib/neo/types"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { canvasTitle, opensInCanvas } from "@/lib/neo/canvas"
import { unanswered } from "@/lib/neo/decisions"
import { AskOptions, replyOfAsk } from "./ask-options"
import { ReplyBubble } from "./reply-bubble"
import { GhostButton, PrimaryButton } from "./box-ui"
import { Prose } from "./prose"
import { Reasoning } from "./reasoning"

type CardProps = {
  message: NeoMessage
  /** This message is the one the running task is waiting on. */
  live: boolean
  /** The run this message belongs to is still going. */
  running: boolean
  paused: boolean
  onEditCard: (card: NeoCard) => void
  onRef: (ref: NeoRef) => void
  onPause: () => void
  onResume: () => void
  onStop: () => void
  /** Drawn in the canvas: full size, every row. */
  expanded?: boolean
}

type Props = CardProps & {
  onAnswer: (value: string) => void
  onPrompt: (prompt: string) => void
  /** Open this message's document beside the chat. */
  onOpenCanvas?: () => void
  /** This message's document is the one open beside the chat. */
  inCanvas?: boolean
  /** A stopped run: carry on from where it stood, or ask again. */
  onContinue?: () => void
  onRetry?: () => void
  /** Why Continue can't be offered, if it can't. */
  continueBlocked?: string
  /** The run's newest message while it works: a reasoning block stays open. */
  current?: boolean
}

/**
 * The card itself — an order, a receipt, a bill beside its PO. Drawn in the thread for
 * small cards and in the canvas beside the chat for documents; both places
 * share this, so an edit in one is the edit in the other.
 */
export const CardBody = ({ message: m, onRef }: CardProps) => {
  const card = m.card
  if (!card) return null
  switch (card.kind) {
    case "order":
      return <OrderDoc card={card} onRef={onRef} />
    case "sales-order":
      return <SalesOrderDoc card={card} onRef={onRef} />
    case "receipt":
      return <ReceiptDoc card={card} onRef={onRef} />
    case "bill-match":
      return <BillMatchDoc card={card} onRef={onRef} />
    default:
      return null
  }
}

/** What kind of document it is, at a glance, in the header and the tile. */
export const DocIcon = ({
  card,
  className,
}: {
  card: NeoCard
  className?: string
}) => {
  switch (card.kind) {
    case "sales-order":
      return <Truck className={className} />
    case "receipt":
      return <PackageCheck className={className} />
    case "bill-match":
      return <Receipt className={className} />
    default:
      return <ShoppingCart className={className} />
  }
}

/**
 * Several documents from one answer, as one row of chips (20 Oct 2026):
 * seven stacked tiles read as noise. Each chip opens its document beside
 * or over the chat; the open one is marked.
 */
export const DocStrip = ({
  messages,
  isOpen,
  onOpen,
}: {
  messages: NeoMessage[]
  isOpen: (m: NeoMessage) => boolean
  onOpen: (m: NeoMessage) => void
}) => (
  <div className="flex flex-col gap-1.5">
    <p className="text-body-small font-medium text-subtle">
      Documents · {messages.length}
    </p>
    <div className="flex flex-wrap gap-1.5">
      {messages.map((m) => {
        const { title, meta } = canvasTitle(m.card!)
        const open = isOpen(m)
        return (
          <button
            key={m.id}
            type="button"
            onClick={() => onOpen(m)}
            aria-pressed={open}
            title={meta}
            className={cn(
              "flex h-8 max-w-full items-center gap-1.5 rounded-md border bg-background px-2.5 text-body-small font-medium text-foreground transition-colors hover:bg-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              open ? "border-brand-edge bg-secondary" : "border-border"
            )}
          >
            <DocIcon
              card={m.card!}
              className="size-3.5 flex-none text-subtle"
            />
            <span className="truncate">{title}</span>
          </button>
        )
      })}
    </div>
  </div>
)

/**
 * A document Neo made, as a tile in the thread: what it is, where it stands,
 * and Open. The document itself is beside the chat.
 */
const CanvasTile = ({
  card,
  live,
  open,
  onOpen,
}: {
  card: NeoCard
  live: boolean
  open?: boolean
  onOpen?: () => void
}) => {
  const { title, meta } = canvasTitle(card)
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-pressed={open}
      className={cn(
        "neo-result-tile group flex w-full max-w-[420px] items-center gap-3 rounded-xl border bg-background p-3 pr-4 text-left shadow-raised transition-[border-color,box-shadow] hover:border-input hover:shadow-raised focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        open ? "border-brand-edge ring-2 ring-secondary" : "border-border"
      )}
    >
      <span className="grid h-10 w-10 flex-none place-items-center rounded-md border border-border bg-hover text-subtle group-hover:text-foreground">
        <DocIcon card={card} className="size-[18px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-body-medium leading-5 font-semibold text-foreground">
          {title}
        </span>
        <span className="block truncate text-body-small text-subtle">
          {live ? "Waiting for you · " : ""}
          {meta}
        </span>
      </span>
      <span className="flex flex-none items-center gap-0.5 text-body-small font-medium text-subtle group-hover:text-foreground">
        {open ? "Viewing" : "Open"}
        <ChevronRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transform-none" />
      </span>
    </button>
  )
}

/**
 * A sign-off's buttons say exactly what they do, and wait while a question
 * on the sheet is still open. Shared by the thread and the canvas header,
 * so both name the same action.
 */
export const useSignoff = (m: NeoMessage) => {
  const left = unanswered(m.card)
  const labelOf = (a: NonNullable<NeoMessage["actions"]>[number]) =>
    left && a.primary ? `Answer ${left} more to continue` : a.label
  const blocked = (a: NonNullable<NeoMessage["actions"]>[number]) =>
    !!left && !!a.primary
  return { labelOf, blocked }
}

/**
 * Neo's questions where you'd type (20 Oct 2026, the way Claude asks): the
 * prompt box becomes the question card while a run waits on it, and goes
 * back to a prompt box once you submit. Its Submit tab carries the run's
 * sign-off, with what it risks.
 */
export const QuestionsInBox = ({
  m,
  onAnswer,
  onEditCard,
  typed,
  onActive,
  stage,
}: {
  m: NeoMessage
  stage?: { n: number; of: number }
  onAnswer: (value: string) => void
  onEditCard: (card: NeoCard) => void
  typed?: { text: string; n: number }
  onActive?: (item?: NeoDecisionItem) => void
}) => {
  const { labelOf, blocked } = useSignoff(m)
  if (m.card?.kind !== "decisions") return null
  return (
    <DecisionsCard
      card={m.card}
      live
      onChange={onEditCard}
      typed={typed}
      onActive={onActive}
      stage={stage}
      signoff={{
        secondary: (
          <>
            {(m.actions || [])
              .filter((a) => !a.primary)
              .map((a) => (
                <GhostButton
                  key={a.id}
                  disabled={blocked(a)}
                  onClick={() => onAnswer(a.id)}
                >
                  {labelOf(a)}
                </GhostButton>
              ))}
          </>
        ),
        primary: (
          <>
            {(m.actions || [])
              .filter((a) => a.primary)
              .map((a) => (
                <PrimaryButton
                  key={a.id}
                  disabled={blocked(a)}
                  onClick={() => onAnswer(a.id)}
                >
                  {labelOf(a)}
                </PrimaryButton>
              ))}
          </>
        ),
      }}
    />
  )
}

/** What an action risks, said in the sign-off's head. */
const RISK: Record<
  Exclude<NeoRisk, "read">,
  { head: string; note: string; icon: typeof Lock }
> = {
  commit: {
    head: "Done as you",
    note: "Neo has prepared this. Your click makes it final.",
    icon: ShieldCheck,
  },
  external: {
    head: "Leaves the company",
    note: "Sent exactly as shown, from your firm's account.",
    icon: MessageCircle,
  },
  draft: {
    head: "Saves a change",
    note: "Nothing goes to Tally. Undo puts it back.",
    icon: Lock,
  },
}

/**
 * One of Neo's messages. Its words are prose; a question is a short list of
 * answers; a document is a tile that opens beside the chat; and anything that
 * changes the books ends on a sign-off that says what it risks before the
 * button that does it.
 */
export const Message = ({
  message: m,
  live,
  running,
  current,
  paused,
  onAnswer,
  onEditCard,
  onRef,
  onPrompt,
  onPause,
  onResume,
  onStop,
  onOpenCanvas,
  inCanvas,
  onContinue,
  onRetry,
  continueBlocked,
}: Props) => {
  const { labelOf, blocked } = useSignoff(m)
  const [allLinks, setAllLinks] = useState(false)
  const primary = m.actions?.find((a) => a.primary)

  if (m.stopped)
    return (
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-muted px-4 py-3">
        <div className="flex items-start gap-2.5">
          <CirclePause className="mt-0.5 h-4 w-4 flex-none text-subtle" />
          <p className="min-w-0 text-body-medium leading-5 text-foreground">
            <span className="font-semibold">{m.stopped.reason}.</span>{" "}
            <span className="text-subtle">
              {m.stopped.touched
                ? `${m.stopped.touched} record${m.stopped.touched === 1 ? " was" : "s were"} already changed and stay${m.stopped.touched === 1 ? "s" : ""} as ${m.stopped.touched === 1 ? "it is" : "they are"}.`
                : "Nothing was changed."}
            </span>
          </p>
        </div>
        {(onContinue || onRetry) && (
          <div className="flex flex-wrap items-center gap-2 pl-[26px]">
            {onContinue && (
              <Button
                size="sm"
                disabled={!!continueBlocked}
                onClick={onContinue}
              >
                <Play className="size-3 fill-current" />
                {m.stopped.reason.includes("sign-off")
                  ? "Back to the sign-off"
                  : "Continue"}
              </Button>
            )}
            {onRetry && (
              <Button size="sm" variant="outline" onClick={onRetry}>
                <RotateCcw />
                Start over
              </Button>
            )}
            {continueBlocked && (
              <span className="text-body-small text-subtle">
                {continueBlocked}
              </span>
            )}
          </div>
        )}
      </div>
    )

  // The decision sheet lives in the prompt box, not in the thread.
  const inBox = m.card?.kind === "decisions"
  const tiled = !!onOpenCanvas && opensInCanvas(m.card)
  const risk =
    primary?.risk && primary.risk !== "read" ? RISK[primary.risk] : undefined

  // Answered, the pick is the person's reply: a bubble on their side.
  const chosen = !live ? m.actions?.find((a) => a.id === m.chosen) : undefined
  const sheet =
    m.card?.kind === "decisions" && !live && chosen ? replyOf(m.card) : null
  const reply = sheet
    ? // "Not now" and the like answer the sheet without its picks.
      chosen?.primary && sheet.text
      ? { text: sheet.text, title: undefined, pairs: sheet.pairs }
      : {
          text: labelOf(chosen!),
          title: undefined,
          pairs: [{ question: sheet.asked, answer: labelOf(chosen!) }],
        }
    : m.ask && !live
      ? replyOfAsk(m.ask) !== undefined
        ? {
            text: replyOfAsk(m.ask)!,
            title: undefined,
            pairs: [
              {
                question: m.ask.question.split("\n")[0],
                answer: replyOfAsk(m.ask)!,
              },
            ],
          }
        : null
      : chosen
        ? {
            text: labelOf(chosen),
            title: undefined,
            pairs: [
              {
                question: undefined,
                answer: labelOf(chosen),
              },
            ],
          }
        : null

  const buttons = live && m.actions && m.actions.length > 0 && (
    <div className="flex flex-wrap gap-2 max-sm:[&>button]:flex-1 max-sm:[&>button]:justify-center">
      {m.actions.map((a) => (
        <Button
          key={a.id}
          variant={a.primary ? "default" : "outline"}
          disabled={blocked(a)}
          onClick={() => onAnswer(a.id)}
        >
          {labelOf(a)}
          {a.primary && a.risk !== "commit" && a.risk !== "external" && (
            <kbd className="ml-0.5 flex items-center gap-0.5 rounded-xs bg-primary-foreground/20 px-1 font-sans text-label-small text-primary-foreground">
              Ctrl <CornerDownLeft className="size-3" />
            </kbd>
          )}
        </Button>
      ))}
    </div>
  )

  return (
    <div className="flex flex-col gap-3">
      {m.steps && <Reasoning message={m} onRef={onRef} current={current} />}
      {m.text !== undefined && m.text !== "" && (
        <Prose text={m.text} onRef={onRef} streaming={m.streaming} />
      )}
      {m.links && m.links.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {/* Evidence after the answer, not in place of it: past three
              records, one pill stands for them all. */}
          {m.links.length > 3 && !allLinks ? (
            <button
              type="button"
              onClick={() => setAllLinks(true)}
              className="flex h-7 items-center gap-1 rounded-full border border-border bg-background px-3 text-body-small font-medium text-foreground transition-colors hover:border-input hover:bg-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {m.links.every((l) => l.itemId)
                ? `${m.links.length} source records`
                : `${m.links.length} links`}
              <ChevronRight className="h-3 w-3 text-muted-foreground" />
            </button>
          ) : null}
          {(m.links.length <= 3 || allLinks ? m.links : []).map((l) => (
            <button
              key={`${l.label}-${l.href}`}
              type="button"
              onClick={() => onRef(l)}
              className="flex h-7 items-center gap-1 rounded-full border border-border bg-background px-3 text-body-small font-medium text-foreground transition-colors hover:border-input hover:bg-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {l.label}
              <ArrowUpRight className="h-3 w-3 text-muted-foreground" />
            </button>
          ))}
        </div>
      )}
      {m.ask && <AskOptions ask={m.ask} live={live} onPick={onAnswer} />}
      {/* Live, the questions rise out of the prompt box (QuestionsInBox);
          answered, the reply reads back on the person's side, below. */}
      {m.card &&
        !inBox &&
        (tiled ? (
          <CanvasTile
            card={m.card}
            live={live}
            open={inCanvas}
            onOpen={onOpenCanvas}
          />
        ) : (
          <CardBody
            message={m}
            live={live}
            running={running}
            paused={paused}
            onEditCard={onEditCard}
            onRef={onRef}
            onPause={onPause}
            onResume={onResume}
            onStop={onStop}
          />
        ))}
      {buttons &&
        !inBox &&
        (live && risk ? (
          // The sign-off: what this risks, then the buttons that do it.
          <div className="overflow-hidden rounded-xl border border-border bg-background shadow-raised">
            <div className="flex items-start gap-2.5 border-b border-border bg-muted px-3.5 py-2.5">
              <risk.icon className="mt-0.5 h-4 w-4 flex-none text-subtle" />
              <p className="min-w-0 text-body-medium leading-5">
                <span className="font-semibold text-foreground">
                  {risk.head}
                </span>
                <span className="text-subtle"> · {risk.note}</span>
              </p>
            </div>
            <div className="px-3.5 py-3">{buttons}</div>
          </div>
        ) : (
          buttons
        ))}
      {reply && (
        <ReplyBubble title={reply.title} pairs={reply.pairs}>
          {reply.text}
        </ReplyBubble>
      )}
      {m.suggestions && m.suggestions.length > 0 && (
        <div className="flex flex-col items-start gap-1.5 pt-1">
          {m.suggestions.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onPrompt(s)}
              className="group flex items-center gap-2 rounded-lg px-1 py-1 text-left text-body-medium leading-5 text-subtle transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <CornerDownLeft className="h-3.5 w-3.5 flex-none -scale-x-100 text-muted-foreground group-hover:text-brand" />
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
