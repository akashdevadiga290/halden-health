import type {
  MedusaContainer,
  RemoteQueryFunction,
} from "@medusajs/framework/types"
import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils"
import {
  addToCartWorkflow,
  refreshPaymentCollectionForCartWorkflow,
} from "@medusajs/medusa/core-flows"
import {
  StepResponse,
  WorkflowResponse,
  createStep,
  createWorkflow,
} from "@medusajs/framework/workflows-sdk"
import { recordPrivacyAuditLog } from "../../modules/privacy/audit"
import { linkAnonymousConsentsToCustomer } from "../../modules/privacy/consent"
import type { CartPricingEvaluationResult } from "../../modules/pricing-rules"
import { QUIZ_MODULE } from "../../modules/quiz"
import { decryptQuizAnswers, hashResumeToken } from "../../modules/quiz/encryption"
import {
  applyCustomerEditsToRegimen,
  groupRegimenItemsByDailyTiming,
  type DailyTimingSlot,
  type RegimenDailySchedule,
  type RegimenEditItemPatch,
  type RegimenItemOutput,
  type RemovedForSafetyOutput,
} from "../../modules/quiz/engine"
import type QuizModuleService from "../../modules/quiz/service"
import { applyCartPricingRulesWorkflow } from "../pricing-rules"

export type RegimenCartItemToAdd = {
  variant_id: string
  quantity: number
  metadata: Record<string, unknown>
}

export type AddRegimenToCartHooks = {
  addItemsToCart?: (
    container: MedusaContainer,
    input: { cart_id: string; items: RegimenCartItemToAdd[] }
  ) => Promise<void>
  applyCartPricing?: (
    container: MedusaContainer,
    input: {
      cart_id: string
      billing_plan: "monthly" | "prepaid_3m"
      is_quiz_regimen: boolean
      force_is_new_subscriber?: boolean
    }
  ) => Promise<CartPricingEvaluationResult>
  refreshPaymentCollection?: (
    container: MedusaContainer,
    cartId: string
  ) => Promise<void>
}

/**
 * Overridable test hooks for unit testing cart/regimen integration without requiring
 * every Medusa core microservice module to be connected to a live Postgres database.
 */
export const REGIMEN_CART_HOOKS: AddRegimenToCartHooks = {}

export type RegimenResponseDTO = {
  id: string
  regimen_id: string
  response_id: string
  customer_id: string | null
  anonymous_id: string | null
  name: string | null
  headline_summary: string
  items: RegimenItemOutput[]
  daily_schedule: RegimenDailySchedule
  removed_for_safety: RemovedForSafetyOutput[]
  safety_notices: string[]
  under_18_blocked: boolean
  edited_by_customer: boolean
  is_saved: boolean
  saved_at: string | null
}

export type GetQuizRegimenByIdInput = {
  regimen_id?: string | null
  response_id?: string | null
  customer_id?: string | null
  anonymous_id?: string | null
  resume_token?: string | null
}

export type EditQuizRegimenInput = GetQuizRegimenByIdInput & {
  name?: string | null
  remove_skus?: string[]
  remove_product_ids?: string[]
  add_skus?: string[]
  add_product_ids?: string[]
  item_updates?: RegimenEditItemPatch[]
}

export type SaveRegimenToAccountInput = {
  regimen_id?: string | null
  response_id?: string | null
  customer_id: string
  anonymous_id?: string | null
  name?: string | null
}

export type ListSavedRegimensInput = {
  customer_id: string
}

export type AddRegimenToCartItemOverride = {
  sku?: string
  product_id?: string
  variant_id?: string
  quantity?: number
  pack_size?: "base" | "90"
}

export type AddRegimenToCartInput = {
  cart_id: string
  regimen_id?: string | null
  response_id?: string | null
  customer_id?: string | null
  anonymous_id?: string | null
  resume_token?: string | null
  billing_plan?: "monthly" | "prepaid_3m"
  cadence_days?: 30 | 60 | 90
  force_is_new_subscriber?: boolean
  items_override?: AddRegimenToCartItemOverride[]
}

