/** Neo's own page. The docked panel is never drawn on it. */
export const NEO_HREF = "/neo"

export const onNeoPage = (pathname: string | null) =>
  !!pathname && (pathname === NEO_HREF || pathname.startsWith(`${NEO_HREF}/`))

/** A link that lands on Neo's page. */
export const isNeoHref = (href: string) =>
  href === NEO_HREF || href.startsWith(`${NEO_HREF}?`)
