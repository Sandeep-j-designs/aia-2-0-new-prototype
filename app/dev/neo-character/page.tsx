import type { Metadata } from "next"

import { NeoCharacterSheet } from "@/components/neo/character-sheet"

export const metadata: Metadata = { title: "Neo character" }

export default function Page() {
  return <NeoCharacterSheet />
}
