/// <reference types="jest" />
import { asValue } from "@medusajs/framework/awilix"
import type { MedusaResponse } from "@medusajs/framework/http"
import {
  ContainerRegistrationKeys,
  createMedusaContainer,
} from "@medusajs/framework/utils"
import { POST as postStoreCartRegimen } from "../../../api/store/carts/[id]/regimen/route"
import {
  GET as getStoreQuizRegimenById,
  PATCH as patchStoreQuizRegimenById,
} from "../../../api/store/quiz/regimens/[id]/route"
import { POST as postStoreSaveRegimen } from "../../../api/store/quiz/regimens/[id]/save/route"
import { GET as getStoreSavedRegimens } from "../../../api/store/quiz/regimens/route"
import { PATCH as patchStoreResponseRegimen } from "../../../api/store/quiz/responses/[id]/regimen/route"
import { POST as postStoreQuizResponses } from "../../../api/store/quiz/responses/route"
import { evaluateCartPricingRules } from "../../../modules/pricing-rules"
import { PRIVACY_MODULE } from "../../../modules/privacy"
import { QUIZ_MODULE } from "../../../modules/quiz"
import { seedQuizCatalogAndRules } from "../../../modules/quiz/seed"
import { SAFETY_MODULE } from "../../../modules/safety"
import { seedSafetyInteractionRules } from "../../../modules/safety/seed"
import { PRODUCTS_DATA } from "../../../scripts/seed-data/products"
import { REGIMEN_CART_HOOKS, type RegimenCartItemToAdd } from "../regimen"

/**
 * Builds an in-memory container harness wiring Privacy, Safety, Quiz, product variants,
 * and mock Cart storage so the full regimen edit/save/cart flow can run cleanly in unit tests.
 */
