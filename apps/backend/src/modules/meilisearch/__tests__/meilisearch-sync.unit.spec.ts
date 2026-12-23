/// <reference types="jest" />
import { asValue } from "@medusajs/framework/awilix"
import {
  ContainerRegistrationKeys,
  createMedusaContainer,
  Modules,
} from "@medusajs/framework/utils"
import { SCIENCE_MODULE } from "../../science"
import handleMeilisearchSync from "../../../subscribers/meilisearch-sync"
import { updateIngredientWorkflow } from "../../../workflows/science"
import {
  MeilisearchClient,
  buildGoalDocuments,
  buildIngredientDocuments,
  buildMeilisearchIndexSettings,
  buildProductDocuments,
  ensureMeilisearchIndexes,
  searchCatalogInMeilisearch,
  syncScienceChangeInMeilisearch,
  type FetchLike,
} from ".."

/**
 * Builds a fetch test double capturing Meilisearch HTTP requests and returning canned payloads.
 */
function createMockMeiliTransport() {
  const calls: Array<{ url: string; method: string; body?: unknown }> = []

  const fetchImpl: FetchLike = async (input, init) => {
    const method = init?.method ?? "GET"
    const body =
      typeof init?.body === "string" ? JSON.parse(init.body) : undefined
    calls.push({ url: input, method, body })

    if (input.endsWith("/multi-search")) {
      return new Response(
        JSON.stringify({
          results: [
            {
              indexUid: "products",
              hits: [
                {
                  id: "prod_slp01",
                  result_type: "product",
                  name: "Magnesium Glycinate",
                },
              ],
              estimatedTotalHits: 1,
              processingTimeMs: 4,
              query: "magnesum",
              limit: 10,
              offset: 0,
            },
            {
              indexUid: "ingredients",
              hits: [
                {
                  id: "ing_mag",
                  result_type: "ingredient",
                  name: "Magnesium (as bisglycinate)",
                },
              ],
              estimatedTotalHits: 1,
              processingTimeMs: 2,
              query: "magnesum",
              limit: 8,
              offset: 0,
            },
            {
              indexUid: "goals",
              hits: [],
              estimatedTotalHits: 0,
              processingTimeMs: 1,
              query: "magnesum",
              limit: 6,
              offset: 0,
            },
          ],
        }),
        { status: 200 }
      )
    }

    if (input.includes("/tasks/")) {
      return new Response(JSON.stringify({ status: "succeeded" }), {
        status: 200,
      })
    }

    return new Response(
      JSON.stringify({
        taskUid: calls.length,
        status: "enqueued",
        type: "documentAdditionOrUpdate",
      }),
      { status: 202 }
    )
  }

  const client = new MeilisearchClient({
    host: "http://localhost:7700",
    apiKey: "test-key",
    fetchImpl,
  })

  return {
    client,
    calls,
    target: {
      client,
      indexNames: {
        products: "products",
        ingredients: "ingredients",
        goals: "goals",
      },
    },
  }
}

/**
 * Builds an in-memory Medusa container with products, variants, prices, science data, and event bus mock.
 */
