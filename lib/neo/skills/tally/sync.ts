import { settle } from "../../bridge"
import { has, plural } from "../../records"
import type { NeoRef, NeoTask } from "../../types"
import { allowed } from "../shared"
import type { NeoRecord, NeoRecordType } from "../types"

/**
 * Sync knows no module: it asks every skill for the record types it owns
 * and what each one can send. Passed in by the registry so this file never
 * imports a skill.
 */
let recordTypes: () => NeoRecordType[] = () => []
export const setRecordTypes = (get: () => NeoRecordType[]) => {
  recordTypes = get
}

const due = (status: string) => status === "not-synced" || status === "failed"

/**
 * What a sync request covers: the documents it names, the one on screen,
 * or everything of a kind that isn't in Tally yet. Drafts never go.
 */
function documentsFor(
  prompt: string,
  itemId?: string,
  itemKind?: string
): NeoRecord[] {
  const types = recordTypes().filter((t) => t.sync)
  const named = types.flatMap((t) => t.find(prompt) ?? [])
  if (named.length) return named
  const all = has(
    prompt,
    /\b(everything|all|unsynced|isn'?t synced|not synced|pending|failed)\b/i
  )
  const asked = types.filter((t) => has(prompt, t.words))
  if (!all && !asked.length && itemId) {
    const onScreen = types.find((t) => t.kind === itemKind)?.get(itemId)
    if (onScreen) return [onScreen]
  }
  const failedOnly = has(prompt, /\bfailed\b/i)
  const ok = (status: string) =>
    failedOnly ? status === "failed" : due(status)
  return (asked.length ? asked : all ? types : []).flatMap((t) =>
    t.all().filter((r) => r.syncable && ok(r.syncStatus))
  )
}

/** "Sync PO 43 to Tally", "sync everything that isn't synced". */
export const syncToTally: NeoTask = {
  id: "sync",
  title: "Sync to Tally",
  match: (p) =>
    has(p, /\b(sync|push|send|post)\b.*\b(tally|everything|all)?\b/i) &&
    has(p, /\b(sync|tally)\b/i)
      ? 68
      : 0,
  run: async (api) => {
    if (!(await allowed(api, "sync", "sync to Tally"))) return "Not allowed"
    const docs = documentsFor(
      api.prompt,
      api.context.itemId,
      api.context.itemKind
    )
    if (!docs.length) {
      await api.say("Everything is already in Tally. Nothing to sync.")
      return "Nothing to sync"
    }
    const drafts = docs.filter((d) => d.draft)
    if (drafts.length === docs.length) {
      await api.say(
        `${docs.map((d) => d.no).join(", ")} ${docs.length === 1 ? "is a draft" : "are drafts"}. Drafts don't go to Tally; raise ${docs.length === 1 ? "it" : "them"} first.`
      )
      api.suggest(docs.slice(0, 1).map((d) => `Raise ${d.no}`))
      return "Drafts only"
    }
    const sending = docs.filter((d) => !d.draft)
    const types = recordTypes().filter((t) => t.sync)
    const counts = types
      .map((t) => {
        const n = sending.filter((d) => d.kind === t.kind).length
        return n ? plural(n, t.noun[0], t.noun[1]) : ""
      })
      .filter(Boolean)
    const table =
      sending.length > 1
        ? `\n\n| Document | Party |\n|---|---|\n${sending
            .slice(0, 12)
            .map((d) => `| ${d.no} | ${d.party} |`)
            .join(
              "\n"
            )}${sending.length > 12 ? `\n| … and ${sending.length - 12} more | |` : ""}`
        : ""
    await api.say(`Ready to send ${counts.join(", ")} to Tally.${table}`)
    const choice = await api.confirm([
      {
        id: "sync",
        label:
          sending.length === 1
            ? `Sync ${sending[0].no}`
            : `Sync all ${sending.length}`,
        primary: true,
        risk: "commit",
      },
      { id: "cancel", label: "Not now" },
    ])
    if (choice !== "sync") {
      await api.say("Nothing was sent to Tally.")
      return "Not synced"
    }
    const step = await api.step(
      `Sending ${plural(sending.length, "document")} to Tally`,
      undefined,
      "sync"
    )
    const refused = await Promise.all(
      types.map(async (t) => {
        const ids = sending.filter((d) => d.kind === t.kind).map((d) => d.id)
        return ids.length ? { t, ids: await t.sync!(ids) } : { t, ids: [] }
      })
    )
    // The stores answer before their own state settles; read the reasons
    // once it has.
    await settle()
    const failed = refused.flatMap(({ t, ids }) =>
      ids.map((id) => {
        const now = t.get(id)
        return { no: now?.no ?? id, why: now?.syncError, href: now?.href }
      })
    )
    api.touch(sending.map((d) => d.id))
    step(`Tally took ${sending.length - failed.length} of ${sending.length}`)
    const done = sending.length - failed.length
    const links: NeoRef[] = failed.map((f) => ({
      label: `Open ${f.no}`,
      href: f.href,
    }))
    await api.say(
      [
        done ? `Synced ${plural(done, "document")} to Tally.` : "",
        failed.length
          ? `${failed.length === 1 ? "One didn't go" : `${failed.length} didn't go`}:\n\n${failed.map((f) => `- **${f.no}**: ${f.why ?? "Tally refused it."}`).join("\n")}`
          : drafts.length
            ? `Left out ${drafts.map((d) => d.no).join(", ")}: drafts don't go to Tally.`
            : "",
      ]
        .filter(Boolean)
        .join(" "),
      links
    )
    return failed.length
      ? `${done} synced, ${failed.length} failed`
      : `${done} synced`
  },
}
