import { describe, expect, it } from "vitest"
import { resolveSanityRevalidationTags } from "@/lib/sanity-webhook"
import { getRoutePolicy } from "@/lib/route-map"
import { buildSanityProductStudioUrl } from "@/sanity/env"
import { schemaTypes } from "@/sanity/schemaTypes"

describe("Sanity schemas, Studio config, and webhook revalidation tags", () => {
  it("registers all required Sanity document and section schemas with read-only Medusa product fields", () => {
    const names = new Set<string>(schemaTypes.map((type) => type.name))
    const required = [
      "page",
      "heroSection",
      "featureGridSection",
      "faqListSection",
      "richTextSection",
      "productRailSection",
      "goalTilesSection",
      "goalArticle",
      "scienceArticle",
      "glossaryTerm",
      "faq",
      "announcement",
      "legalPage",
      "product",
    ]

    for (const schemaName of required) {
      expect(names.has(schemaName)).toBe(true)
    }

    const productDoc = schemaTypes.find((type) => type.name === "product") as {
      fields?: Array<{ name: string; readOnly?: boolean }>
    }
    const readOnlyMap = new Map(
      (productDoc?.fields ?? []).map((f) => [f.name, Boolean(f.readOnly)])
    )

    expect(readOnlyMap.get("medusaId")).toBe(true)
    expect(readOnlyMap.get("title")).toBe(true)
    expect(readOnlyMap.get("handle")).toBe(true)
    expect(readOnlyMap.get("thumbnail")).toBe(true)
    expect(readOnlyMap.get("variants")).toBe(true)
    expect(readOnlyMap.get("longDescription")).toBe(false)
    expect(readOnlyMap.get("howItWorks")).toBe(false)
  })

  it("maps Sanity webhook payloads to matching cache tags", () => {
    expect(
      resolveSanityRevalidationTags({
        _type: "product",
        handle: "magnesium-glycinate",
      })
    ).toEqual(["sanity:product", "product:magnesium-glycinate"])

    expect(
      resolveSanityRevalidationTags({
        _type: "goalArticle",
        goalSlug: "sleep",
      })
    ).toEqual(["sanity:goalArticle", "goal:sleep", "content:science"])

    expect(
      resolveSanityRevalidationTags({
        _type: "scienceArticle",
        slug: { current: "how-we-grade" },
      })
    ).toEqual(["sanity:scienceArticle", "content:how-we-grade", "content:science"])

    expect(
      resolveSanityRevalidationTags({
        _type: "page",
        slug: "home",
      })
    ).toEqual(["sanity:page", "content:home"])
  })

  it("marks studio and preview routes as private and non-indexable", () => {
    expect(getRoutePolicy("/studio")?.mode).toBe("private")
    expect(getRoutePolicy("/studio")?.indexable).toBe(false)
    expect(getRoutePolicy("/api/draft-mode/enable")?.mode).toBe("private")
    expect(getRoutePolicy("/api/revalidate")?.mode).toBe("private")
  })

  it("builds deterministic Sanity Studio product URLs", () => {
    expect(
      buildSanityProductStudioUrl("http://localhost:8000/studio/", "prod_123")
    ).toBe("http://localhost:8000/studio/structure/product;product-prod_123")
  })
})
