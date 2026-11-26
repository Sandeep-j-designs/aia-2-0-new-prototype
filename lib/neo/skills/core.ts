import { has } from "../records"
import type { NeoTask } from "../types"
import type { NeoSkill } from "./types"

/**
 * Neo's own jobs, the ones that belong to no module: what needs me and what
 * Neo can do. Both are built from whatever the skills report.
 */
export function coreTasks(skills: () => NeoSkill[]): NeoTask[] {
  /** "What needs me today?": everything waiting on someone, in one table. */
  const today: NeoTask = {
    id: "today",
    title: "What needs me",
    match: (p) =>
      has(
        p,
        /\b(what needs me|needs (me|my attention)|what'?s pending|to-?do|today|summary|catch me up|where do things stand|morning)\b/i
      )
        ? 60
        : 0,
    run: async (api) => {
      const read = await api.step(
        skills()
          .filter((s) => s.attention && s.records?.length)
          .flatMap((s) => s.records!.map((r) => r.noun[1]))
          .join(", ")
          .replace(/^./, (c) => c.toUpperCase()),
        undefined,
        "read"
      )
      const items = skills()
        .flatMap((s) => s.attention?.() ?? [])
        .filter((i) => i.count > 0)
        .sort((a, b) => a.rank - b.rank)
      read("Read every list")
      if (!items.length) {
        await api.say("Nothing is waiting on you at Shakunthalam today.")
        return "Summary"
      }
      const table = [
        "| | Count | |",
        "|---|---:|---|",
        ...items.map((i) => `| ${i.label} | ${i.count} | ${i.note ?? ""} |`),
      ].join("\n")
      await api.say(`Here's what's waiting at Shakunthalam today.\n\n${table}`)
      api.suggest(
        [...new Set(items.flatMap((i) => i.prompt ?? []))].slice(0, 4)
      )
      return "Summary"
    },
  }

  /** "What can you do?" */
  const help: NeoTask = {
    id: "help",
    title: "What Neo can do",
    match: (p) =>
      has(p, /\b(what can you do|help|how do i|what do you do|capabilities)\b/i)
        ? 50
        : 0,
    run: async (api) => {
      await api.say(
        [
          "Here's what I can do. I prepare each one; nothing is raised, recorded, approved or synced without your click.",
          "",
          ...skills().flatMap((s) => s.help.map((line) => `- ${line}`)),
          "- **What needs you**: everything waiting on someone, in one table.",
        ].join("\n")
      )
      api.suggest([
        "What needs me today?",
        ...skills()
          .flatMap((s) => s.starters ?? [])
          .slice(0, 1),
      ])
      return "Help"
    },
  }

  return [today, help]
}