type StoredRegimenRecord = {
  id: string
  response_id: string
  customer_id?: string | null
  anonymous_id?: string | null
  name?: string | null
  headline_summary: string
  items: unknown
  daily_schedule?: unknown
  removed_for_safety?: unknown
  safety_notices?: unknown
  under_18_blocked: boolean
  edited_by_customer?: boolean
  is_saved?: boolean
  saved_at?: Date | string | null
  metadata?: Record<string, unknown> | null
}

/**
 * Formats a persisted Regimen row into the public API response shape with grouped daily schedule.
 */
export function formatRegimenEntity(
  reg: StoredRegimenRecord
): RegimenResponseDTO {
  const items = (Array.isArray(reg.items)
    ? reg.items
    : []) as RegimenItemOutput[]
  const rawSchedule = reg.daily_schedule as RegimenDailySchedule | undefined
  const dailySchedule =
    rawSchedule &&
    typeof rawSchedule === "object" &&
    Array.isArray(rawSchedule.morning)
      ? rawSchedule
      : groupRegimenItemsByDailyTiming(items)

  const savedAtIso = reg.saved_at
    ? new Date(reg.saved_at).toISOString()
    : null

  return {
    id: reg.id,
    regimen_id: reg.id,
    response_id: reg.response_id,
    customer_id: reg.customer_id ?? null,
    anonymous_id: reg.anonymous_id ?? null,
    name: reg.name ?? null,
    headline_summary: reg.headline_summary,
    items,
    daily_schedule: dailySchedule,
    removed_for_safety: (Array.isArray(reg.removed_for_safety)
      ? reg.removed_for_safety
      : []) as RemovedForSafetyOutput[],
    safety_notices: (Array.isArray(reg.safety_notices)
      ? reg.safety_notices
      : []) as string[],
    under_18_blocked: Boolean(reg.under_18_blocked),
    edited_by_customer: Boolean(reg.edited_by_customer),
    is_saved: Boolean(reg.is_saved),
    saved_at: savedAtIso,
  }
}

/**
 * Resolves a Regimen by regimen_id or response_id and enforces caller ownership access.
 */
async function resolveRegimenAndAssertAccess(
  quizService: QuizModuleService,
  actor: GetQuizRegimenByIdInput
): Promise<{
  regimen: StoredRegimenRecord
  response: Awaited<
    ReturnType<QuizModuleService["retrieveQuizResponse"]>
  > | null
}> {
  let regimen: StoredRegimenRecord | undefined

  if (actor.regimen_id) {
    regimen = (await quizService.retrieveRegimen(
      actor.regimen_id
    )) as unknown as StoredRegimenRecord
  } else if (actor.response_id) {
    const found = await quizService.listRegimen(
      { response_id: actor.response_id },
      { take: 1 }
    )
    regimen = found[0] as unknown as StoredRegimenRecord | undefined
  }

  if (!regimen) {
    throw new MedusaError(
      MedusaError.Types.NOT_FOUND,
      `Regimen '${actor.regimen_id ?? actor.response_id ?? "unknown"}' was not found.`
    )
  }

  let linkedResponse: Awaited<
    ReturnType<QuizModuleService["retrieveQuizResponse"]>
  > | null = null
  if (regimen.response_id) {
    try {
      linkedResponse = await quizService.retrieveQuizResponse(regimen.response_id)
    } catch {
      linkedResponse = null
    }
  }

  if (actor.customer_id && regimen.customer_id === actor.customer_id) {
    return { regimen, response: linkedResponse }
  }
  if (
    actor.anonymous_id &&
    (regimen.anonymous_id === actor.anonymous_id ||
      linkedResponse?.anonymous_id === actor.anonymous_id)
  ) {
    return { regimen, response: linkedResponse }
  }
  if (actor.resume_token && linkedResponse?.resume_token_hash) {
    const incomingHash = hashResumeToken(actor.resume_token)
    const exp = linkedResponse.resume_token_expires_at
      ? new Date(linkedResponse.resume_token_expires_at)
      : null
    if (
      incomingHash === linkedResponse.resume_token_hash &&
      exp &&
      exp.getTime() > Date.now()
    ) {
      return { regimen, response: linkedResponse }
    }
  }
  if (
    !regimen.customer_id &&
    !regimen.anonymous_id &&
    !linkedResponse?.customer_id &&
    !linkedResponse?.anonymous_id
  ) {
    return { regimen, response: linkedResponse }
  }

  throw new MedusaError(
    MedusaError.Types.NOT_FOUND,
    `Regimen '${regimen.id}' was not found.`
  )
}

