/// <reference types="jest" />
import { readFileSync } from "fs"
import { resolve } from "path"
import { asValue } from "@medusajs/framework/awilix"
import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import {
  ContainerRegistrationKeys,
  createMedusaContainer,
  MedusaError,
  Modules,
} from "@medusajs/framework/utils"
import { SCIENCE_MODULE } from "../../../../modules/science"
import {
  SCIENCE_CACHE_CONTROL_HEADER,
  invalidateScienceCache,
} from "../../../../modules/science/cache"
import handleScienceProductCacheInvalidation from "../../../../subscribers/science-cache-invalidation"
import { updateIngredientWorkflow } from "../../../../workflows/science"
import { GET as getGoalsHandler } from "../../goals/route"
import { GET as getGoalBySlugHandler } from "../../goals/[slug]/route"
import { GET as getProductFormulaHandler } from "../../products/[id]/formula/route"
import { GET as getQualityBatchHandler } from "../../quality/[batch]/route"
import { GET as getIngredientsHandler } from "../ingredients/route"
import { GET as getIngredientBySlugHandler } from "../ingredients/[slug]/route"
import { SCIENCE_STORE_OPENAPI_SPEC } from "../openapi"
import { GET as getOpenApiHandler } from "../openapi.json/route"

/**
 * Builds an in-memory ICacheService test double implementing get, set, and glob invalidate.
 */
function createInMemoryCacheDouble() {
  const store = new Map<string, unknown>()
  const setCalls: Array<{ key: string; ttl?: number }> = []
  const invalidateCalls: string[] = []

  return {
    store,
    setCalls,
    invalidateCalls,
    async get<T>(key: string): Promise<T | null> {
      return (store.has(key) ? (store.get(key) as T) : null)
    },
    async set(key: string, data: unknown, ttl?: number): Promise<void> {
      setCalls.push({ key, ttl })
      store.set(key, data)
    },
    async invalidate(key: string): Promise<void> {
      invalidateCalls.push(key)
      if (key.endsWith("*")) {
        const prefix = key.slice(0, -1)
        for (const existing of Array.from(store.keys())) {
          if (existing.startsWith(prefix)) {
            store.delete(existing)
          }
        }
      } else {
        store.delete(key)
      }
    },
  }
}

/**
 * Builds a mock MedusaResponse capturing status, headers, and JSON body.
 */
function createMockResponse<T = unknown>() {
  const headers: Record<string, string> = {}
  let statusCode = 200
  let body: T | undefined

  const res = {
    setHeader(name: string, value: string) {
      headers[name] = value
      return this
    },
    status(code: number) {
      statusCode = code
      return this
    },
    json(payload: T) {
      body = payload
      return this
    },
  } as unknown as MedusaResponse<T>

  return {
    res,
    headers,
    getStatus: () => statusCode,
    getBody: () => body as T,
  }
}

/**
 * Builds an in-memory container populated with representative Goals, Ingredients,
 * FormulaLines, EvidenceGrades, Studies, Certificates, and published/draft Products.
 */