function createRegimenCartHarness() {
  let seq = 1
  const nextId = (prefix: string) => `${prefix}_${seq++}`

  const consentStore = new Map<string, Record<string, unknown>>()
  const auditLogs: Array<Record<string, unknown>> = []
  const quizStore = new Map<string, Record<string, unknown>>()
  const questionStore = new Map<string, Record<string, unknown>>()
  const optionStore = new Map<string, Record<string, unknown>>()
  const recRuleStore = new Map<string, Record<string, unknown>>()
  const responseStore = new Map<string, Record<string, unknown>>()
  const regimenStore = new Map<string, Record<string, unknown>>()
  const safetyRuleStore = new Map<string, Record<string, unknown>>()

  const carts = new Map<
    string,
    {
      id: string
      currency_code: string
      items: Array<{
        id: string
        product_id: string
        variant_id: string
        title: string
        quantity: number
        unit_price: number
        metadata: Record<string, unknown>
      }>
    }
  >()

  carts.set("cart_1", {
    id: "cart_1",
    currency_code: "usd",
    items: [],
  })

  const productFixturesByHandle = new Map(
    PRODUCTS_DATA.map((p) => [p.handle, p])
  )
  const fixtureByVariantId = new Map<
    string,
    { product: (typeof PRODUCTS_DATA)[number]; unit_price: number }
  >()
  for (const p of PRODUCTS_DATA) {
    fixtureByVariantId.set(`var_${p.sku}`, {
      product: p,
      unit_price: p.usd_one_time,
    })
    if (p.has_90_serving_pack) {
      fixtureByVariantId.set(`var_${p.sku}-90`, {
        product: p,
        unit_price: Math.round(p.usd_one_time * 3 * 0.9 * 100) / 100,
      })
    }
  }

  const matchesFilter = (
    row: Record<string, unknown>,
    filters: Record<string, unknown> = {}
  ) =>
    Object.entries(filters).every(([key, expected]) => {
      if (expected === undefined) {
        return true
      }
      return row[key] === expected
    })

  const privacyService = {
    createConsentRecords: async (
      data: Record<string, unknown> | Array<Record<string, unknown>>
    ) => {
      const items = Array.isArray(data) ? data : [data]
      const created = items.map((item) => {
        const record = { id: nextId("cons"), ...item }
        consentStore.set(String(record.id), record)
        return record
      })
      return Array.isArray(data) ? created : created[0]
    },
    retrieveConsentRecord: async (id: string) => {
      const found = consentStore.get(id)
      if (!found) {
        throw new Error(`Missing ConsentRecord ${id}`)
      }
      return found
    },
    listConsentRecords: async (filters: Record<string, unknown> = {}) =>
      Array.from(consentStore.values()).filter((r) => matchesFilter(r, filters)),
    updateConsentRecords: async (data: Record<string, unknown>) => {
      const existing = consentStore.get(String(data.id))
      const updated = { ...existing, ...data }
      consentStore.set(String(data.id), updated)
      return updated
    },
    createAuditLogs: async (data: Record<string, unknown>) => {
      const record = { id: nextId("aud"), ...data }
      auditLogs.push(record)
      return record
    },
  }

  const safetyService = {
    listInteractionRules: async (filters: Record<string, unknown> = {}) =>
      Array.from(safetyRuleStore.values()).filter((r) =>
        matchesFilter(r, filters)
      ),
    createInteractionRules: async (
      data: Record<string, unknown> | Array<Record<string, unknown>>
    ) => {
      const items = Array.isArray(data) ? data : [data]
      const created = items.map((item) => {
        const record: Record<string, unknown> = { id: nextId("srule"), ...item }
        safetyRuleStore.set(String(record.code), record)
        return record
      })
      return Array.isArray(data) ? created : created[0]
    },
    updateInteractionRules: async (data: Record<string, unknown>) => {
      const existing = Array.from(safetyRuleStore.values()).find(
        (r) => r.id === data.id
      )
      const updated: Record<string, unknown> = { ...existing, ...data }
      safetyRuleStore.set(String(updated.code), updated)
      return updated
    },
  }

  const quizService = {
    listQuizzes: async (filters: Record<string, unknown> = {}) =>
      Array.from(quizStore.values()).filter((r) => matchesFilter(r, filters)),
    createQuizzes: async (data: Record<string, unknown>) => {
      const record = { id: nextId("quiz"), ...data }
      quizStore.set(String(record.id), record)
      return record
    },
    updateQuizzes: async (data: Record<string, unknown>) => {
      const updated = { ...quizStore.get(String(data.id)), ...data }
      quizStore.set(String(data.id), updated)
      return updated
    },
    listQuestions: async (filters: Record<string, unknown> = {}) =>
      Array.from(questionStore.values())
        .filter((r) => matchesFilter(r, filters))
        .map((q) => ({
          ...q,
          options: Array.from(optionStore.values()).filter(
            (opt) => opt.question_id === q.id
          ),
        })),
    createQuestions: async (data: Record<string, unknown>) => {
      const record = { id: nextId("qst"), ...data }
      questionStore.set(String(record.id), record)
      return record
    },
    updateQuestions: async (data: Record<string, unknown>) => {
      const updated = { ...questionStore.get(String(data.id)), ...data }
      questionStore.set(String(data.id), updated)
      return updated
    },
    listOptions: async (filters: Record<string, unknown> = {}) =>
      Array.from(optionStore.values()).filter((r) => matchesFilter(r, filters)),
    createOptions: async (data: Record<string, unknown>) => {
      const record = { id: nextId("qopt"), ...data }
      optionStore.set(String(record.id), record)
      return record
    },
    updateOptions: async (data: Record<string, unknown>) => {
      const updated = { ...optionStore.get(String(data.id)), ...data }
      optionStore.set(String(data.id), updated)
      return updated
    },
    listRecommendationRules: async (filters: Record<string, unknown> = {}) =>
      Array.from(recRuleStore.values()).filter((r) => matchesFilter(r, filters)),
    createRecommendationRules: async (data: Record<string, unknown>) => {
      const record = { id: nextId("recr"), ...data }
      recRuleStore.set(String(record.id), record)
      return record
    },
    updateRecommendationRules: async (data: Record<string, unknown>) => {
      const updated = { ...recRuleStore.get(String(data.id)), ...data }
      recRuleStore.set(String(data.id), updated)
      return updated
    },
    createQuizResponses: async (data: Record<string, unknown>) => {
      const record = { id: nextId("qresp"), ...data }
      responseStore.set(String(record.id), record)
      return record
    },
    retrieveQuizResponse: async (id: string) => {
      const found = responseStore.get(id)
      if (!found) {
        throw new Error(`QuizResponse '${id}' not found`)
      }
      return found
    },
    listQuizResponses: async (filters: Record<string, unknown> = {}) =>
      Array.from(responseStore.values()).filter((r) =>
        matchesFilter(r, filters)
      ),
    updateQuizResponses: async (data: Record<string, unknown>) => {
      const updated = { ...responseStore.get(String(data.id)), ...data }
      responseStore.set(String(data.id), updated)
      return updated
    },
    listRegimen: async (filters: Record<string, unknown> = {}) =>
      Array.from(regimenStore.values()).filter((r) => matchesFilter(r, filters)),
    retrieveRegimen: async (id: string) => {
      const found = regimenStore.get(id)
      if (!found) {
        throw new Error(`Regimen '${id}' not found`)
      }
      return found
    },
    createRegimen: async (data: Record<string, unknown>) => {
      const record = { id: nextId("regm"), ...data }
      regimenStore.set(String(record.id), record)
      return record
    },
    updateRegimen: async (data: Record<string, unknown>) => {
      const updated = { ...regimenStore.get(String(data.id)), ...data }
      regimenStore.set(String(data.id), updated)
      return updated
    },
  }

  const queryGraph = {
    graph: async ({
      entity,
      filters,
    }: {
      entity: string
      filters?: { handle?: string[] }
    }) => {
      if (entity === "product" && Array.isArray(filters?.handle)) {
        const rows = filters.handle
          .map((h) => productFixturesByHandle.get(h))
          .filter((p): p is NonNullable<typeof p> => Boolean(p))
          .map((p) => ({
            id: p.sku,
            handle: p.handle,
            variants: [
              { id: `var_${p.sku}`, sku: p.sku },
              ...(p.has_90_serving_pack
                ? [{ id: `var_${p.sku}-90`, sku: `${p.sku}-90` }]
                : []),
            ],
          }))
        return { data: rows }
      }
      return { data: [] }
    },
  }

  const container = createMedusaContainer()
  container.register({
    [ContainerRegistrationKeys.LOGGER]: asValue({
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
      debug: jest.fn(),
    }),
    [ContainerRegistrationKeys.QUERY]: asValue(queryGraph),
    [PRIVACY_MODULE]: asValue(privacyService),
    [SAFETY_MODULE]: asValue(safetyService),
    [QUIZ_MODULE]: asValue(quizService),
  })

  return {
    container,
    carts,
    fixtureByVariantId,
    regimenStore,
    responseStore,
    consentStore,
    auditLogs,
  }
}

