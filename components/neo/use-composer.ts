"use client"

import { useEffect, useState } from "react"

import { keepFile } from "@/lib/neo/files"
import type { NeoAttachment } from "@/lib/neo/types"
import type { NeoRuntime } from "./use-neo-runtime"

/**
 * A request to finish rather than send: put in the prompt box of whichever
 * composer mounts next, then announced to one already open.
 */
let pendingPrefill: string | null = null
export const PREFILL_EVENT = "neo:prefill"
export const prefillComposer = (text: string) => {
  pendingPrefill = text
  window.dispatchEvent(new CustomEvent(PREFILL_EVENT, { detail: text }))
}

/**
 * The prompt box's state, shared by Neo's page and the docked panel: the
 * draft, the files waiting to go with it, and sending both as one request.
 */
export const useComposer = (neo: NeoRuntime) => {
  const [draft, setDraft] = useState(() => {
    const t = pendingPrefill
    pendingPrefill = null
    return t || ""
  })
  useEffect(() => {
    const on = (e: Event) => {
      pendingPrefill = null
      setDraft((e as CustomEvent<string>).detail)
    }
    window.addEventListener(PREFILL_EVENT, on)
    return () => window.removeEventListener(PREFILL_EVENT, on)
  }, [])
  const [attachments, setAttachments] = useState<NeoAttachment[]>([])

  const attach = (list: NeoAttachment[]) =>
    setAttachments((as) => [
      ...as,
      ...list.filter((a) => !as.some((x) => x.name === a.name)),
    ])

  const send = (text = draft) => {
    // Neo asked for a value in words (a quantity, a reason): this is it.
    if (neo.textAsk && text.trim()) {
      setDraft("")
      neo.answer(neo.textAsk, text.trim())
      return
    }
    if ((!text.trim() && !attachments.length) || neo.busy) return
    setDraft("")
    const files = attachments
    setAttachments([])
    void neo.startRun(text, files)
  }

  return {
    draft,
    setDraft,
    attachments,
    send,
    // Files wait in the box as tiles and go with the next message; bills
    // dropped in with nothing typed go straight to upload.
    attachFiles: (files: FileList) => {
      const picked = Array.from(files)
      picked.forEach(keepFile)
      const list = picked.map((f) => ({ name: f.name, size: f.size }))
      if (neo.busy || neo.textAsk || draft.trim()) return attach(list)
      const all = [
        ...attachments,
        ...list.filter((a) => !attachments.some((x) => x.name === a.name)),
      ]
      setAttachments([])
      void neo.startRun("", all)
    },
    removeAttachment: (name: string) =>
      setAttachments((as) => as.filter((a) => a.name !== name)),
  }
}
