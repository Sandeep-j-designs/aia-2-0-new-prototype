type Pair = { question?: string; answer: string }

/**
 * An answered question: the person's reply, so it sits on their side in the
 * same bubble as anything they type. The question Neo asked is small and
 * muted on top; what they picked or said is under it. Several answers from
 * one sheet stack in one bubble.
 */
export function ReplyBubble({
  children,
  title,
  pairs,
}: {
  children: React.ReactNode
  /** The questions behind the answer, on hover. */
  title?: string
  pairs?: Pair[]
}) {
  const rows: Pair[] =
    pairs && pairs.length
      ? pairs
      : [
          {
            answer: typeof children === "string" ? children : String(children),
          },
        ]
  return (
    <section
      aria-label="Your answer"
      title={title}
      className="neo-reply-in ml-auto flex w-fit max-w-[88%] flex-col gap-3 self-end rounded-2xl bg-muted px-4 py-2.5"
    >
      {rows.map((r, i) => (
        <div key={`${r.question}-${i}`} className="min-w-0">
          {r.question && (
            <p className="text-body-medium break-words text-muted-foreground">
              {r.question}
            </p>
          )}
          <p className="text-body-medium break-words text-foreground">
            {r.answer}
          </p>
        </div>
      ))}
    </section>
  )
}
