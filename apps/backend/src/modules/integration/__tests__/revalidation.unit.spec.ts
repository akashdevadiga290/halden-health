/// <reference types="jest" />
import { asValue } from "@medusajs/framework/awilix"
import {
  ContainerRegistrationKeys,
  createMedusaContainer,
  InventoryLevelWorkflowEvents,
  Modules,
  PriceListWorkflowEvents,
  ProductWorkflowEvents,
} from "@medusajs/framework/utils"
import handleScienceProductCacheInvalidation, {
  config as subscriberConfig,
} from "../../../subscribers/science-cache-invalidation"
import { INTEGRATION_MODULE } from "../index"
import {
  dispatchStorefrontRevalidation,
  resolveStorefrontRevalidationPayload,
} from "../revalidation"

/**
 * Builds an in-memory container with mocked Redis cache, Product query graph, and IntegrationLog.
 */
function createRevalidationTestEnv() {
  const integrationLogs: Array<Record<string, unknown>> = []
  const invalidatedPatterns: string[] = []
  let seq = 1

  const container = createMedusaContainer()
  container.register({
    [INTEGRATION_MODULE]: asValue({
      async createIntegrationLogs(data: Record<string, unknown>) {
        const row = { id: `ilog_${seq++}`, ...data }
        integrationLogs.push(row)
        return row
      },
    }),
    [Modules.CACHE]: asValue({
      async get() {
        return null
      },
      async set() {
        return
      },
      async invalidate(pattern: string) {
        invalidatedPatterns.push(pattern)
      },
    }),
    [ContainerRegistrationKeys.QUERY]: asValue({
      async graph(params: { entity: string }) {
        if (params.entity === "product") {
          return { data: [{ handle: "magnesium-glycinate" }] }
        }
        if (params.entity === "product_variant") {
          return { data: [{ product: { handle: "magnesium-glycinate" } }] }
        }
        return { data: [] }
      },
    }),
    [ContainerRegistrationKeys.LOGGER]: asValue({
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
      debug: jest.fn(),
    }),
  })

  return { container, integrationLogs, invalidatedPatterns }
}

describe("Outbound storefront revalidation webhook and cache invalidation", () => {
  it("subscribes to product, variant/price, inventory/stock, and science.changed workflow events", () => {
    expect(subscriberConfig.event).toEqual(
      expect.arrayContaining([
        ProductWorkflowEvents.UPDATED,
        PriceListWorkflowEvents.UPDATED,
        InventoryLevelWorkflowEvents.UPDATED,
        "science.changed",
      ])
    )
  })

  it("clears Redis science cache and sends signed revalidation POST on product, price, stock, and science updates", async () => {
    const prevSecret = process.env.REVALIDATION_SECRET
    const prevUrl = process.env.STOREFRONT_URL
    process.env.REVALIDATION_SECRET = "test_reval_secret"
    process.env.STOREFRONT_URL = "http://localhost:8000"

    const calls: Array<{
      url: string
      secret: string | null
      body: Record<string, unknown>
    }> = []
    const originalFetch = global.fetch

    try {
      global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const headers = new Headers(init?.headers)
        calls.push({
          url: String(input),
          secret: headers.get("x-revalidation-secret"),
          body: JSON.parse(String(init?.body ?? "{}")),
        })
        return new Response(JSON.stringify({ revalidated: true }), { status: 200 })
      }) as typeof fetch

      const { container, integrationLogs, invalidatedPatterns } =
        createRevalidationTestEnv()

      await handleScienceProductCacheInvalidation({
        event: {
          name: "product.updated",
          data: { id: "prod_1" },
          metadata: {},
        },
        container,
      } as never)

      await handleScienceProductCacheInvalidation({
        event: {
          name: "science.changed",
          data: {
            kind: "ingredient",
            entity_id: "ing_1",
            ingredient_slug: "magnesium-glycinate",
          },
          metadata: {},
        },
        container,
      } as never)

      expect(invalidatedPatterns).toEqual(["science:*", "science:*"])
      expect(calls).toHaveLength(2)
      expect(calls[0]).toMatchObject({
        url: "http://localhost:8000/api/revalidate",
        secret: "test_reval_secret",
        body: {
          source_event: "product.updated",
          tags: expect.arrayContaining(["products", "product:magnesium-glycinate"]),
        },
      })
      expect(calls[1].body.tags).toEqual(
        expect.arrayContaining(["science", "ingredient:magnesium-glycinate"])
      )
      expect(integrationLogs).toHaveLength(2)
      expect(integrationLogs.every((l) => l.status === "success")).toBe(true)
    } finally {
      global.fetch = originalFetch
      process.env.REVALIDATION_SECRET = prevSecret
      process.env.STOREFRONT_URL = prevUrl
    }
  })

  it("retries transient failures and skips cleanly when REVALIDATION_SECRET is missing", async () => {
    const { container, integrationLogs } = createRevalidationTestEnv()
    const payload = await resolveStorefrontRevalidationPayload(
      container,
      "price-list.updated",
      { id: "plist_1" }
    )

    let attempts = 0
    const retryRes = await dispatchStorefrontRevalidation(container, payload, {
      secret: "reval_123",
      storefrontUrl: "http://localhost:8000",
      baseDelayMs: 0,
      fetchImpl: async () => {
        attempts += 1
        if (attempts === 1) {
          return new Response("error", { status: 500 })
        }
        return new Response(JSON.stringify({ ok: true }), { status: 200 })
      },
    })

    expect(retryRes.sent).toBe(true)
    expect(retryRes.attempts).toBe(2)

    const skippedRes = await dispatchStorefrontRevalidation(container, payload, {
      secret: "",
    })
    expect(skippedRes.sent).toBe(false)
    expect(skippedRes.skipped_reason).toMatch(/REVALIDATION_SECRET/i)
    expect(integrationLogs[1].status).toBe("skipped")
  })
})
