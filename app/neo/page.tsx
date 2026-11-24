import type { Metadata } from "next"

import { AppShell } from "@/components/purchases/app-shell"
import { NeoPage } from "@/components/neo/page"
import { NeoChatPage } from "@/components/neo/page/chat"
import { NeoWelcome } from "@/components/neo/welcome"

export const metadata: Metadata = { title: "Neo" }

export default function Page() {
  return (
    <AppShell>
      <NeoPage>
        <NeoChatPage />
      </NeoPage>
      <NeoWelcome />
    </AppShell>
  )
}
