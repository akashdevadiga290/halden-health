import type {
  MedusaContainer,
  RemoteQueryFunction,
} from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { SCIENCE_MODULE } from "../science"
import type ScienceModuleService from "../science/service"
import {
  evaluateSafetyCheck,
  type InteractionRuleRecord,
  type SafetyCheckResult,
  type SafetyProductInput,
} from "./engine"
import { SAFETY_MODULE } from "./index"
import type SafetyModuleService from "./service"

export type SafetyCheckProductRef =
  | string
  | {
      product_id?: string
      id?: string
      handle?: string
      title?: string
      ingredient_slugs?: string[]
      safety_tags?: string[]
    }

export type RunSafetyCheckInput = {
  products?: SafetyCheckProductRef[]
  product_ids?: string[]
  medications?: string[]
  conditions?: string[]
  allergies?: string[]
  diet?: string | null
  pregnant_or_breastfeeding?: boolean
  under_18?: boolean
  age?: number | null
}

type NormalizedProductRef = {
  product_id?: string
  handle?: string
  title?: string
  ingredient_slugs: string[]
  safety_tags: string[]
}

/**
 * Normalizes flexible product references (ID strings, handle strings, or inline product descriptors).
 */
function normalizeProductRefs(input: RunSafetyCheckInput): NormalizedProductRef[] {
  const refs: NormalizedProductRef[] = []

  for (const item of input.products ?? []) {
    if (typeof item === "string") {
      const trimmed = item.trim()
      if (!trimmed) {
        continue
      }
      if (trimmed.startsWith("prod_")) {
        refs.push({
          product_id: trimmed,
          ingredient_slugs: [],
          safety_tags: [],
        })
      } else {
        refs.push({
          product_id: undefined,
          handle: trimmed,
          ingredient_slugs: [],
          safety_tags: [],
        })
      }
    } else if (item && typeof item === "object") {
      refs.push({
        product_id: item.product_id ?? item.id,
        handle: item.handle,
        title: item.title,
        ingredient_slugs: item.ingredient_slugs ?? [],
        safety_tags: item.safety_tags ?? [],
      })
    }
  }

  for (const rawId of input.product_ids ?? []) {
    const trimmed = rawId.trim()
    if (trimmed) {
      refs.push({
        product_id: trimmed,
        ingredient_slugs: [],
        safety_tags: [],
      })
    }
  }

  return refs
}

/**
 * Hydrates products, formula ingredient slugs, and active DB interaction rules, then
 * evaluates them through the shared deterministic safety rule engine.
 */
