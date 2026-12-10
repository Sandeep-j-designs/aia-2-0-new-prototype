import type { NextConfig } from "next"

// GitHub Pages serves plain files from /<repo>/, so that build pre-renders
// every page and prefixes every path. Local dev is unchanged.
const basePath = process.env.PAGES_BASE_PATH ?? ""

const nextConfig: NextConfig = {
  devIndicators: false,
  ...(basePath && {
    output: "export",
    basePath,
    trailingSlash: true,
    images: { unoptimized: true },
  }),
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
}

export default nextConfig
