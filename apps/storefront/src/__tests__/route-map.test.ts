import { describe, expect, it } from "vitest"
import { ROUTE_MAP, getRoutePolicy } from "@/lib/route-map"

const REQUIRED_ROUTES = [
  "/",
  "/shop",
  "/goals/[goal]",
  "/products/[handle]",
  "/ingredients",
  "/ingredients/[slug]",
  "/science",
  "/science/how-we-grade",
  "/compare",
  "/tools/interactions",
  "/quality/[batch]",
  "/quiz",
  "/quiz/results/[id]",
  "/cart",
  "/checkout",
  "/order/[id]/confirmed",
  "/account",
  "/account/subscriptions/[id]",
  "/account/orders",
  "/account/profile",
  "/account/payment",
  "/sign-in",
]

describe("ROUTE_MAP", () => {
  it("declares every planned Halden Health route", () => {
    const patterns = new Set(ROUTE_MAP.map((entry) => entry.pattern))
    for (const required of REQUIRED_ROUTES) {
      expect(patterns.has(required)).toBe(true)
    }
  })

  it("marks private routes as non-indexable and private", () => {
    expect(getRoutePolicy("/quiz/results/abc123")?.mode).toBe("private")
    expect(getRoutePolicy("/cart")?.mode).toBe("private")
    expect(getRoutePolicy("/checkout")?.mode).toBe("private")
    expect(getRoutePolicy("/account/subscriptions/sub_1")?.mode).toBe("private")
    expect(getRoutePolicy("/cart")?.indexable).toBe(false)
  })

  it("marks catalog and science pages as static and excludes /design from sitemap", () => {
    expect(getRoutePolicy("/")?.mode).toBe("static")
    expect(getRoutePolicy("/products/magnesium-glycinate")?.mode).toBe("static")
    expect(getRoutePolicy("/ingredients/magnesium")?.mode).toBe("static")
    expect(getRoutePolicy("/design")?.indexable).toBe(false)
  })
})
