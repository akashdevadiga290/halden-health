export type RouteRenderMode = "static" | "dynamic" | "private"

export type RoutePolicy = {
  pattern: string
  mode: RouteRenderMode
  indexable: boolean
  notes: string
}

/**
 * Authoritative rendering policy for every planned Halden Health storefront route.
 * Static routes are CDN-cached and revalidated by webhook tags; private routes are never cached.
 */
export const ROUTE_MAP: RoutePolicy[] = [
  { pattern: "/", mode: "static", indexable: true, notes: "Home page, revalidated on product change" },
  { pattern: "/shop", mode: "static", indexable: true, notes: "Static shell; URL-synced client filters" },
  { pattern: "/goals/[goal]", mode: "static", indexable: true, notes: "Goal page, revalidated on science/product change" },
  { pattern: "/products/[handle]", mode: "static", indexable: true, notes: "Static shell; price and stock fetched fresh" },
  { pattern: "/ingredients", mode: "static", indexable: true, notes: "Ingredient explorer A-Z" },
  { pattern: "/ingredients/[slug]", mode: "static", indexable: true, notes: "Ingredient monograph, revalidated on science change" },
  { pattern: "/science", mode: "static", indexable: true, notes: "Science hub" },
  { pattern: "/science/how-we-grade", mode: "static", indexable: true, notes: "Evidence grading methodology" },
  { pattern: "/compare", mode: "dynamic", indexable: true, notes: "Up to 3-product side-by-side comparison" },
  { pattern: "/tools/interactions", mode: "dynamic", indexable: true, notes: "Standalone safety interaction checker" },
  { pattern: "/quality/[batch]", mode: "dynamic", indexable: false, notes: "Batch certificate lookup" },
  { pattern: "/quiz", mode: "dynamic", indexable: true, notes: "Client-side questionnaire after static shell" },
  { pattern: "/quiz/results/[id]", mode: "private", indexable: false, notes: "Personalized regimen, SSR private, never cached" },
  { pattern: "/cart", mode: "private", indexable: false, notes: "Full cart page, never cached" },
  { pattern: "/checkout", mode: "private", indexable: false, notes: "Single-page checkout, never cached" },
  { pattern: "/order/[id]/confirmed", mode: "private", indexable: false, notes: "Order confirmation, never cached" },
  { pattern: "/account", mode: "private", indexable: false, notes: "Account overview, private" },
  { pattern: "/account/subscriptions/[id]", mode: "private", indexable: false, notes: "Subscription management, private" },
  { pattern: "/account/orders", mode: "private", indexable: false, notes: "Order history, private" },
  { pattern: "/account/profile", mode: "private", indexable: false, notes: "Health profile and quiz data, private" },
  { pattern: "/account/payment", mode: "private", indexable: false, notes: "Saved payment methods, private" },
  { pattern: "/sign-in", mode: "private", indexable: false, notes: "Passwordless sign-in, private" },
  { pattern: "/design", mode: "dynamic", indexable: false, notes: "Internal design system and SDK verification page" },
]

/**
 * Matches a concrete pathname against a route pattern containing [param] segments.
 */
function matchesPattern(pathname: string, pattern: string): boolean {
  const cleanPath = pathname === "/" ? "/" : pathname.replace(/\/+$/, "")
  if (pattern === cleanPath) {
    return true
  }

  const pathParts = cleanPath.split("/").filter(Boolean)
  const patternParts = pattern.split("/").filter(Boolean)

  if (pathParts.length !== patternParts.length) {
    return false
  }

  return patternParts.every(
    (part, index) => part.startsWith("[") || part === pathParts[index]
  )
}

/**
 * Looks up the declared rendering policy for a given storefront pathname.
 */
export function getRoutePolicy(pathname: string): RoutePolicy | undefined {
  return ROUTE_MAP.find((entry) => matchesPattern(pathname, entry.pattern))
}