/**
 * Resolves live Medusa product variant IDs mapped by SKU or product handle/id.
 */
async function resolveVariantIdsForRegimenItems(
  container: MedusaContainer,
  items: RegimenItemOutput[],
  overrideBySku: Map<string, AddRegimenToCartItemOverride>
): Promise<Map<string, { variant_id: string; resolved_sku: string }>> {
  const result = new Map<string, { variant_id: string; resolved_sku: string }>()
  const desiredSkus = new Set<string>()
  const productHandles = new Set<string>()

  for (const item of items) {
    const skuKey = item.sku.toUpperCase()
    const ov = overrideBySku.get(skuKey)
    if (ov?.variant_id) {
      const targetSku =
        ov.pack_size === "90" ? `${item.sku}-90` : item.sku
      result.set(skuKey, { variant_id: ov.variant_id, resolved_sku: targetSku })
      continue
    }
    if (item.variant_id && (!ov?.pack_size || ov.pack_size === item.pack_size)) {
      const targetSku =
        item.pack_size === "90" ? `${item.sku}-90` : item.sku
      result.set(skuKey, { variant_id: item.variant_id, resolved_sku: targetSku })
      continue
    }

    const packSize = ov?.pack_size ?? item.pack_size ?? "base"
    if (packSize === "90") {
      desiredSkus.add(`${item.sku}-90`)
    }
    desiredSkus.add(item.sku)
    productHandles.add(item.handle)
  }

  if (desiredSkus.size === 0 && productHandles.size === 0) {
    return result
  }

  try {
    const query = container.resolve<RemoteQueryFunction>(
      ContainerRegistrationKeys.QUERY,
      { allowUnregistered: true }
    )
    if (!query?.graph) {
      return result
    }

    const { data: products } = await query.graph({
      entity: "product",
      fields: ["id", "handle", "variants.id", "variants.sku"],
      filters: { handle: Array.from(productHandles) },
    })

    const variantsByHandle = new Map<
      string,
      Array<{ id: string; sku?: string | null }>
    >()
    for (const prod of products as Array<{
      id: string
      handle?: string | null
      variants?: Array<{ id: string; sku?: string | null }> | null
    }>) {
      if (prod.handle) {
        variantsByHandle.set(prod.handle, prod.variants ?? [])
      }
    }

    for (const item of items) {
      const skuKey = item.sku.toUpperCase()
      if (result.has(skuKey)) {
        continue
      }
      const variants = variantsByHandle.get(item.handle) ?? []
      const ov = overrideBySku.get(skuKey)
      const packSize = ov?.pack_size ?? item.pack_size ?? "base"
      const preferredSku =
        packSize === "90" ? `${item.sku}-90` : item.sku
      const matchedVariant =
        variants.find((v) => v.sku === preferredSku) ??
        variants.find((v) => v.sku === item.sku) ??
        variants[0]

      if (matchedVariant?.id) {
        result.set(skuKey, {
          variant_id: matchedVariant.id,
          resolved_sku: matchedVariant.sku ?? preferredSku,
        })
      }
    }
  } catch {
    // Allow explicit variant_id / item.variant_id resolution in standalone tests
  }

  return result
}

const getQuizRegimenByIdStep = createStep(
  "get-quiz-regimen-by-id",
  async (input: GetQuizRegimenByIdInput, { container }) => {
    const quizService = container.resolve<QuizModuleService>(QUIZ_MODULE)
    const { regimen } = await resolveRegimenAndAssertAccess(quizService, input)
    return new StepResponse(formatRegimenEntity(regimen))
  }
)

