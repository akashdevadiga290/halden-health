import fs from "fs"
import path from "path"
import { describe, expect, it } from "vitest"
import sitemap from "@/app/sitemap"
import { ROUTE_MAP, getRoutePolicy } from "@/lib/route-map"

const REQUIRED_ROUTES = [
  "/",
  "/shop",
  "/goals/[goal]",
  "/products/[handle]",
  "/ingredients",
  "/ingredients/[slug]",
  "/science",
  "/science/[slug]",
  "/science/how-we-grade",
  "/compare",
  "/interactions",
  "/tools/interactions",
  "/batch",
  "/quality",
  "/quality/[batch]",
  "/quiz",
  "/quiz/results",
  "/quiz/results/[id]",
  "/cart",
  "/checkout",
  "/order/confirmed/[id]",
  "/order/[id]/confirmed",
  "/account",
  "/account/sign-in",
  "/account/privacy",
  "/account/subscriptions",
  "/account/subscriptions/[id]",
  "/account/orders",
  "/account/orders/[id]",
  "/account/profile",
  "/account/payment",
  "/account/magic-link",
  "/sign-in",
  "/review/[token]",
  "/about",
  "/faq",
  "/privacy",
  "/terms",
  "/disclaimer",
  "/404",
]

/**
 * Recursively collects all Next.js App Router page patterns from App Router page.tsx files.
 */
function discoverAppRouterPagePatterns(appDir: string): string[] {
  const results: string[] = []

  const walk = (dir: string, segments: string[]) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        walk(path.join(dir, entry.name), [...segments, entry.name])
      } else if (entry.isFile() && entry.name === "page.tsx") {
        results.push(segments.length === 0 ? "/" : "/" + segments.join("/"))
      }
    }
  }

  walk(appDir, [])
  return results.sort()
}

describe("ROUTE_MAP & Storefront Route Coverage", () => {
  it("declares every planned Halden Health route from Site Copy", () => {
    const patterns = new Set(ROUTE_MAP.map((entry) => entry.pattern))
    for (const required of REQUIRED_ROUTES) {
      expect(patterns.has(required)).toBe(true)
    }
  })

  it("ensures every App Router page.tsx on disk is declared in ROUTE_MAP and vice versa", () => {
    const appDir = path.resolve(__dirname, "../app")
    const diskPatterns = discoverAppRouterPagePatterns(appDir)
    const mapPatterns = new Set(ROUTE_MAP.map((entry) => entry.pattern))

    for (const pattern of diskPatterns) {
      expect(mapPatterns.has(pattern)).toBe(true)
    }

    const diskSet = new Set(diskPatterns)
    for (const entry of ROUTE_MAP) {
      if (entry.pattern.startsWith("/api/") || entry.pattern === "/studio") {
        // /studio is served via /studio/[[...tool]] optional catch-all
        continue
      }
      expect(diskSet.has(entry.pattern)).toBe(true)
    }
  })

  it("marks private routes as non-indexable and private", () => {
    expect(getRoutePolicy("/quiz/results/abc123")?.mode).toBe("private")
    expect(getRoutePolicy("/cart")?.mode).toBe("private")
    expect(getRoutePolicy("/checkout")?.mode).toBe("private")
    expect(getRoutePolicy("/account/subscriptions/sub_1")?.mode).toBe("private")
    expect(getRoutePolicy("/account/orders/ord_1")?.mode).toBe("private")
    expect(getRoutePolicy("/account/magic-link")?.mode).toBe("private")
    expect(getRoutePolicy("/cart")?.indexable).toBe(false)
  })

  it("marks catalog, science, and legal pages as static and excludes private routes from sitemap", () => {
    expect(getRoutePolicy("/")?.mode).toBe("static")
    expect(getRoutePolicy("/products/magnesium-glycinate")?.mode).toBe("static")
    expect(getRoutePolicy("/ingredients/magnesium")?.mode).toBe("static")
    expect(getRoutePolicy("/privacy")?.mode).toBe("static")
    expect(getRoutePolicy("/terms")?.mode).toBe("static")
    expect(getRoutePolicy("/disclaimer")?.mode).toBe("static")
    expect(getRoutePolicy("/design")?.indexable).toBe(false)

    const sitemapUrls = sitemap().map((item) => item.url)
    expect(sitemapUrls.some((u) => u.endsWith("/shop"))).toBe(true)
    expect(sitemapUrls.some((u) => u.endsWith("/privacy"))).toBe(true)
    expect(sitemapUrls.some((u) => u.endsWith("/cart"))).toBe(false)
    expect(sitemapUrls.some((u) => u.endsWith("/design"))).toBe(false)
  })
})
