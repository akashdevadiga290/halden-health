/// <reference types="jest" />
import { asValue } from "@medusajs/framework/awilix"
import {
  ContainerRegistrationKeys,
  createMedusaContainer,
} from "@medusajs/framework/utils"
import handleSanityProductSync from "../../../subscribers/sanity-product-sync"
import { INTEGRATION_MODULE } from ".."
import {
  SanityMutationClient,
  buildSanityStudioDocumentUrl,
  toSanityProductDocumentId,
  withExponentialBackoff,
  type SanityFetchLike,
} from "../sanity-client"
import {
  deleteProductsFromSanity,
  retrySanityLogById,
  syncProductsToSanity,
} from "../sanity-sync"

/**
 * Builds a mock fetch transport that fails transiently N times before succeeding,
 * or always fails with a specified HTTP status.
 */
function createSanityTransport(opts: {
  failCount?: number
  failStatus?: number
}) {
  const calls: Array<{ url: string; body: { mutations: unknown[] } }> = []
  let remainingFailures = opts.failCount ?? 0

  const fetchImpl: SanityFetchLike = async (input, init) => {
    const body = JSON.parse(String(init?.body ?? "{}")) as {
      mutations: unknown[]
    }
    calls.push({ url: input, body })

    if (remainingFailures > 0) {
      remainingFailures -= 1
      return new Response("Rate limit or server error", {
        status: opts.failStatus ?? 503,
      })
    }

    return new Response(
      JSON.stringify({
        transactionId: `tx_${calls.length}`,
        results: [{ id: "product-prod_1", operation: "update" }],
      }),
      { status: 200 }
    )
  }

  const client = new SanityMutationClient({
    projectId: "proj1234",
    dataset: "staging",
    writeToken: "sk_test",
    fetchImpl,
  })

  return { client, calls }
}

/**
 * Builds an in-memory container with mocked products, IntegrationLog service, and logger.
 */
function createSanitySyncTestContainer() {
  const logs: Array<Record<string, unknown>> = []

  const products = [
    {
      id: "prod_slp01",
      title: "Magnesium Glycinate",
      handle: "magnesium-glycinate",
      thumbnail: "http://localhost:9002/halden-media/slp01.png",
      status: "published",
      variants: [
        { id: "var_30", title: "30 servings", sku: "SLP-01-30" },
        { id: "var_90", title: "90 servings", sku: "SLP-01-90" },
      ],
    },
    {
      id: "prod_draft",
      title: "Draft Item",
      handle: "draft-item",
      thumbnail: null,
      status: "draft",
      variants: [],
    },
  ]

  const integrationService = {
    async createIntegrationLogs(data: Record<string, unknown>) {
      const record = { id: `ilog_${logs.length + 1}`, ...data }
      logs.push(record)
      return record
    },
    async retrieveIntegrationLog(id: string) {
      const found = logs.find((l) => l.id === id)
      if (!found) {
        throw new Error(`Log ${id} not found`)
      }
      return found
    },
  }

  const query = {
    async graph(params: {
      entity: string
      filters?: { id?: string | string[] }
    }) {
      if (params.entity === "product") {
        const filterId = params.filters?.id
        const matched = products.filter((p) => {
          if (!filterId) {
            return true
          }
          return Array.isArray(filterId)
            ? filterId.includes(p.id)
            : p.id === filterId
        })
        return { data: matched }
      }
      if (params.entity === "product_variant") {
        return { data: [{ product_id: "prod_slp01" }] }
      }
      return { data: [] }
    },
  }

  const container = createMedusaContainer()
  container.register({
    [INTEGRATION_MODULE]: asValue(integrationService),
    [ContainerRegistrationKeys.QUERY]: asValue(query),
    [ContainerRegistrationKeys.LOGGER]: asValue({
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
      debug: jest.fn(),
    }),
  })

  return { container, logs }
}

