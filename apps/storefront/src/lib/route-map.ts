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
  { pattern: "/goals/[goal]/compare", mode: "dynamic", indexable: true, notes: "Goal-scoped side-by-side product comparison" },
  { pattern: "/products/[handle]", mode: "static", indexable: true, notes: "Static shell; price, stock, and verified reviews fetched fresh" },
  { pattern: "/ingredients", mode: "static", indexable: true, notes: "Ingredient explorer A-Z" },
  { pattern: "/ingredients/[slug]", mode: "static", indexable: true, notes: "Ingredient monograph, revalidated on science change" },
  { pattern: "/science", mode: "static", indexable: true, notes: "Science hub" },
  { pattern: "/science/[slug]", mode: "static", indexable: true, notes: "Science editorial article / methodology topic" },
  { pattern: "/science/how-we-grade", mode: "static", indexable: true, notes: "Evidence grading methodology" },
  { pattern: "/compare", mode: "dynamic", indexable: true, notes: "Up to 3-product side-by-side comparison (?goal=[goal])" },
  { pattern: "/interactions", mode: "dynamic", indexable: true, notes: "Standalone safety interaction checker" },
  { pattern: "/tools/interactions", mode: "dynamic", indexable: false, notes: "Legacy redirect to /interactions" },
  { pattern: "/batch", mode: "dynamic", indexable: true, notes: "Batch certificate lookup entry page" },
  { pattern: "/quality", mode: "dynamic", indexable: false, notes: "Legacy redirect to /batch" },
  { pattern: "/quality/[batch]", mode: "dynamic", indexable: false, notes: "Batch certificate lookup" },
  { pattern: "/quiz", mode: "dynamic", indexable: true, notes: "Client-side questionnaire after static shell" },
  { pattern: "/quiz/results", mode: "private", indexable: false, notes: "Quiz results query redirector, never cached" },
  { pattern: "/quiz/results/[id]", mode: "private", indexable: false, notes: "Personalized regimen, SSR private, never cached" },
  { pattern: "/cart", mode: "private", indexable: false, notes: "Full cart page, never cached" },
  { pattern: "/checkout", mode: "private", indexable: false, notes: "Single-page checkout, never cached" },
  { pattern: "/order/confirmed/[id]", mode: "private", indexable: false, notes: "Order confirmation, never cached" },
  { pattern: "/order/[id]/confirmed", mode: "private", indexable: false, notes: "Legacy redirect to /order/confirmed/[id]" },
  { pattern: "/account", mode: "private", indexable: false, notes: "Account overview, private" },
  { pattern: "/account/sign-in", mode: "private", indexable: false, notes: "Passwordless sign-in, private" },
  { pattern: "/account/privacy", mode: "private", indexable: false, notes: "Privacy controls, export, and review email opt-out" },
  { pattern: "/account/subscriptions", mode: "private", indexable: false, notes: "Subscriptions list/entry, private" },
  { pattern: "/account/subscriptions/[id]", mode: "private", indexable: false, notes: "Subscription management, private" },
  { pattern: "/account/orders", mode: "private", indexable: false, notes: "Order history, private" },
  { pattern: "/account/orders/[id]", mode: "private", indexable: false, notes: "Single order detail, private" },
  { pattern: "/account/profile", mode: "private", indexable: false, notes: "Health profile and quiz data, private" },
  { pattern: "/account/payment", mode: "private", indexable: false, notes: "Saved payment methods, private" },
  { pattern: "/account/magic-link", mode: "private", indexable: false, notes: "Passwordless magic-link verification, private" },
  { pattern: "/sign-in", mode: "private", indexable: false, notes: "Legacy redirect to /account/sign-in" },
  { pattern: "/review/[token]", mode: "private", indexable: false, notes: "Post-delivery order review request flow" },
  { pattern: "/about", mode: "static", indexable: true, notes: "About Halden Health" },
  { pattern: "/faq", mode: "static", indexable: true, notes: "Frequently asked questions" },
  { pattern: "/privacy", mode: "static", indexable: true, notes: "Privacy policy" },
  { pattern: "/terms", mode: "static", indexable: true, notes: "Terms of service" },
  { pattern: "/disclaimer", mode: "static", indexable: true, notes: "FDA & demo-store disclaimers" },
  { pattern: "/404", mode: "dynamic", indexable: false, notes: "System not-found route" },
  { pattern: "/design", mode: "dynamic", indexable: false, notes: "Internal design system and SDK verification page" },
  { pattern: "/studio", mode: "private", indexable: false, notes: "Embedded Sanity Studio CMS editor" },
  { pattern: "/studio/[[...tool]]", mode: "private", indexable: false, notes: "Embedded Sanity Studio catch-all routes" },
  { pattern: "/api/draft-mode/enable", mode: "private", indexable: false, notes: "Sanity visual preview enabler, never cached" },
  { pattern: "/api/draft-mode/disable", mode: "private", indexable: false, notes: "Sanity visual preview disabler, never cached" },
  { pattern: "/api/revalidate", mode: "private", indexable: false, notes: "Signed Sanity & backend cache revalidation webhook" },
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
