/**
 * Rewrites the address bar without a navigation. The History API knows
 * nothing of Next's basePath, so it is added here for the GitHub Pages build.
 */
export function replaceAddress(path: string) {
  window.history.replaceState(
    null,
    "",
    `${process.env.NEXT_PUBLIC_BASE_PATH}${path}`
  )
}