/**
 * Fetches an individual Regimen by ID or response ID with daily timing schedule and safety metadata.
 */
export const getQuizRegimenByIdWorkflow = createWorkflow(
  "get-quiz-regimen-by-id",
  function (input: GetQuizRegimenByIdInput) {
    const result = getQuizRegimenByIdStep(input)
    return new WorkflowResponse(result)
  }
)

const editQuizRegimenStep = createStep(
  "edit-quiz-regimen",
  async (input: EditQuizRegimenInput, { container }) => {
    const quizService = container.resolve<QuizModuleService>(QUIZ_MODULE)
    const { regimen, response } = await resolveRegimenAndAssertAccess(
      quizService,
      input
    )

    if (regimen.under_18_blocked) {
      throw new MedusaError(
        MedusaError.Types.NOT_ALLOWED,
        "Under-18 stopped regimens cannot be modified or added to cart."
      )
    }

    const answers = response?.encrypted_answers
      ? decryptQuizAnswers(response.encrypted_answers)
      : {}

    const existingItems = (Array.isArray(regimen.items)
      ? regimen.items
      : []) as RegimenItemOutput[]
    const existingRemoved = (Array.isArray(regimen.removed_for_safety)
      ? regimen.removed_for_safety
      : []) as RemovedForSafetyOutput[]

    const edited = await applyCustomerEditsToRegimen(container, {
      existing_items: existingItems,
      existing_removed: existingRemoved,
      answers,
      remove_skus: input.remove_skus,
      remove_product_ids: input.remove_product_ids,
      add_skus: input.add_skus,
      add_product_ids: input.add_product_ids,
      item_updates: input.item_updates,
    })

    if (edited.items.length === 0) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "A regimen must retain at least 1 safe product."
      )
    }

    const nextName =
      input.name !== undefined ? input.name : regimen.name ?? null
    const updatedHeadline = `Your customized ${edited.items.length}-product plan.`

    const updated = (await quizService.updateRegimen({
      id: regimen.id,
      name: nextName,
      headline_summary: updatedHeadline,
      items: edited.items as unknown as Record<string, unknown>,
      daily_schedule: edited.daily_schedule as unknown as Record<
        string,
        unknown
      >,
      removed_for_safety:
        edited.removed_for_safety as unknown as Record<string, unknown>,
      safety_notices: edited.safety_notices as unknown as Record<
        string,
        unknown
      >,
      edited_by_customer: true,
    })) as unknown as StoredRegimenRecord

    await recordPrivacyAuditLog(container, {
      actor_type: input.customer_id ? "customer" : "system",
      actor_id: input.customer_id ?? input.anonymous_id ?? null,
      action: "regimen.edited",
      entity_type: "regimen",
      entity_id: regimen.id,
      after_state: {
        item_count: edited.items.length,
        skus: edited.items.map((i) => i.sku),
        removed_count: edited.removed_for_safety.length,
      },
    })

    return new StepResponse(formatRegimenEntity(updated))
  }
)

/**
 * Applies customer edits (adding, removing, resizing pack size, changing daily timing or name)
 * to a Regimen while re-running Safety interaction rules before cart checkout.
 */
export const editQuizRegimenWorkflow = createWorkflow(
  "edit-quiz-regimen",
  function (input: EditQuizRegimenInput) {
    const result = editQuizRegimenStep(input)
    return new WorkflowResponse(result)
  }
)