function createScienceStoreTestContainer() {
  const cache = createInMemoryCacheDouble()
  let loaderCallCount = 0

  const goals = [
    {
      id: "goal_sleep",
      slug: "sleep",
      name: "Sleep",
      tagline: "Restorative sleep and calm wind-down",
      explainer: "Supports onset and deep sleep architecture.",
      lifestyle_tips: ["Dim lights 60 minutes before bed"],
    },
    {
      id: "goal_focus",
      slug: "focus",
      name: "Focus",
      tagline: "Clear daytime mental stamina",
      explainer: "Supports sustained attention without jitteriness.",
      lifestyle_tips: ["Hydrate upon waking"],
    },
  ]

  const ingredients = [
    {
      id: "ing_mag",
      slug: "magnesium-glycinate",
      name: "Magnesium (as bisglycinate)",
      form: "Magnesium bisglycinate chelate",
      why_form: "High bioavailability and gentle on digestion.",
      source: "Mineral chelate fermented with glycine",
      description: "Supports calm nervous system activity.",
      upper_limit: "350 mg/day supplemental",
      safety_notes: "Consult clinician in severe renal impairment.",
      allergens: [],
    },
    {
      id: "ing_theanine",
      slug: "l-theanine",
      name: "L-Theanine",
      form: "Suntheanine L-isomer",
      why_form: "Pure L-isomer matched to clinical trials.",
      source: "Green-tea amino acid",
      description: "Promotes relaxed alpha-wave calm.",
      upper_limit: "400 mg/day",
      safety_notes: "May modestly lower blood pressure.",
      allergens: [],
    },
  ]

  const evidenceGrades = [
    {
      id: "egrad_1",
      ingredient_id: "ing_mag",
      goal_id: "goal_sleep",
      grade: "B",
      summary: "Moderate RCT evidence for sleep quality.",
      typical_study_dose: 200,
      typical_study_unit: "mg",
      goal: goals[0],
      ingredient: ingredients[0],
    },
    {
      id: "egrad_2",
      ingredient_id: "ing_theanine",
      goal_id: "goal_sleep",
      grade: "C",
      summary: "Early clinical evidence for evening relaxation.",
      typical_study_dose: 200,
      typical_study_unit: "mg",
      goal: goals[0],
      ingredient: ingredients[1],
    },
    {
      id: "egrad_3",
      ingredient_id: "ing_theanine",
      goal_id: "goal_focus",
      grade: "A",
      summary: "Strong evidence for alert focus alongside caffeine.",
      typical_study_dose: 200,
      typical_study_unit: "mg",
      goal: goals[1],
      ingredient: ingredients[1],
    },
  ]

  const studies = [
    {
      id: "stdy_1",
      ingredient_id: "ing_mag",
      goal_id: "goal_sleep",
      title: "Magnesium bisglycinate and sleep latency",
      journal: "Halden Demo Sleep Journal",
      year: 2024,
      participants: 84,
      weeks: 8,
      outcome: "Shortened time to fall asleep by 14 minutes.",
      grade: "B" as const,
      is_demo_data: true,
      goal: goals[0],
      ingredient: ingredients[0],
    },
    {
      id: "stdy_2",
      ingredient_id: "ing_theanine",
      goal_id: "goal_focus",
      title: "L-Theanine sustained attention trial",
      journal: "Halden Demo Neuro Journal",
      year: 2025,
      participants: 120,
      weeks: 6,
      outcome: "Improved task switching accuracy.",
      grade: "A" as const,
      is_demo_data: true,
      goal: goals[1],
      ingredient: ingredients[1],
    },
  ]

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
    {
      id: "fline_2",
      product_id: "prod_slp04",
      ingredient_id: "ing_theanine",
      amount_per_serving: 80,
      unit: "mg",
      form_used: "L-Theanine",
      study_dose: 200,
      is_lead: true,
      display_order: 1,
      ingredient: ingredients[1],
    },
    {
      id: "fline_draft",
      product_id: "prod_draft",
      ingredient_id: "ing_mag",
      amount_per_serving: 100,
      unit: "mg",
      form_used: "Magnesium bisglycinate",
      study_dose: 200,
      is_lead: true,
      display_order: 1,
      ingredient: ingredients[0],
    },
  ]

  const certificates = [
    {
      id: "cert_1",
      batch_code: "HAL-SLP01-B1",
      product_id: "prod_slp01",
      tested_at: "2026-11-10T00:00:00.000Z",
      test_results: {
        lab_name: "Northstar Analytical Demo Labs",
        purity_percent: 99.4,
        potency_percent_of_label: 101.2,
      },
      is_demo_data: true,
    },
    {
      id: "cert_2",
      batch_code: "HAL-SLP01-B2",
      product_id: "prod_slp01",
      tested_at: "2026-12-01T00:00:00.000Z",
      test_results: {
        lab_name: "Northstar Analytical Demo Labs",
        purity_percent: 99.6,
        potency_percent_of_label: 100.8,
      },
      is_demo_data: true,
    },
  ]

  const products = [
    {
      id: "prod_slp01",
      title: "Magnesium Glycinate",
      handle: "magnesium-glycinate",
      thumbnail: null,
      status: "published",
      metadata: {
        sku: "SLP-01",
        format: "Capsule (2)",
        base_servings: 30,
        lead_grade: "B",
        benefit_claim: "Supports deep restful sleep",
        how_to_take: "Take 2 capsules 30 minutes before bed.",
        daily_timing: "evening",
        safety_tags: ["vegan", "gluten-free"],
      },
      goals: [goals[0]],
    },
    {
      id: "prod_slp04",
      title: "Calm Night Gummies",
      handle: "calm-night-gummies",
      thumbnail: null,
      status: "published",
      metadata: {
        sku: "SLP-04",
        format: "Gummy (2)",
        base_servings: 30,
        lead_grade: "C",
        benefit_claim: "Gentle evening wind-down",
        how_to_take: "Chew 2 gummies in the evening.",
        daily_timing: "evening",
        safety_tags: ["under-dosed-demo"],
      },
      goals: [goals[0]],
    },
    {
      id: "prod_draft",
      title: "Internal Draft Supplement",
      handle: "internal-draft-supplement",
      thumbnail: null,
      status: "draft",
      metadata: {
        sku: "DRF-01",
        lead_grade: "A",
      },
      goals: [goals[0]],
    },
  ]

  function matchIds(
    value: string | string[] | undefined,
    candidate: string | undefined
  ) {
    if (!value) {
      return true
    }
    if (Array.isArray(value)) {
      return candidate ? value.includes(candidate) : false
    }
    return candidate === value
  }

  const scienceService = {
    async listGoals(filters: { slug?: string } = {}) {
      loaderCallCount += 1
      return goals.filter((g) => !filters.slug || g.slug === filters.slug)
    },
    async listIngredients(filters: { slug?: string; id?: string } = {}) {
      loaderCallCount += 1
      return ingredients.filter(
        (i) =>
          (!filters.slug || i.slug === filters.slug) &&
          (!filters.id || i.id === filters.id)
      )
    },
    async updateIngredients(payload: { id: string; upper_limit?: string }) {
      const target = ingredients.find((item) => item.id === payload.id)
      if (!target) {
        throw new Error(`Missing ingredient ${payload.id}`)
      }
      if (payload.upper_limit !== undefined) {
        target.upper_limit = payload.upper_limit
      }
      return target
    },
    async listEvidenceGrades(
      filters: {
        goal_id?: string
        grade?: string
        ingredient_id?: string | string[]
      } = {}
    ) {
      return evidenceGrades.filter(
        (eg) =>
          (!filters.goal_id || eg.goal_id === filters.goal_id) &&
          (!filters.grade || eg.grade === filters.grade) &&
          matchIds(filters.ingredient_id, eg.ingredient_id)
      )
    },
    async listStudies(
      filters: {
        goal_id?: string
        ingredient_id?: string | string[]
      } = {}
    ) {
      return studies.filter(
        (s) =>
          (!filters.goal_id || s.goal_id === filters.goal_id) &&
          matchIds(filters.ingredient_id, s.ingredient_id)
      )
    },
    async listFormulaLines(
      filters: {
        product_id?: string
        ingredient_id?: string
      } = {}
    ) {
      return formulaLines.filter(
        (line) =>
          (!filters.product_id || line.product_id === filters.product_id) &&
          (!filters.ingredient_id ||
            line.ingredient_id === filters.ingredient_id)
      )
    },
    async listCertificates(
      filters: { batch_code?: string; product_id?: string } = {}
    ) {
      loaderCallCount += 1
      return certificates
        .filter(
          (cert) =>
            (!filters.batch_code || cert.batch_code === filters.batch_code) &&
            (!filters.product_id || cert.product_id === filters.product_id)
        )
        .sort(
          (a, b) =>
            new Date(b.tested_at).getTime() - new Date(a.tested_at).getTime()
        )
    },
  }

  const query = {
    async graph(params: {
      entity: string
      filters?: { id?: string | string[]; handle?: string; status?: string }
    }) {
      if (params.entity !== "product") {
        return { data: [] }
      }
      const { id, handle, status } = params.filters ?? {}
      return {
        data: products.filter((p) => {
          if (status && p.status !== status) {
            return false
          }
          if (handle && p.handle !== handle) {
            return false
          }
          if (!matchIds(id, p.id)) {
            return false
          }
          return true
        }),
      }
    },
  }

  const container = createMedusaContainer()
  container.register({
    [SCIENCE_MODULE]: asValue(scienceService),
    [ContainerRegistrationKeys.QUERY]: asValue(query),
    [Modules.CACHE]: asValue(cache),
    [ContainerRegistrationKeys.LOGGER]: asValue({
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
      debug: jest.fn(),
    }),
  })

  return {
    container,
    cache,
    getLoaderCallCount: () => loaderCallCount,
  }
}

