import type { Metadata } from "next"

import { NeoAvatarGallery } from "@/components/neo/avatar-gallery"

export const metadata: Metadata = { title: "Neo avatar" }

export default function Page() {
  return <NeoAvatarGallery />
}