const saveRegimenToAccountStep = createStep(
  "save-regimen-to-account",
  async (input: SaveRegimenToAccountInput, { container }) => {
    if (!input.customer_id) {
      throw new MedusaError(
        MedusaError.Types.UNAUTHORIZED,
        "Customer authentication is required to save a regimen to your account."
      )
    }

    const quizService = container.resolve<QuizModuleService>(QUIZ_MODULE)
    const { regimen, response } = await resolveRegimenAndAssertAccess(
      quizService,
      {
        regimen_id: input.regimen_id,
        response_id: input.response_id,
        customer_id: input.customer_id,
        anonymous_id: input.anonymous_id,
      }
    )

    if (regimen.under_18_blocked) {
      throw new MedusaError(
        MedusaError.Types.NOT_ALLOWED,
        "Under-18 stopped regimens cannot be saved to an account."
      )
    }

    const savedAt = new Date()
    const nextName =
      input.name?.trim() || regimen.name || "My personalized regimen"

    const updated = (await quizService.updateRegimen({
      id: regimen.id,
      customer_id: input.customer_id,
      name: nextName,
      is_saved: true,
      saved_at: savedAt,
    })) as unknown as StoredRegimenRecord

    if (response && !response.customer_id) {
      await quizService.updateQuizResponses({
        id: response.id,
        customer_id: input.customer_id,
        linked_at: savedAt,
      })
    }

    if (input.anonymous_id) {
      await linkAnonymousConsentsToCustomer(
        container,
        input.anonymous_id,
        input.customer_id
      )
    }

    await recordPrivacyAuditLog(container, {
      actor_type: "customer",
      actor_id: input.customer_id,
      action: "regimen.saved",
      entity_type: "regimen",
      entity_id: regimen.id,
      after_state: {
        is_saved: true,
        name: nextName,
        customer_id: input.customer_id,
      },
    })

    return new StepResponse(formatRegimenEntity(updated))
  }
)

/**
 * Saves an existing or edited Regimen to the authenticated customer's account and attaches
 * any prior anonymous QuizResponse and ConsentRecord references cleanly.
 */
export const saveRegimenToAccountWorkflow = createWorkflow(
  "save-regimen-to-account",
  function (input: SaveRegimenToAccountInput) {
    const result = saveRegimenToAccountStep(input)
    return new WorkflowResponse(result)
  }
)

const listCustomerSavedRegimensStep = createStep(
  "list-customer-saved-regimens",
  async (input: ListSavedRegimensInput, { container }) => {
    const quizService = container.resolve<QuizModuleService>(QUIZ_MODULE)
    const rows = (await quizService.listRegimen(
      { customer_id: input.customer_id, is_saved: true },
      { take: 50, order: { saved_at: "DESC" } }
    )) as unknown as StoredRegimenRecord[]

    return new StepResponse({
      regimens: rows.map(formatRegimenEntity),
    })
  }
)

/**
 * Lists all saved regimens belonging to the authenticated customer.
 */
export const listCustomerSavedRegimensWorkflow = createWorkflow(
  "list-customer-saved-regimens",
  function (input: ListSavedRegimensInput) {
    const result = listCustomerSavedRegimensStep(input)
    return new WorkflowResponse(result)
  }
)