describe("Store Science, Formula, Goal & Quality API routes", () => {
  it("lists ingredients with goal grades, study counts, safety, filtering, pagination, and Redis caching", async () => {
    const env = createScienceStoreTestContainer()

    const req1 = {
      scope: env.container,
      validatedQuery: { limit: 50, offset: 0, goal: "focus", grade: "A" },
    } as unknown as MedusaRequest<unknown, never>
    const res1 = createMockResponse()

    await getIngredientsHandler(req1 as never, res1.res as never)

    expect(res1.headers["Cache-Control"]).toBe(SCIENCE_CACHE_CONTROL_HEADER)
    expect(res1.headers["X-Cache"]).toBe("MISS")

    const body1 = res1.getBody() as {
      ingredients: Array<{
        slug: string
        best_grade: string
        study_count: number
        grades_by_goal: unknown[]
      }>
      count: number
      limit: number
      offset: number
    }
    expect(body1.count).toBe(1)
    expect(body1.ingredients[0].slug).toBe("l-theanine")
    expect(body1.ingredients[0].best_grade).toBe("A")
    expect(body1.ingredients[0].study_count).toBe(1)
    expect(body1.ingredients[0].grades_by_goal).toHaveLength(2)

    const callsAfterMiss = env.getLoaderCallCount()

    // Second identical request should hit Redis cache without querying the module again
    const req2 = {
      scope: env.container,
      validatedQuery: { limit: 50, offset: 0, goal: "focus", grade: "A" },
    } as unknown as MedusaRequest<unknown, never>
    const res2 = createMockResponse()

    await getIngredientsHandler(req2 as never, res2.res as never)

    expect(res2.headers["X-Cache"]).toBe("HIT")
    expect(res2.getBody()).toEqual(body1)
    expect(env.getLoaderCallCount()).toBe(callsAfterMiss)
  })

  it("retrieves ingredient detail by slug with study filters, safety tags, and published products only", async () => {
    const env = createScienceStoreTestContainer()

    const req = {
      scope: env.container,
      params: { slug: "l-theanine" },
      validatedQuery: { goal: "focus", grade: "A" },
    } as unknown as MedusaRequest<unknown, never>
    const res = createMockResponse()

    await getIngredientBySlugHandler(req as never, res.res as never)

    const body = res.getBody() as {
      ingredient: {
        slug: string
        grades_by_goal: unknown[]
        studies: Array<{ id: string }>
        safety: { upper_limit: string; product_safety_tags: string[] }
        products: Array<{
          id: string
          study_dose_pct: number | null
          is_under_dosed: boolean
        }>
      }
    }

    expect(body.ingredient.slug).toBe("l-theanine")
    expect(body.ingredient.grades_by_goal).toHaveLength(2)
    expect(body.ingredient.studies).toHaveLength(1)
    expect(body.ingredient.safety.upper_limit).toBe("400 mg/day")
    expect(body.ingredient.safety.product_safety_tags).toContain(
      "under-dosed-demo"
    )
    expect(body.ingredient.products).toHaveLength(1)
    expect(body.ingredient.products[0]).toMatchObject({
      id: "prod_slp04",
      study_dose_pct: 40,
      is_under_dosed: true,
    })

    // Missing ingredient throws NOT_FOUND MedusaError
    await expect(
      getIngredientBySlugHandler(
        {
          scope: env.container,
          params: { slug: "non-existent" },
          validatedQuery: {},
        } as never,
        createMockResponse().res as never
      )
    ).rejects.toMatchObject({
      __isMedusaError: true,
      type: MedusaError.Types.NOT_FOUND,
    })
  })

  it("returns product formula lines by ID or handle with clinical study-dose comparison and under-dose flag", async () => {
    const env = createScienceStoreTestContainer()

    // Under-dosed product resolved by handle
    const resUnder = createMockResponse()
    await getProductFormulaHandler(
      {
        scope: env.container,
        params: { id: "calm-night-gummies" },
      } as unknown as MedusaRequest,
      resUnder.res as never
    )

    const underBody = resUnder.getBody() as {
      product_id: string
      has_under_dosed: boolean
      under_dosed_count: number
      formula_lines: Array<{
        study_dose_pct: number | null
        is_under_dosed: boolean
        dose_status: string
      }>
    }
    expect(underBody.product_id).toBe("prod_slp04")
    expect(underBody.has_under_dosed).toBe(true)
    expect(underBody.under_dosed_count).toBe(1)
    expect(underBody.formula_lines[0]).toMatchObject({
      study_dose_pct: 40,
      is_under_dosed: true,
      dose_status: "under_dosed",
    })

    // Full-dose product with latest certificate
    const resFull = createMockResponse()
    await getProductFormulaHandler(
      {
        scope: env.container,
        params: { id: "prod_slp01" },
      } as unknown as MedusaRequest,
      resFull.res as never
    )

    const fullBody = resFull.getBody() as {
      has_under_dosed: boolean
      under_dosed_count: number
      latest_certificate: { batch_code: string } | null
      formula_lines: Array<{
        study_dose_pct: number | null
        is_under_dosed: boolean
        dose_status: string
      }>
    }
    expect(fullBody.has_under_dosed).toBe(false)
    expect(fullBody.under_dosed_count).toBe(0)
    expect(fullBody.latest_certificate?.batch_code).toBe("HAL-SLP01-B2")
    expect(fullBody.formula_lines[0]).toMatchObject({
      study_dose_pct: 100,
      is_under_dosed: false,
      dose_status: "at_or_above_study_dose",
    })

    // Draft products are never exposed on the Store formula endpoint
    await expect(
      getProductFormulaHandler(
        {
          scope: env.container,
          params: { id: "prod_draft" },
        } as unknown as MedusaRequest,
        createMockResponse().res as never
      )
    ).rejects.toMatchObject({
      __isMedusaError: true,
      type: MedusaError.Types.NOT_FOUND,
    })
  })

  it("lists goals with published product counts and retrieves goal detail sorted by best evidence", async () => {
    const env = createScienceStoreTestContainer()

    const listRes = createMockResponse()
    await getGoalsHandler(
      {
        scope: env.container,
        validatedQuery: { limit: 50, offset: 0 },
      } as never,
      listRes.res as never
    )

    const listBody = listRes.getBody() as {
      goals: Array<{ slug: string; product_count: number }>
      count: number
    }
    expect(listBody.count).toBe(2)
    const sleepSummary = listBody.goals.find((g) => g.slug === "sleep")
    expect(sleepSummary?.product_count).toBe(2) // Excludes draft product

    const detailRes = createMockResponse()
    await getGoalBySlugHandler(
      {
        scope: env.container,
        params: { slug: "sleep" },
      } as unknown as MedusaRequest,
      detailRes.res as never
    )

    const detailBody = detailRes.getBody() as {
      goal: {
        slug: string
        evidence_ingredients: Array<{ grade: string }>
        products: Array<{ id: string; lead_grade: string }>
      }
    }
    expect(detailBody.goal.slug).toBe("sleep")
    expect(detailBody.goal.evidence_ingredients.map((e) => e.grade)).toEqual([
      "B",
      "C",
    ])
    expect(detailBody.goal.products.map((p) => p.id)).toEqual([
      "prod_slp01",
      "prod_slp04",
    ])
  })

  it("retrieves batch certificates case-insensitively with product metadata and sibling batches", async () => {
    const env = createScienceStoreTestContainer()

    const res = createMockResponse()
    await getQualityBatchHandler(
      {
        scope: env.container,
        params: { batch: "hal-slp01-b1" },
      } as unknown as MedusaRequest,
      res.res as never
    )

    const body = res.getBody() as {
      certificate: {
        batch_code: string
        product: { handle: string; sku: string } | null
        other_batches: Array<{ batch_code: string }>
      }
    }

    expect(res.headers["X-Cache"]).toBe("MISS")
    expect(body.certificate.batch_code).toBe("HAL-SLP01-B1")
    expect(body.certificate.product).toMatchObject({
      handle: "magnesium-glycinate",
      sku: "SLP-01",
    })
    expect(body.certificate.other_batches.map((b) => b.batch_code)).toEqual([
      "HAL-SLP01-B2",
    ])
  })

  it("invalidates Science caches on workflow mutation, product events, and direct invalidation", async () => {
    const env = createScienceStoreTestContainer()

    // Populate cache via GET /store/goals
    await getGoalsHandler(
      {
        scope: env.container,
        validatedQuery: { limit: 50, offset: 0 },
      } as never,
      createMockResponse().res as never
    )
    expect(env.cache.store.size).toBe(1)

    // Science workflow invalidates cached keys automatically
    await updateIngredientWorkflow(env.container).run({
      input: { id: "ing_mag", upper_limit: "350 mg/day" },
    })
    expect(env.cache.store.size).toBe(0)

    // Re-populate and verify product event subscriber invalidates cache too
    await getGoalsHandler(
      {
        scope: env.container,
        validatedQuery: { limit: 50, offset: 0 },
      } as never,
      createMockResponse().res as never
    )
    expect(env.cache.store.size).toBe(1)

    await handleScienceProductCacheInvalidation({
      event: { name: "product.updated", data: { id: "prod_slp01" } },
      container: env.container,
    } as never)
    expect(env.cache.store.size).toBe(0)

    await invalidateScienceCache(env.container)
    expect(env.cache.invalidateCalls.length).toBeGreaterThanOrEqual(3)
  })

  it("serves and matches the static OpenAPI 3.1.0 specification covering all Science Store routes", async () => {
    const specPaths = Object.keys(SCIENCE_STORE_OPENAPI_SPEC.paths)
    expect(specPaths).toEqual([
      "/store/science/ingredients",
      "/store/science/ingredients/{slug}",
      "/store/products/{id}/formula",
      "/store/goals",
      "/store/goals/{slug}",
      "/store/quality/{batch}",
    ])

    const staticSpecPath = resolve(
      process.cwd(),
      "openapi/store-science.openapi.json"
    )
    const staticSpec = JSON.parse(readFileSync(staticSpecPath, "utf8"))
    expect(staticSpec).toEqual(SCIENCE_STORE_OPENAPI_SPEC)

    const res = createMockResponse()
    await getOpenApiHandler({} as MedusaRequest, res.res)
    expect(res.getBody()).toEqual(SCIENCE_STORE_OPENAPI_SPEC)
  })
})