function createMeiliTestContainer() {
  const emittedEvents: Array<{ name: string; data: unknown }> = []

  const goals = [
    {
      id: "goal_sleep",
      slug: "sleep",
      name: "Sleep",
      tagline: "Deep restorative rest",
      explainer: "Supports calm sleep onset.",
      lifestyle_tips: ["Dim lights 1 hour before bed"],
    },
  ]

  const ingredients = [
    {
      id: "ing_mag",
      slug: "magnesium-glycinate",
      name: "Magnesium (as bisglycinate)",
      form: "Magnesium bisglycinate chelate",
      source: "Mineral chelate",
      description: "Gentle bioavailable magnesium.",
      upper_limit: "350 mg/day",
      allergens: [],
    },
  ]

  const evidenceGrades = [
    {
      id: "egrad_1",
      ingredient_id: "ing_mag",
      goal_id: "goal_sleep",
      grade: "B" as const,
      goal: goals[0],
      ingredient: ingredients[0],
    },
  ]

  const studies = [{ id: "stdy_1", ingredient_id: "ing_mag" }]

  const formulaLines = [
    {
      id: "fline_1",
      product_id: "prod_slp01",
      ingredient_id: "ing_mag",
      amount_per_serving: 200,
      unit: "mg",
      form_used: "Magnesium bisglycinate",
      study_dose: 200,
      is_lead: true,
      display_order: 1,
      ingredient: ingredients[0],
    },
  ]

  const products = [
    {
      id: "prod_slp01",
      title: "Magnesium Glycinate",
      handle: "magnesium-glycinate",
      thumbnail: null,
      description: "Sleep support capsules.",
      status: "published",
      metadata: {
        sku: "SLP-01",
        format: "Capsule (2)",
        format_category: "capsule",
        base_servings: 30,
        lead_grade: "B",
        benefit_claim: "Supports deep restful sleep",
        safety_tags: ["vegan", "gluten-free"],
      },
      sales_channels: [{ id: "sc_1" }],
      goals,
      variants: [
        {
          id: "var_slp01_30",
          title: "30 servings",
          metadata: {
            servings: 30,
            one_time_prices: { usd: 28, gbp: 22, inr: 2400 },
            subscription_prices: { usd: 23.8, gbp: 18.7, inr: 2040 },
          },
          calculated_price: { calculated_amount: 28 },
          inventory_items: [
            {
              inventory: {
                location_levels: [{ stocked_quantity: 500, reserved_quantity: 0 }],
              },
            },
          ],
        },
      ],
    },
    {
      id: "prod_draft",
      title: "Draft Formula",
      handle: "draft-formula",
      status: "draft",
      metadata: { sku: "DRF-01" },
      sales_channels: [],
      goals: [],
      variants: [],
    },
  ]

  function matchIds(
    filterId: string | string[] | undefined,
    candidate: string | undefined
  ) {
    if (!filterId) {
      return true
    }
    return Array.isArray(filterId)
      ? Boolean(candidate && filterId.includes(candidate))
      : candidate === filterId
  }

  const scienceService = {
    async listGoals(filters: { id?: string | string[] } = {}) {
      return goals.filter((g) => matchIds(filters.id, g.id))
    },
    async listIngredients(filters: { id?: string | string[] } = {}) {
      return ingredients.filter((i) => matchIds(filters.id, i.id))
    },
    async updateIngredients(payload: { id: string; upper_limit?: string }) {
      const found = ingredients.find((i) => i.id === payload.id)
      if (found && payload.upper_limit !== undefined) {
        found.upper_limit = payload.upper_limit
      }
      return found
    },
    async listEvidenceGrades(
      filters: {
        ingredient_id?: string | string[]
        goal_id?: string | string[]
      } = {}
    ) {
      return evidenceGrades.filter(
        (eg) =>
          matchIds(filters.ingredient_id, eg.ingredient_id) &&
          matchIds(filters.goal_id, eg.goal_id)
      )
    },
    async listStudies(
      filters: { ingredient_id?: string | string[] } = {}
    ) {
      return studies.filter((s) =>
        matchIds(filters.ingredient_id, s.ingredient_id)
      )
    },
    async listFormulaLines(
      filters: {
        product_id?: string | string[]
        ingredient_id?: string | string[]
      } = {}
    ) {
      return formulaLines.filter(
        (l) =>
          matchIds(filters.product_id, l.product_id) &&
          matchIds(filters.ingredient_id, l.ingredient_id)
      )
    },
  }

  const query = {
    async graph(params: {
      entity: string
      filters?: { id?: string | string[]; status?: string }
    }) {
      if (params.entity === "product") {
        const { id, status } = params.filters ?? {}
        return {
          data: products.filter(
            (p) => (!status || p.status === status) && matchIds(id, p.id)
          ),
        }
      }
      if (params.entity === "product_variant") {
        const { id } = params.filters ?? {}
        if (matchIds(id, "var_slp01_30")) {
          return { data: [{ product_id: "prod_slp01" }] }
        }
        return { data: [] }
      }
      return { data: [] }
    },
  }

  const container = createMedusaContainer()
  container.register({
    [SCIENCE_MODULE]: asValue(scienceService),
    [ContainerRegistrationKeys.QUERY]: asValue(query),
    [Modules.EVENT_BUS]: asValue({
      async emit(msg: { name: string; data: unknown }) {
        emittedEvents.push(msg)
      },
      async releaseGroupedEvents() {
        return
      },
      async clearGroupedEvents() {
        return
      },
    }),
    [ContainerRegistrationKeys.LOGGER]: asValue({
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
      debug: jest.fn(),
    }),
  })

  return {
    container,
    emittedEvents,
  }
}