describe("Medusa to Sanity product sync and retry logging", () => {
  it("builds atomic createIfNotExists + patch.set mutations so editor fields in Sanity are never overwritten", async () => {
    const { container, logs } = createSanitySyncTestContainer()
    const transport = createSanityTransport({ failCount: 0 })

    const summary = await syncProductsToSanity(container, undefined, {
      client: transport.client,
      retryOptions: { baseDelayMs: 0 },
    })

    expect(summary).toMatchObject({
      configured: true,
      synced: 1,
      deleted: 1,
      failed: 0,
    })
    expect(logs).toHaveLength(2)
    expect(logs[0]).toMatchObject({
      provider: "sanity",
      operation: "product.upsert",
      entity_id: "prod_slp01",
      status: "success",
      attempts: 1,
    })

    const upsertMutations = transport.calls[0].body.mutations as Array<
      Record<string, unknown>
    >
    expect(upsertMutations).toHaveLength(2)
    expect(upsertMutations[0]).toHaveProperty("createIfNotExists")
    expect(upsertMutations[1]).toHaveProperty("patch.set.title", "Magnesium Glycinate")

    const deleteMutations = transport.calls[1].body.mutations as Array<
      Record<string, unknown>
    >
    expect(deleteMutations[0]).toEqual({
      delete: { id: "product-prod_draft" },
    })
  })

  it("retries transient Sanity HTTP errors with exponential backoff and succeeds", async () => {
    const transport = createSanityTransport({ failCount: 2, failStatus: 429 })
    const delays: number[] = []

    const res = await withExponentialBackoff(
      () =>
        transport.client.upsertProduct({
          medusaId: "prod_slp01",
          title: "Magnesium Glycinate",
          handle: "magnesium-glycinate",
          thumbnail: null,
          variants: [],
          lastSyncedAt: new Date().toISOString(),
        }),
      {
        maxAttempts: 4,
        baseDelayMs: 100,
        sleepFn: async (ms) => {
          delays.push(ms)
        },
      }
    )

    expect(res.attempts).toBe(3)
    expect(delays).toEqual([100, 200])
  })

  it("logs persistent failure after retries exhaust and allows manual retry from Integrations log", async () => {
    const { container, logs } = createSanitySyncTestContainer()
    const failingTransport = createSanityTransport({
      failCount: 10,
      failStatus: 500,
    })

    const failedSummary = await syncProductsToSanity(container, ["prod_slp01"], {
      client: failingTransport.client,
      retryOptions: { maxAttempts: 3, baseDelayMs: 0 },
    })

    expect(failedSummary.failed).toBe(1)
    expect(failedSummary.errors[0].attempts).toBe(3)
    expect(logs[0]).toMatchObject({
      status: "failed",
      attempts: 3,
    })

    const succeedingTransport = createSanityTransport({ failCount: 0 })
    const retrySummary = await retrySanityLogById(
      container,
      String(logs[0].id),
      {
        client: succeedingTransport.client,
        retryOptions: { maxAttempts: 2, baseDelayMs: 0 },
      }
    )

    expect(retrySummary.synced).toBe(1)
    expect(logs[1]).toMatchObject({
      status: "success",
      entity_id: "prod_slp01",
    })
  })

  it("handles deleted products cleanly and builds exact Studio deep links", async () => {
    const { container, logs } = createSanitySyncTestContainer()
    const transport = createSanityTransport({ failCount: 0 })

    const res = await deleteProductsFromSanity(container, ["prod_slp01"], {
      client: transport.client,
      retryOptions: { baseDelayMs: 0 },
    })

    expect(res.deleted).toBe(1)
    expect(logs[0]).toMatchObject({
      operation: "product.delete",
      entity_id: "prod_slp01",
      status: "success",
    })
    expect(toSanityProductDocumentId("prod_slp01")).toBe("product-prod_slp01")
    expect(
      buildSanityStudioDocumentUrl("http://localhost:8000/studio", "prod_slp01")
    ).toBe("http://localhost:8000/studio/structure/product;product-prod_slp01")

    // Unconfigured subscriber execution exits safely without throwing
    await expect(
      handleSanityProductSync({
        event: { name: "product-variant.updated", data: { id: "var_30" } },
        container,
      } as never)
    ).resolves.toBeUndefined()
  })
})