const addRegimenToCartStep = createStep(
  "add-regimen-to-cart",
  async (input: AddRegimenToCartInput, { container }) => {
    const quizService = container.resolve<QuizModuleService>(QUIZ_MODULE)
    const { regimen } = await resolveRegimenAndAssertAccess(quizService, {
      regimen_id: input.regimen_id,
      response_id: input.response_id,
      customer_id: input.customer_id,
      anonymous_id: input.anonymous_id,
      resume_token: input.resume_token,
    })

    if (regimen.under_18_blocked) {
      throw new MedusaError(
        MedusaError.Types.NOT_ALLOWED,
        "Cannot add an under-18 stopped regimen to cart."
      )
    }

    const dto = formatRegimenEntity(regimen)
    if (dto.items.length === 0) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Regimen has no items to add to cart."
      )
    }

    const overrideBySku = new Map<string, AddRegimenToCartItemOverride>()
    for (const ov of input.items_override ?? []) {
      if (ov.sku) {
        overrideBySku.set(ov.sku.trim().toUpperCase(), ov)
      }
    }

    const resolvedVariants = await resolveVariantIdsForRegimenItems(
      container,
      dto.items,
      overrideBySku
    )

    const billingPlan: "monthly" | "prepaid_3m" =
      input.billing_plan === "prepaid_3m" ? "prepaid_3m" : "monthly"
    const cadenceDays: 30 | 60 | 90 =
      input.cadence_days === 60 || input.cadence_days === 90
        ? input.cadence_days
        : 30
    const regimenGroupId = `reggrp_${regimen.id}`
    const regimenName = dto.name || "Find my plan regimen"

    const itemsToAdd: RegimenCartItemToAdd[] = dto.items.map((item) => {
      const skuKey = item.sku.toUpperCase()
      const resolved = resolvedVariants.get(skuKey)
      const override = overrideBySku.get(skuKey)
      if (!resolved?.variant_id) {
        throw new MedusaError(
          MedusaError.Types.INVALID_DATA,
          `Could not resolve a purchasable variant_id for regimen product '${item.sku}' (${item.title}).`
        )
      }

      const quantity = Math.max(
        1,
        Math.floor(override?.quantity ?? item.quantity ?? 1)
      )

      return {
        variant_id: resolved.variant_id,
        quantity,
        metadata: {
          purchase_type: "subscription",
          is_subscription: true,
          billing_plan: billingPlan,
          prepaid_months: billingPlan === "prepaid_3m" ? 3 : 1,
          cadence_days: cadenceDays,
          is_quiz_regimen: true,
          is_regimen: true,
          regimen_id: regimen.id,
          regimen_group_id: regimenGroupId,
          regimen_name: regimenName,
          daily_timing: item.daily_timing as DailyTimingSlot | string,
          sku: resolved.resolved_sku,
          reasons: item.reasons,
        },
      }
    })

    if (REGIMEN_CART_HOOKS.addItemsToCart) {
      await REGIMEN_CART_HOOKS.addItemsToCart(container, {
        cart_id: input.cart_id,
        items: itemsToAdd,
      })
    } else {
      await addToCartWorkflow(container).run({
        input: {
          cart_id: input.cart_id,
          items: itemsToAdd,
        },
      })
    }

    const pricing = REGIMEN_CART_HOOKS.applyCartPricing
      ? await REGIMEN_CART_HOOKS.applyCartPricing(container, {
          cart_id: input.cart_id,
          billing_plan: billingPlan,
          is_quiz_regimen: true,
          force_is_new_subscriber: input.force_is_new_subscriber,
        })
      : (
          await applyCartPricingRulesWorkflow(container).run({
            input: {
              cart_id: input.cart_id,
              billing_plan: billingPlan,
              is_quiz_regimen: true,
              force_is_new_subscriber: input.force_is_new_subscriber,
            },
          })
        ).result

    if (REGIMEN_CART_HOOKS.refreshPaymentCollection) {
      await REGIMEN_CART_HOOKS.refreshPaymentCollection(
        container,
        input.cart_id
      )
    } else {
      try {
        await refreshPaymentCollectionForCartWorkflow(container).run({
          input: { cart: { id: input.cart_id } },
        })
      } catch {
        // Payment collection may not exist before region/email steps on new draft carts
      }
    }

    await recordPrivacyAuditLog(container, {
      actor_type: input.customer_id ? "customer" : "system",
      actor_id: input.customer_id ?? input.anonymous_id ?? null,
      action: "regimen.added_to_cart",
      entity_type: "regimen",
      entity_id: regimen.id,
      metadata: {
        cart_id: input.cart_id,
        regimen_group_id: regimenGroupId,
        billing_plan: billingPlan,
        cadence_days: cadenceDays,
        item_count: itemsToAdd.length,
      },
    })

    return new StepResponse({
      cart_id: input.cart_id,
      regimen_id: regimen.id,
      regimen_group_id: regimenGroupId,
      regimen_name: regimenName,
      billing_plan: billingPlan,
      cadence_days: cadenceDays,
      added_items: itemsToAdd,
      daily_schedule: dto.daily_schedule,
      pricing,
    })
  }
)

/**
 * Adds every product in a Regimen to the target cart as grouped subscription line items
 * sharing regimen_group_id and cadence_days, and applies Halden bundle + subscription pricing rules.
 */
export const addRegimenToCartWorkflow = createWorkflow(
  "add-regimen-to-cart",
  function (input: AddRegimenToCartInput) {
    const result = addRegimenToCartStep(input)
    return new WorkflowResponse(result)
  }
)