export async function runSafetyCheck(
  container: MedusaContainer,
  input: RunSafetyCheckInput
): Promise<SafetyCheckResult> {
  const refs = normalizeProductRefs(input)
  const safetyService = container.resolve<SafetyModuleService>(SAFETY_MODULE)
  const dbRules = await safetyService.listInteractionRules(
    { is_active: true },
    { take: 1000 }
  )

  const rules: InteractionRuleRecord[] = dbRules.map((rule) => ({
    code: rule.code,
    ingredient_slug: rule.ingredient_slug,
    trigger_type: rule.trigger_type,
    trigger_code: rule.trigger_code,
    severity: rule.severity,
    headline: rule.headline,
    plain_reason: rule.plain_reason,
    guidance: rule.guidance,
    is_active: rule.is_active,
  }))

  const idsToFetch = Array.from(
    new Set(
      refs.map((r) => r.product_id).filter((id): id is string => Boolean(id))
    )
  )
  const handlesToFetch = Array.from(
    new Set(
      refs
        .filter((r) => !r.product_id && Boolean(r.handle))
        .map((r) => r.handle as string)
    )
  )

  const productById = new Map<
    string,
    { id: string; handle?: string | null; title: string; metadata?: Record<string, unknown> | null }
  >()
  const productByHandle = new Map<
    string,
    { id: string; handle?: string | null; title: string; metadata?: Record<string, unknown> | null }
  >()

  if (idsToFetch.length > 0 || handlesToFetch.length > 0) {
    try {
      const query = container.resolve<RemoteQueryFunction>(
        ContainerRegistrationKeys.QUERY,
        { allowUnregistered: true }
      )

      if (query?.graph) {
        if (idsToFetch.length > 0) {
          const { data } = await query.graph({
            entity: "product",
            fields: ["id", "handle", "title", "metadata"],
            filters: { id: idsToFetch },
          })
          for (const row of data as Array<{
            id: string
            handle?: string | null
            title: string
            metadata?: Record<string, unknown> | null
          }>) {
            productById.set(row.id, row)
            if (row.handle) {
              productByHandle.set(row.handle, row)
            }
          }
        }

        if (handlesToFetch.length > 0) {
          const { data } = await query.graph({
            entity: "product",
            fields: ["id", "handle", "title", "metadata"],
            filters: { handle: handlesToFetch },
          })
          for (const row of data as Array<{
            id: string
            handle?: string | null
            title: string
            metadata?: Record<string, unknown> | null
          }>) {
            productById.set(row.id, row)
            if (row.handle) {
              productByHandle.set(row.handle, row)
            }
          }
        }
      }
    } catch {
      // Fall back to direct product descriptors when running without core product graph
    }
  }

  const allProductIds = Array.from(
    new Set([
      ...idsToFetch,
      ...Array.from(productById.keys()),
      ...Array.from(productByHandle.values()).map((p) => p.id),
    ])
  )

  const formulaSlugsByProduct = new Map<string, string[]>()
  const ingredientNamesBySlug: Record<string, string> = {}

  if (allProductIds.length > 0) {
    try {
      const scienceService = container.resolve<ScienceModuleService>(
        SCIENCE_MODULE,
        { allowUnregistered: true }
      )
      if (scienceService) {
        const formulaLines = await scienceService.listFormulaLines(
          { product_id: allProductIds },
          { relations: ["ingredient"], take: 2000 }
        )
        for (const line of formulaLines as Array<{
          product_id: string
          ingredient?: { slug?: string; name?: string } | null
        }>) {
          const slug = line.ingredient?.slug
          if (!slug) {
            continue
          }
          const list = formulaSlugsByProduct.get(line.product_id) ?? []
          if (!list.includes(slug)) {
            list.push(slug)
          }
          formulaSlugsByProduct.set(line.product_id, list)
          if (line.ingredient?.name) {
            ingredientNamesBySlug[slug] = line.ingredient.name
          }
        }
      }
    } catch {
      // Allow inline ingredient_slugs in standalone engine checks
    }
  }

  const resolvedProducts: SafetyProductInput[] = refs.map((ref, idx) => {
    const hydrated =
      (ref.product_id ? productById.get(ref.product_id) : undefined) ??
      (ref.handle ? productByHandle.get(ref.handle) : undefined)

    const resolvedId = hydrated?.id ?? ref.product_id ?? ref.handle ?? `item_${idx + 1}`
    const dbSlugs = formulaSlugsByProduct.get(resolvedId) ?? []
    const combinedSlugs = Array.from(
      new Set([...dbSlugs, ...ref.ingredient_slugs])
    )
    const metaSafetyTags = Array.isArray(hydrated?.metadata?.safety_tags)
      ? (hydrated?.metadata?.safety_tags as string[])
      : []

    return {
      product_id: resolvedId,
      product_handle: hydrated?.handle ?? ref.handle ?? null,
      product_title: hydrated?.title ?? ref.title ?? resolvedId,
      ingredient_slugs: combinedSlugs,
      ingredient_names_by_slug: ingredientNamesBySlug,
      safety_tags: Array.from(new Set([...metaSafetyTags, ...ref.safety_tags])),
    }
  })

  return evaluateSafetyCheck(
    {
      products: resolvedProducts,
      medications: input.medications,
      conditions: input.conditions,
      allergies: input.allergies,
      diet: input.diet,
      pregnant_or_breastfeeding: input.pregnant_or_breastfeeding,
      under_18: input.under_18,
      age: input.age,
    },
    rules
  )
}
