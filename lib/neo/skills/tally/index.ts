import type { NeoAttention, NeoRecord, NeoRecordType, NeoSkill } from "../types"
import { setRecordTypes, syncToTally } from "./sync"

/**
 * Tally, as a skill over every other skill's records: it sends whatever a
 * skill says can go, and reports what failed or hasn't gone.
 */
export function tallySkill(recordTypes: () => NeoRecordType[]): NeoSkill {
  setRecordTypes(recordTypes)
  const syncable = () =>
    recordTypes()
      .filter((t) => t.sync)
      .flatMap((t) => t.all())
      .filter((r: NeoRecord) => r.syncable)
  return {
    id: "tally",
    noun: "syncing to Tally",
    help: ["**Tally**: sync anything that's ready, or retry what failed."],
    tasks: [syncToTally],
    attention: (): NeoAttention[] => {
      const all = syncable()
      const failed = all.filter((r) => r.syncStatus === "failed")
      const unsynced = all.filter((r) => r.syncStatus === "not-synced")
      return [
        {
          id: "tally-failed",
          label: "Failed to sync",
          count: failed.length,
          note: failed
            .slice(0, 3)
            .map((r) => r.no)
            .join(", "),
          rank: 60,
          prompt: "Sync the failed ones again",
        },
        {
          id: "tally-unsynced",
          label: "Not in Tally yet",
          count: unsynced.length,
          rank: 70,
          prompt: "Sync everything that isn't synced",
        },
      ]
    },
    commands: [
      {
        cmd: "sync",
        label: "Sync to Tally",
        prompt: "Sync everything that isn't synced",
      },
    ],
  }
}