/**
 * Helper to create a mock HTTP response capturing status code and JSON body.
 */
function createMockRes() {
  const out = {
    statusCode: 200,
    body: undefined as unknown,
  }
  const res = {
    status(code: number) {
      out.statusCode = code
      return this
    },
    json(payload: unknown) {
      out.body = payload
      return this
    },
  } as unknown as MedusaResponse
  return { res, out }
}

describe("Regimen builder, customer editing, account saving, and add-regimen-to-cart", () => {
  afterEach(() => {
    delete REGIMEN_CART_HOOKS.addItemsToCart
    delete REGIMEN_CART_HOOKS.applyCartPricing
    delete REGIMEN_CART_HOOKS.refreshPaymentCollection
  })

  it("populates daily_schedule (morning/evening), enforces Safety on edits, and saves to customer account", async () => {
    const harness = createRegimenCartHarness()
    await seedSafetyInteractionRules(harness.container)
    await seedQuizCatalogAndRules(harness.container)

    const { res: resSubmit, out: outSubmit } = createMockRes()
    await postStoreQuizResponses(
      {
        scope: harness.container,
        headers: {},
        validatedBody: {
          anonymous_id: "anon_reg_edit_1",
          consent: { accepted: true },
          answers: {
            age_range: "30_44",
            sex: "female",
            diet: "vegan",
            ranked_goals: ["sleep", "focus", "energy"],
            sleep_pattern: "trouble_winding_down",
            focus_pattern: "deep_work_blocks_caffeine_ok",
            energy_pattern: "indoor_desk_schedule",
            medications: ["blood_thinners"],
            conditions: ["none"],
            allergies: ["none"],
            preferred_format: "capsule",
            monthly_budget: "balanced_40_80",
          },
        },
      } as never,
      resSubmit
    )

    const submitBody = outSubmit.body as {
      response_id: string
      regimen_id: string
      regimen: {
        items: Array<{ sku: string; daily_timing: string; reasons: string[] }>
        daily_schedule: {
          morning: unknown[]
          afternoon: unknown[]
          with_meals: unknown[]
          evening: unknown[]
        }
        removed_for_safety: Array<{ sku: string; reasons: string[] }>
      }
    }

    expect(submitBody.regimen_id).toBeTruthy()
    expect(submitBody.regimen.items.length).toBeGreaterThanOrEqual(2)
    expect(
      submitBody.regimen.daily_schedule.morning.length +
        submitBody.regimen.daily_schedule.evening.length +
        submitBody.regimen.daily_schedule.with_meals.length +
        submitBody.regimen.daily_schedule.afternoon.length
    ).toBe(submitBody.regimen.items.length)
    expect(submitBody.regimen.removed_for_safety.length).toBeGreaterThan(0)

    // Customer edits regimen: rename, remove first item, add safe gut item (GUT-01),
    // AND attempt to add unsafe AGE-03 (Vitamin K2 with blood_thinners) -> Safety blocks AGE-03!
    const skuToRemove = submitBody.regimen.items[0].sku
    const skuToCustomize = submitBody.regimen.items[1].sku

    const { res: resEdit, out: outEdit } = createMockRes()
    await patchStoreQuizRegimenById(
      {
        scope: harness.container,
        params: { id: submitBody.regimen_id },
        headers: { "x-anonymous-id": "anon_reg_edit_1" },
        validatedBody: {
          name: "My Vegan Sleep & Focus Plan",
          remove_skus: [skuToRemove],
          add_skus: ["GUT-01", "AGE-03"],
          item_updates: [
            {
              sku: skuToCustomize,
              pack_size: "90",
              quantity: 2,
              daily_timing: "evening",
            },
          ],
        },
      } as never,
      resEdit
    )

    const edited = outEdit.body as {
      id: string
      name: string
      edited_by_customer: boolean
      items: Array<{
        sku: string
        pack_size?: string
        quantity?: number
        daily_timing: string
      }>
      daily_schedule: { evening: Array<{ sku: string }> }
      removed_for_safety: Array<{ sku: string; reasons: string[] }>
    }

    expect(edited.name).toBe("My Vegan Sleep & Focus Plan")
    expect(edited.edited_by_customer).toBe(true)
    const editedSkus = edited.items.map((i) => i.sku)
    expect(editedSkus).not.toContain(skuToRemove)
    expect(editedSkus).toContain("GUT-01")
    // AGE-03 was moved to removed_for_safety due to blood_thinners exclusion!
    expect(editedSkus).not.toContain("AGE-03")
    expect(edited.removed_for_safety.some((r) => r.sku === "AGE-03")).toBe(true)

    const updatedItem = edited.items.find((i) => i.sku === skuToCustomize)
    expect(updatedItem?.pack_size).toBe("90")
    expect(updatedItem?.quantity).toBe(2)
    expect(
      edited.daily_schedule.evening.some((e) => e.sku === skuToCustomize)
    ).toBe(true)

    // Save regimen to authenticated customer account
    const { res: resSave, out: outSave } = createMockRes()
    await postStoreSaveRegimen(
      {
        scope: harness.container,
        params: { id: submitBody.regimen_id },
        auth_context: { actor_type: "customer", actor_id: "cus_saver_1" },
        headers: { "x-anonymous-id": "anon_reg_edit_1" },
        validatedBody: {
          name: "Saved Evening Regimen",
          anonymous_id: "anon_reg_edit_1",
        },
      } as never,
      resSave
    )

    const savedBody = outSave.body as {
      is_saved: boolean
      saved_at: string | null
      customer_id: string
      name: string
    }
    expect(savedBody.is_saved).toBe(true)
    expect(savedBody.saved_at).toBeTruthy()
    expect(savedBody.customer_id).toBe("cus_saver_1")
    expect(savedBody.name).toBe("Saved Evening Regimen")

    // Verify customer's saved list + direct GET /store/quiz/regimens/:id + PATCH via response route
    const { res: resList, out: outList } = createMockRes()
    await getStoreSavedRegimens(
      {
        scope: harness.container,
        auth_context: { actor_type: "customer", actor_id: "cus_saver_1" },
      } as never,
      resList
    )
    const listed = outList.body as { regimens: Array<{ id: string }> }
    expect(listed.regimens.map((r) => r.id)).toContain(submitBody.regimen_id)

    const { res: resGet, out: outGet } = createMockRes()
    await getStoreQuizRegimenById(
      {
        scope: harness.container,
        params: { id: submitBody.regimen_id },
        auth_context: { actor_type: "customer", actor_id: "cus_saver_1" },
        headers: {},
        validatedQuery: {},
      } as never,
      resGet
    )
    expect((outGet.body as { id: string }).id).toBe(submitBody.regimen_id)

    const { res: resRespPatch, out: outRespPatch } = createMockRes()
    await patchStoreResponseRegimen(
      {
        scope: harness.container,
        params: { id: submitBody.response_id },
        auth_context: { actor_type: "customer", actor_id: "cus_saver_1" },
        headers: {},
        validatedBody: { name: "Updated via response route" },
      } as never,
      resRespPatch
    )
    expect((outRespPatch.body as { name: string }).name).toBe(
      "Updated via response route"
    )
  })

  it("adds regimen as grouped subscription lines with bundle pricing via POST /store/carts/:id/regimen", async () => {
    const harness = createRegimenCartHarness()
    await seedSafetyInteractionRules(harness.container)
    await seedQuizCatalogAndRules(harness.container)

    REGIMEN_CART_HOOKS.addItemsToCart = async (
      _container,
      { cart_id, items }: { cart_id: string; items: RegimenCartItemToAdd[] }
    ) => {
      const cart = harness.carts.get(cart_id)!
      for (let i = 0; i < items.length; i++) {
        const entry = items[i]
        const fixtureInfo = harness.fixtureByVariantId.get(entry.variant_id)
        cart.items.push({
          id: `li_${i + 1}`,
          product_id: fixtureInfo?.product.sku ?? `prod_${i + 1}`,
          variant_id: entry.variant_id,
          title: fixtureInfo?.product.title ?? "Item",
          quantity: entry.quantity,
          unit_price: fixtureInfo?.unit_price ?? 28,
          metadata: entry.metadata,
        })
      }
    }

    REGIMEN_CART_HOOKS.applyCartPricing = async (_container, input) => {
      const cart = harness.carts.get(input.cart_id)!
      return evaluateCartPricingRules({
        currency_code: cart.currency_code,
        is_new_subscriber: input.force_is_new_subscriber ?? true,
        cart_metadata: {
          billing_plan: input.billing_plan,
          is_quiz_regimen: input.is_quiz_regimen,
        },
        items: cart.items,
      })
    }

    REGIMEN_CART_HOOKS.refreshPaymentCollection = async () => {
      return
    }

    // Create 3-product regimen via quiz
    const { res: resSubmit, out: outSubmit } = createMockRes()
    await postStoreQuizResponses(
      {
        scope: harness.container,
        headers: {},
        validatedBody: {
          anonymous_id: "anon_cart_1",
          consent: { accepted: true },
          answers: {
            age_range: "30_44",
            sex: "male",
            diet: "omnivore",
            ranked_goals: ["sleep", "focus", "stress"],
            sleep_pattern: "trouble_winding_down",
            focus_pattern: "deep_work_blocks_caffeine_ok",
            stress_pattern: "persistent_workday_pressure",
            medications: ["none"],
            conditions: ["none"],
            allergies: ["none"],
            preferred_format: "capsule",
            monthly_budget: "balanced_40_80",
          },
        },
      } as never,
      resSubmit
    )
    const submitBody = outSubmit.body as {
      regimen_id: string
      regimen: { items: Array<{ sku: string }> }
    }
    expect(submitBody.regimen.items.length).toBe(3)

    // Add entire regimen to cart as grouped subscription lines with 60-day cadence + prepaid 3m bundle pricing
    const { res: resCart, out: outCart } = createMockRes()
    await postStoreCartRegimen(
      {
        scope: harness.container,
        params: { id: "cart_1" },
        headers: { "x-anonymous-id": "anon_cart_1" },
        validatedBody: {
          regimen_id: submitBody.regimen_id,
          billing_plan: "prepaid_3m",
          cadence_days: 60,
          force_is_new_subscriber: true,
        },
      } as never,
      resCart
    )

    expect(outCart.statusCode).toBe(200)
    const cartBody = outCart.body as {
      cart_id: string
      regimen_id: string
      regimen_group_id: string
      billing_plan: string
      cadence_days: number
      added_items: Array<{
        variant_id: string
        metadata: Record<string, unknown>
      }>
      pricing: {
        is_bundle: boolean
        is_quiz_regimen: boolean
        lines: Array<{
          purchase_type: string
          billing_plan: string
          discounts: Array<{ code: string }>
        }>
      }
    }

    expect(cartBody.regimen_group_id).toBe(`reggrp_${submitBody.regimen_id}`)
    expect(cartBody.cadence_days).toBe(60)
    expect(cartBody.added_items).toHaveLength(3)

    for (const added of cartBody.added_items) {
      expect(added.metadata.purchase_type).toBe("subscription")
      expect(added.metadata.is_subscription).toBe(true)
      expect(added.metadata.is_quiz_regimen).toBe(true)
      expect(added.metadata.regimen_id).toBe(submitBody.regimen_id)
      expect(added.metadata.regimen_group_id).toBe(cartBody.regimen_group_id)
      expect(added.metadata.cadence_days).toBe(60)
    }

    expect(cartBody.pricing.is_bundle).toBe(true)
    expect(cartBody.pricing.is_quiz_regimen).toBe(true)
    const firstLineCodes = cartBody.pricing.lines[0].discounts.map((d) => d.code)
    expect(firstLineCodes).toContain("HALDEN_INTRO_OFFER")
    expect(firstLineCodes).toContain("HALDEN_SUBSCRIBE_SAVE")
    expect(firstLineCodes).toContain("HALDEN_BUNDLE")
    expect(firstLineCodes).toContain("HALDEN_PREPAID_3M")

    // Under-18 regimen cannot be added to cart
    const { res: resU18, out: outU18 } = createMockRes()
    await postStoreQuizResponses(
      {
        scope: harness.container,
        headers: {},
        validatedBody: {
          anonymous_id: "anon_cart_u18",
          consent: { accepted: true },
          answers: { age_range: "under_18" },
        },
      } as never,
      resU18
    )
    const u18Body = outU18.body as { regimen_id: string }

    const { res: resBlockedCart } = createMockRes()
    await expect(
      postStoreCartRegimen(
        {
          scope: harness.container,
          params: { id: "cart_1" },
          headers: { "x-anonymous-id": "anon_cart_u18" },
          validatedBody: {
            regimen_id: u18Body.regimen_id,
            billing_plan: "monthly",
            cadence_days: 30,
          },
        } as never,
        resBlockedCart
      )
    ).rejects.toMatchObject({
      message: expect.stringMatching(/under-18/i),
    })
  })
})