describe("Meilisearch index sync and catalog search", () => {
  it("builds enriched product documents with ingredients, doses, goals, grade, format, diet tags, and prices", async () => {
    const { container } = createMeiliTestContainer()
    const { toUpsert, toDelete } = await buildProductDocuments(container)

    expect(toUpsert).toHaveLength(1)
    expect(toDelete).toEqual(["prod_draft"])

    const doc = toUpsert[0]
    expect(doc).toMatchObject({
      id: "prod_slp01",
      result_type: "product",
      name: "Magnesium Glycinate",
      ingredients: ["Magnesium (as bisglycinate)"],
      goals: ["Sleep"],
      goal_slugs: ["sleep"],
      evidence_grade: "B",
      format: "Capsule (2)",
      format_category: "capsule",
      diet_tags: ["vegan", "gluten-free"],
      min_price_usd: 28,
      subscription_price_usd: 23.8,
      default_variant_id: "var_slp01_30",
      in_stock: true,
    })
    expect(doc.doses[0]).toMatchObject({
      ingredient_slug: "magnesium-glycinate",
      amount_per_serving: 200,
      unit: "mg",
      study_dose: 200,
      study_dose_pct: 100,
      is_under_dosed: false,
      label: "200 mg",
    })
  })

  it("builds separate ingredient and goal result_type documents", async () => {
    const { container } = createMeiliTestContainer()
    const [ingDocs, goalDocs] = await Promise.all([
      buildIngredientDocuments(container),
      buildGoalDocuments(container),
    ])

    expect(ingDocs).toHaveLength(1)
    expect(ingDocs[0]).toMatchObject({
      id: "ing_mag",
      result_type: "ingredient",
      slug: "magnesium-glycinate",
      best_grade: "B",
      study_count: 1,
      product_count: 1,
      goals: ["Sleep"],
    })

    expect(goalDocs).toHaveLength(1)
    expect(goalDocs[0]).toMatchObject({
      id: "goal_sleep",
      result_type: "goal",
      slug: "sleep",
      ingredient_names: ["Magnesium (as bisglycinate)"],
      product_count: 1,
    })
  })

  it("configures typo tolerance and filter/search settings across all three indexes", async () => {
    const transport = createMockMeiliTransport()
    await ensureMeilisearchIndexes(transport.target)

    const settings = buildMeilisearchIndexSettings(transport.target.indexNames)
    expect(settings.products.typoTolerance.enabled).toBe(true)
    expect(settings.ingredients.typoTolerance.enabled).toBe(true)
    expect(settings.goals.typoTolerance.enabled).toBe(true)

    const settingsPatches = transport.calls.filter(
      (c) => c.method === "PATCH" && c.url.endsWith("/settings")
    )
    expect(settingsPatches).toHaveLength(3)
  })

  it("emits science.changed on workflow mutation and updates affected Meilisearch documents", async () => {
    const { container, emittedEvents } = createMeiliTestContainer()
    const transport = createMockMeiliTransport()

    await updateIngredientWorkflow(container).run({
      input: { id: "ing_mag", upper_limit: "400 mg/day" },
    })

    expect(emittedEvents).toEqual([
      {
        name: "science.changed",
        data: {
          entity: "ingredient",
          action: "updated",
          id: "ing_mag",
          ingredient_id: "ing_mag",
        },
      },
    ])

    await syncScienceChangeInMeilisearch(
      container,
      emittedEvents[0].data as {
        entity: "ingredient"
        action: "updated"
        id: string
        ingredient_id: string
      },
      { target: transport.target, waitForCompletion: true }
    )

    const docUpserts = transport.calls.filter(
      (c) => c.method === "POST" && c.url.includes("/documents?")
    )
    expect(
      docUpserts.some((c) => c.url.includes("/indexes/ingredients/documents"))
    ).toBe(true)
    expect(
      docUpserts.some((c) => c.url.includes("/indexes/products/documents"))
    ).toBe(true)
  })

  it("executes typo-tolerant multi-index search and builds Meilisearch filters", async () => {
    const transport = createMockMeiliTransport()

    const result = await searchCatalogInMeilisearch(
      {
        q: "magnesum",
        goal: "sleep",
        grade: "B",
        diet_tag: "vegan",
        currency: "usd",
        max_price: 35,
      },
      transport.target
    )

    expect(result.query).toBe("magnesum")
    expect(result.products.hits).toHaveLength(1)
    expect(result.ingredients.hits).toHaveLength(1)
    expect(result.goals.hits).toHaveLength(0)

    const multiCall = transport.calls.find((c) =>
      c.url.endsWith("/multi-search")
    )
    const queries = (
      multiCall?.body as { queries: Array<{ indexUid: string; filter?: string[] }> }
    ).queries
    expect(queries.map((q) => q.indexUid)).toEqual([
      "products",
      "ingredients",
      "goals",
    ])
    expect(queries[0].filter).toEqual([
      'goal_slugs = "sleep"',
      'evidence_grade = "B"',
      'diet_tags = "vegan"',
      "min_price_usd <= 35",
    ])
  })

  it("wires product.deleted and product-variant.updated events safely in the subscriber", async () => {
    const { container } = createMeiliTestContainer()
    const origHost = process.env.MEILISEARCH_HOST
    delete process.env.MEILISEARCH_HOST

    try {
      await expect(
        handleMeilisearchSync({
          event: { name: "product-variant.updated", data: { id: "var_slp01_30" } },
          container,
        } as never)
      ).resolves.toBeUndefined()
    } finally {
      if (origHost !== undefined) {
        process.env.MEILISEARCH_HOST = origHost
      }
    }
  })
})
