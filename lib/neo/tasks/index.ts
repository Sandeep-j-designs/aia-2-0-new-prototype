import type { NeoAttachment, NeoContext, NeoTask } from "../types"
import { billMatch, billUpload } from "./bills"
import {
  poCancel,
  poCloseShort,
  poCreate,
  poDuplicate,
  poEdit,
  poHold,
  poRaiseDraft,
  poResume,
} from "./purchase-orders"
import {
  help,
  late,
  listOrders,
  receivedNotBilled,
  status,
  today,
} from "./questions"
import { grnRecord } from "./receipts"
import { soCancel, soCreate, soDuplicate, soEdit } from "./sales-orders"
import { syncToTally } from "./sync"

/**
 * Every job Neo can run. A request goes to the task whose `match` scores it
 * highest; on a tie, the earlier one here. A keyword planner, because the
 * prototype is scripted.
 *
 * DEV: with a model, these become tools and the model picks; each task's
 * store calls are the tool's API calls.
 */
export const NEO_TASKS: NeoTask[] = [
  billUpload,
  poRaiseDraft,
  poCloseShort,
  receivedNotBilled,
  syncToTally,
  poResume,
  poHold,
  grnRecord,
  billMatch,
  soEdit,
  soDuplicate,
  soCancel,
  soCreate,
  poEdit,
  poDuplicate,
  poCancel,
  poCreate,
  status,
  late,
  today,
  help,
  listOrders,
]

export function pickTask(
  prompt: string,
  context: NeoContext,
  attachments: NeoAttachment[] = []
) {
  let best: NeoTask | undefined
  let score = 0
  for (const task of NEO_TASKS) {
    const s = task.match(prompt, context, attachments)
    if (s > score) {
      best = task
      score = s
    }
  }
  return best
}

/** What Neo says when nothing it does fits the request. */
export function fallbackFor(text: string) {
  void text
  return {
    text: "I can't do that yet. In this prototype I work with purchase orders, receipt notes, bills against their POs, sales orders and syncing them to Tally.",
    suggestions: [
      "What can you do?",
      "What needs me today?",
      "Order 40 tonnes crude palm from Gokul by 5 Dec",
    ],
  }
}
