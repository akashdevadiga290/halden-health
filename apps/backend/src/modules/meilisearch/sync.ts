import type { MedusaContainer } from "@medusajs/framework/types"
import {
  ContainerRegistrationKeys,
  MedusaError,
  QueryContext,
} from "@medusajs/framework/utils"
import { SCIENCE_MODULE } from "../science"
import {
  computeDoseComparison,
  type default as ScienceModuleService,
} from "../science/service"
import {
  createMeilisearchClientFromEnv,
  type MeilisearchClient,
  type MeilisearchMultiSearchQuery,
} from "./client"
import type {
  MeiliGoalDocument,
  MeiliGroupedSearchResponse,
  MeiliIndexNames,
  MeiliIngredientDocument,
  MeiliProductDocument,
  MeiliProductDoseItem,
  MeiliProductPriceCurrency,
  ScienceChangedEventPayload,
} from "./types"

const CURRENCIES = ["usd", "gbp", "inr"] as const
const GRADE_RANK: Record<string, number> = {
  A: 0,
  B: 1,
  C: 2,
  UNGRADED: 3,
}

const DIET_TAG_WHITELIST = new Set([
  "vegan",
  "gluten-free",
  "dairy",
  "fish-or-gelatin",
])

export type MeilisearchTarget = {
  client: MeilisearchClient
  indexNames: MeiliIndexNames
}

export type SyncOptions = {
  waitForCompletion?: boolean
  target?: MeilisearchTarget
}

export type CatalogSearchInput = {
  q: string
  limit?: number
  goal?: string
  grade?: "A" | "B" | "C" | "UNGRADED"
  format?: string
  diet_tag?: string
  currency?: "usd" | "gbp" | "inr"
  max_price?: number
  result_types?: Array<"product" | "ingredient" | "goal">
}

type RawGoal = {
  id: string
  slug: string
  name: string
  tagline?: string | null
  explainer?: string
  lifestyle_tips?: unknown
}

type RawIngredient = {
  id: string
  slug: string
  name: string
  form: string
  source: string
  description?: string | null
  upper_limit?: string | null
  allergens?: unknown
}

type RawEvidenceGrade = {
  id: string
  ingredient_id?: string
  goal_id?: string
  grade: "A" | "B" | "C" | "UNGRADED"
  goal?: RawGoal | null
  ingredient?: RawIngredient | null
}

type RawStudy = {
  id: string
  ingredient_id?: string
}

type RawFormulaLine = {
  id: string
  product_id: string
  ingredient_id?: string
  amount_per_serving: number
  unit: string
  form_used?: string | null
  study_dose?: number | null
  is_lead: boolean
  display_order: number
  ingredient?: RawIngredient | null
}

type RawVariant = {
  id: string
  title?: string | null
  metadata?: Record<string, unknown> | null
  calculated_price?: {
    calculated_amount?: number | null
  } | null
  inventory_items?: Array<{
    inventory?: {
      location_levels?: Array<{
        stocked_quantity?: number | null
        reserved_quantity?: number | null
      } | null> | null
    } | null
  } | null> | null
}

type RawProductRow = {
  id: string
  title: string
  handle: string
  thumbnail?: string | null
  description?: string | null
  status?: string | null
  metadata?: Record<string, unknown> | null
  sales_channels?: Array<{ id?: string | null } | null> | null
  goals?: Array<RawGoal | null> | null
  variants?: Array<RawVariant | null> | null
}

/**
 * Returns Meilisearch index settings with typo tolerance, searchable fields, facets, and sort keys.
 */
export function buildMeilisearchIndexSettings(indexNames: MeiliIndexNames) {
  const sharedTypoTolerance = {
    enabled: true,
    minWordSizeForTypos: {
      oneTypo: 4,
      twoTypos: 8,
    },
  }

  return {
    [indexNames.products]: {
      searchableAttributes: [
        "name",
        "ingredients",
        "doses_summary",
        "goals",
        "sku",
        "benefit_claim",
        "format",
        "diet_tags",
        "description",
        "handle",
      ],
      filterableAttributes: [
        "result_type",
        "goal_slugs",
        "goals",
        "evidence_grade",
        "format_category",
        "diet_tags",
        "safety_tags",
        "ingredient_slugs",
        "has_under_dosed",
        "in_stock",
        "min_price_usd",
        "min_price_gbp",
        "min_price_inr",
        "sales_channel_ids",
      ],
      sortableAttributes: [
        "min_price_usd",
        "min_price_gbp",
        "min_price_inr",
        "evidence_grade",
        "name",
      ],
      typoTolerance: sharedTypoTolerance,
    },
    [indexNames.ingredients]: {
      searchableAttributes: [
        "name",
        "form",
        "goals",
        "source",
        "description",
        "slug",
      ],
      filterableAttributes: [
        "result_type",
        "goal_slugs",
        "best_grade",
        "allergens",
      ],
      sortableAttributes: ["name", "product_count", "study_count"],
      typoTolerance: sharedTypoTolerance,
    },
    [indexNames.goals]: {
      searchableAttributes: [
        "name",
        "tagline",
        "explainer",
        "ingredient_names",
        "slug",
      ],
      filterableAttributes: ["result_type"],
      sortableAttributes: ["name", "product_count"],
      typoTolerance: sharedTypoTolerance,
    },
  }
}

/**
 * Safely coerces an unknown JSON value into an array of strings.
 */
function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return []
  }
  return value.filter((item): item is string => typeof item === "string")
}

/**
 * Reads a nullable string field out of product metadata.
 */
function metaString(
  metadata: Record<string, unknown> | null | undefined,
  key: string
): string | null {
  const val = metadata?.[key]
  return typeof val === "string" ? val : null
}

/**
 * Reads a nullable finite number out of product metadata.
 */
function metaNumber(
  metadata: Record<string, unknown> | null | undefined,
  key: string
): number | null {
  const val = metadata?.[key]
  return typeof val === "number" && Number.isFinite(val) ? val : null
}

/**
 * Escapes a string value inside double-quoted Meilisearch filter expressions.
 */
function quoteFilterValue(value: string): string {
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`
}

/**
 * Formats a concise human-readable dose string (e.g. "200 mg").
 */
function formatDoseLabel(amount: number, unit: string): string {
  return `${amount} ${unit}`.trim()
}

/**
 * Ensures all three Meilisearch indexes exist and have current typo-tolerance and filter settings.
 */
export async function ensureMeilisearchIndexes(
  target: MeilisearchTarget
): Promise<void> {
  const settingsMap = buildMeilisearchIndexSettings(target.indexNames)

  for (const indexUid of Object.values(target.indexNames)) {
    await target.client.ensureIndex(indexUid, "id")
    await target.client.updateSettings(indexUid, settingsMap[indexUid], true)
  }
}

/**
 * Resolves the active Meilisearch client target or returns null when disabled/unconfigured.
 */
function resolveTarget(explicit?: MeilisearchTarget): MeilisearchTarget | null {
  if (explicit) {
    return explicit
  }
  const envTarget = createMeilisearchClientFromEnv()
  if (!envTarget) {
    return null
  }
  return {
    client: envTarget.client,
    indexNames: envTarget.config.indexNames,
  }
}

/**
 * Reads product pricing across USD, GBP, and INR without N+1 queries.
 */
async function loadMultiCurrencyProductPrices(
  container: MedusaContainer,
  productIds: string[]
): Promise<
  Map<
    string,
    {
      price: MeiliProductDocument["price"]
      default_variant_id: string | null
    }
  >
> {
  const result = new Map<
    string,
    {
      price: MeiliProductDocument["price"]
      default_variant_id: string | null
    }
  >()

  if (productIds.length === 0) {
    return result
  }

  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const currencyData = await Promise.all(
    CURRENCIES.map(async (currency) => {
      const { data } = await query.graph({
        entity: "product",
        fields: [
          "id",
          "variants.id",
          "variants.title",
          "variants.metadata",
          "variants.calculated_price.calculated_amount",
        ],
        filters: { id: productIds },
        context: {
          variants: {
            calculated_price: QueryContext({ currency_code: currency }),
          },
        },
      })
      return { currency, data: data as RawProductRow[] }
    })
  )

  const byProductCurrency = new Map<
    string,
    Partial<Record<(typeof CURRENCIES)[number], MeiliProductPriceCurrency>>
  >()
  const defaultVariantByProduct = new Map<string, string>()

  for (const { currency, data } of currencyData) {
    for (const product of data) {
      const variants = (product.variants ?? []).filter((v): v is RawVariant =>
        Boolean(v)
      )

      let bestVariant: RawVariant | undefined
      let minOneTime: number | null = null
      let minSub: number | null = null

      for (const variant of variants) {
        if (!defaultVariantByProduct.has(product.id)) {
          const servings = metaNumber(variant.metadata, "servings")
          if (servings === 30 || !variants[1]) {
            defaultVariantByProduct.set(product.id, variant.id)
          }
        }

        const calculated = variant.calculated_price?.calculated_amount
        const oneTimeMeta = (
          variant.metadata?.one_time_prices as
            | Record<string, number>
            | undefined
        )?.[currency]
        const oneTime =
          typeof calculated === "number"
            ? calculated
            : typeof oneTimeMeta === "number"
              ? oneTimeMeta
              : null

        if (oneTime !== null && (minOneTime === null || oneTime < minOneTime)) {
          minOneTime = oneTime
          bestVariant = variant
        }

        const subMeta = (
          variant.metadata?.subscription_prices as
            | Record<string, number>
            | undefined
        )?.[currency]
        const subAmount =
          typeof subMeta === "number"
            ? subMeta
            : oneTime !== null
              ? Math.round(oneTime * 0.85 * 100) / 100
              : null

        if (subAmount !== null && (minSub === null || subAmount < minSub)) {
          minSub = subAmount
        }
      }

      if (bestVariant && !defaultVariantByProduct.has(product.id)) {
        defaultVariantByProduct.set(product.id, bestVariant.id)
      }

      const entry = byProductCurrency.get(product.id) ?? {}
      entry[currency] = {
        currency_code: currency,
        one_time: minOneTime,
        subscription: minSub,
      }
      byProductCurrency.set(product.id, entry)
    }
  }

  for (const productId of productIds) {
    const mapEntry = byProductCurrency.get(productId) ?? {}
    result.set(productId, {
      price: {
        usd: mapEntry.usd ?? {
          currency_code: "usd",
          one_time: null,
          subscription: null,
        },
        gbp: mapEntry.gbp ?? {
          currency_code: "gbp",
          one_time: null,
          subscription: null,
        },
        inr: mapEntry.inr ?? {
          currency_code: "inr",
          one_time: null,
          subscription: null,
        },
      },
      default_variant_id: defaultVariantByProduct.get(productId) ?? null,
    })
  }

  return result
}

/**
 * Builds enriched Meilisearch product documents and collects unpublished IDs to delete.
 */
export async function buildProductDocuments(
  container: MedusaContainer,
  productIds?: string[]
): Promise<{
  toUpsert: MeiliProductDocument[]
  toDelete: string[]
}> {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const science = container.resolve<ScienceModuleService>(SCIENCE_MODULE)

  const { data: rawProducts } = await query.graph({
    entity: "product",
    fields: [
      "id",
      "title",
      "handle",
      "thumbnail",
      "description",
      "status",
      "metadata",
      "sales_channels.id",
      "goals.id",
      "goals.slug",
      "goals.name",
      "variants.id",
      "variants.inventory_items.inventory.location_levels.stocked_quantity",
      "variants.inventory_items.inventory.location_levels.reserved_quantity",
    ],
    ...(productIds && productIds.length > 0 ? { filters: { id: productIds } } : {}),
  })

  const rows = rawProducts as RawProductRow[]
  const publishedRows = rows.filter((p) => p.status === "published")
  const unpublishedIds = rows
    .filter((p) => p.status !== "published")
    .map((p) => p.id)

  if (publishedRows.length === 0) {
    return {
      toUpsert: [],
      toDelete: unpublishedIds,
    }
  }

  const publishedIds = publishedRows.map((p) => p.id)
  const [formulaLines, pricingMap] = await Promise.all([
    science.listFormulaLines(
      { product_id: publishedIds },
      { relations: ["ingredient"], order: { display_order: "ASC" }, take: 2000 }
    ) as unknown as Promise<RawFormulaLine[]>,
    loadMultiCurrencyProductPrices(container, publishedIds),
  ])

  const linesByProduct = new Map<string, RawFormulaLine[]>()
  for (const line of formulaLines) {
    const list = linesByProduct.get(line.product_id) ?? []
    list.push(line)
    linesByProduct.set(line.product_id, list)
  }

  const toUpsert: MeiliProductDocument[] = publishedRows.map((product) => {
    const lines = linesByProduct.get(product.id) ?? []
    const doses: MeiliProductDoseItem[] = lines.map((line) => {
      const comparison = computeDoseComparison(
        line.amount_per_serving,
        line.study_dose
      )
      return {
        ingredient_slug: line.ingredient?.slug ?? "",
        ingredient_name: line.ingredient?.name ?? "",
        amount_per_serving: line.amount_per_serving,
        unit: line.unit,
        form_used: line.form_used ?? null,
        study_dose: line.study_dose ?? null,
        study_dose_pct: comparison.study_dose_pct,
        is_under_dosed: comparison.is_under_dosed,
        is_lead: line.is_lead,
        label: formatDoseLabel(line.amount_per_serving, line.unit),
      }
    })

    const ingredientNames = Array.from(
      new Set(doses.map((d) => d.ingredient_name).filter(Boolean))
    )
    const ingredientSlugs = Array.from(
      new Set(doses.map((d) => d.ingredient_slug).filter(Boolean))
    )
    const dosesSummary = doses
      .filter((d) => d.ingredient_name)
      .map((d) => `${d.ingredient_name} ${d.label}`)
      .join(", ")

    const leadLine = doses.find((d) => d.is_lead) ?? doses[0]
    const leadDoseSummary = leadLine
      ? `${leadLine.ingredient_name} ${leadLine.label}`
      : null

    const goals = (product.goals ?? [])
      .filter((g): g is RawGoal => Boolean(g))
    const goalNames = goals.map((g) => g.name)
    const goalSlugs = goals.map((g) => g.slug)

    const safetyTags = toStringArray(product.metadata?.safety_tags)
    const allergenTags = lines.flatMap((line) =>
      toStringArray(line.ingredient?.allergens)
    )
    const dietTags = Array.from(
      new Set([
        ...safetyTags.filter((tag) => DIET_TAG_WHITELIST.has(tag)),
        ...allergenTags,
      ])
    )

    const pricingEntry = pricingMap.get(product.id) ?? {
      price: {
        usd: { currency_code: "usd", one_time: null, subscription: null },
        gbp: { currency_code: "gbp", one_time: null, subscription: null },
        inr: { currency_code: "inr", one_time: null, subscription: null },
      },
      default_variant_id: null,
    }

    const rawGrade = metaString(product.metadata, "lead_grade")
    const evidenceGrade =
      rawGrade === "A" ||
      rawGrade === "B" ||
      rawGrade === "C" ||
      rawGrade === "UNGRADED"
        ? rawGrade
        : null

    const hasAvailableInventory = (product.variants ?? []).some((variant) => {
      const items = variant?.inventory_items ?? []
      if (items.length === 0) {
        return true
      }
      return items.some((invItem) =>
        (invItem?.inventory?.location_levels ?? []).some((level) => {
          const stocked = level?.stocked_quantity ?? 0
          const reserved = level?.reserved_quantity ?? 0
          return stocked - reserved > 0
        })
      )
    })

    return {
      id: product.id,
      result_type: "product",
      name: product.title,
      title: product.title,
      handle: product.handle,
      sku: metaString(product.metadata, "sku"),
      thumbnail: product.thumbnail ?? null,
      description: product.description ?? null,
      status: product.status ?? "published",
      sales_channel_ids: (product.sales_channels ?? [])
        .map((sc) => sc?.id)
        .filter((id): id is string => Boolean(id)),
      ingredients: ingredientNames,
      ingredient_slugs: ingredientSlugs,
      doses,
      doses_summary: dosesSummary,
      lead_dose_summary: leadDoseSummary,
      has_under_dosed: doses.some((d) => d.is_under_dosed),
      goals: goalNames,
      goal_slugs: goalSlugs,
      evidence_grade: evidenceGrade,
      format: metaString(product.metadata, "format"),
      format_category: metaString(product.metadata, "format_category"),
      servings: metaNumber(product.metadata, "base_servings"),
      diet_tags: dietTags,
      safety_tags: safetyTags,
      price: pricingEntry.price,
      min_price_usd: pricingEntry.price.usd.one_time,
      subscription_price_usd: pricingEntry.price.usd.subscription,
      min_price_gbp: pricingEntry.price.gbp.one_time,
      subscription_price_gbp: pricingEntry.price.gbp.subscription,
      min_price_inr: pricingEntry.price.inr.one_time,
      subscription_price_inr: pricingEntry.price.inr.subscription,
      default_variant_id: pricingEntry.default_variant_id,
      benefit_claim: metaString(product.metadata, "benefit_claim"),
      in_stock: hasAvailableInventory,
    }
  })

  return {
    toUpsert,
    toDelete: unpublishedIds,
  }
}

/**
 * Builds Meilisearch ingredient documents with goal evidence grades, study counts, and product counts.
 */
export async function buildIngredientDocuments(
  container: MedusaContainer,
  ingredientIds?: string[]
): Promise<MeiliIngredientDocument[]> {
  const science = container.resolve<ScienceModuleService>(SCIENCE_MODULE)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)

  const rawIngredients = (await science.listIngredients(
    ingredientIds && ingredientIds.length > 0 ? { id: ingredientIds } : {},
    { order: { name: "ASC" }, take: 500 }
  )) as unknown as RawIngredient[]

  if (rawIngredients.length === 0) {
    return []
  }

  const ids = rawIngredients.map((i) => i.id)
  const [grades, studies, formulaLines, publishedProductsGraph] =
    await Promise.all([
      science.listEvidenceGrades(
        { ingredient_id: ids },
        { relations: ["goal"], take: 1000 }
      ) as unknown as Promise<RawEvidenceGrade[]>,
      science.listStudies(
        { ingredient_id: ids },
        { take: 1000 }
      ) as unknown as Promise<RawStudy[]>,
      science.listFormulaLines(
        { ingredient_id: ids },
        { take: 1000 }
      ) as unknown as Promise<RawFormulaLine[]>,
      query.graph({
        entity: "product",
        fields: ["id"],
        filters: { status: "published" },
      }),
    ])

  const publishedProductIds = new Set(
    (publishedProductsGraph.data as Array<{ id: string }>).map((p) => p.id)
  )

  const gradesByIng = new Map<string, RawEvidenceGrade[]>()
  for (const grade of grades) {
    if (!grade.ingredient_id) {
      continue
    }
    const list = gradesByIng.get(grade.ingredient_id) ?? []
    list.push(grade)
    gradesByIng.set(grade.ingredient_id, list)
  }

  const studyCountByIng = new Map<string, number>()
  for (const study of studies) {
    if (!study.ingredient_id) {
      continue
    }
    studyCountByIng.set(
      study.ingredient_id,
      (studyCountByIng.get(study.ingredient_id) ?? 0) + 1
    )
  }

  const productSetByIng = new Map<string, Set<string>>()
  for (const line of formulaLines) {
    if (!line.ingredient_id || !publishedProductIds.has(line.product_id)) {
      continue
    }
    const set = productSetByIng.get(line.ingredient_id) ?? new Set<string>()
    set.add(line.product_id)
    productSetByIng.set(line.ingredient_id, set)
  }

  return rawIngredients.map((ing) => {
    const ingGrades = [...(gradesByIng.get(ing.id) ?? [])].sort(
      (a, b) => (GRADE_RANK[a.grade] ?? 99) - (GRADE_RANK[b.grade] ?? 99)
    )
    const mappedGrades = ingGrades
      .filter((g) => Boolean(g.goal))
      .map((g) => ({
        goal_slug: g.goal!.slug,
        goal_name: g.goal!.name,
        grade: g.grade,
      }))

    return {
      id: ing.id,
      result_type: "ingredient",
      slug: ing.slug,
      name: ing.name,
      form: ing.form,
      source: ing.source,
      description: ing.description ?? null,
      upper_limit: ing.upper_limit ?? null,
      allergens: toStringArray(ing.allergens),
      goals: mappedGrades.map((g) => g.goal_name),
      goal_slugs: mappedGrades.map((g) => g.goal_slug),
      evidence_grades: mappedGrades,
      best_grade: ingGrades[0]?.grade ?? "UNGRADED",
      study_count: studyCountByIng.get(ing.id) ?? 0,
      product_count: productSetByIng.get(ing.id)?.size ?? 0,
    }
  })
}

/**
 * Builds Meilisearch goal documents with top graded ingredients and published product counts.
 */
export async function buildGoalDocuments(
  container: MedusaContainer,
  goalIds?: string[]
): Promise<MeiliGoalDocument[]> {
  const science = container.resolve<ScienceModuleService>(SCIENCE_MODULE)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)

  const rawGoals = (await science.listGoals(
    goalIds && goalIds.length > 0 ? { id: goalIds } : {},
    { order: { name: "ASC" }, take: 200 }
  )) as unknown as RawGoal[]

  if (rawGoals.length === 0) {
    return []
  }

  const ids = rawGoals.map((g) => g.id)
  const [grades, productsGraph] = await Promise.all([
    science.listEvidenceGrades(
      { goal_id: ids },
      { relations: ["ingredient"], take: 1000 }
    ) as unknown as Promise<RawEvidenceGrade[]>,
    query.graph({
      entity: "product",
      fields: ["id", "goals.id"],
      filters: { status: "published" },
    }),
  ])

  const productCountByGoal = new Map<string, number>()
  for (const prod of productsGraph.data as RawProductRow[]) {
    for (const linkedGoal of prod.goals ?? []) {
      if (linkedGoal?.id) {
        productCountByGoal.set(
          linkedGoal.id,
          (productCountByGoal.get(linkedGoal.id) ?? 0) + 1
        )
      }
    }
  }

  const ingredientNamesByGoal = new Map<string, string[]>()
  for (const grade of [...grades].sort(
    (a, b) => (GRADE_RANK[a.grade] ?? 99) - (GRADE_RANK[b.grade] ?? 99)
  )) {
    if (!grade.goal_id || !grade.ingredient?.name) {
      continue
    }
    const list = ingredientNamesByGoal.get(grade.goal_id) ?? []
    if (!list.includes(grade.ingredient.name)) {
      list.push(grade.ingredient.name)
    }
    ingredientNamesByGoal.set(grade.goal_id, list)
  }

  return rawGoals.map((goal) => ({
    id: goal.id,
    result_type: "goal",
    slug: goal.slug,
    name: goal.name,
    tagline: goal.tagline ?? null,
    explainer: goal.explainer ?? "",
    lifestyle_tips: toStringArray(goal.lifestyle_tips),
    ingredient_names: ingredientNamesByGoal.get(goal.id) ?? [],
    product_count: productCountByGoal.get(goal.id) ?? 0,
  }))
}

/**
 * Rebuilds and syncs all products, ingredients, and goals into Meilisearch.
 */
export async function syncAllMeilisearchIndexes(
  container: MedusaContainer,
  options: SyncOptions = {}
): Promise<{
  products: number
  ingredients: number
  goals: number
} | null> {
  const target = resolveTarget(options.target)
  if (!target) {
    return null
  }

  const wait = options.waitForCompletion ?? false
  await ensureMeilisearchIndexes(target)

  const [productSync, ingredientDocs, goalDocs] = await Promise.all([
    buildProductDocuments(container),
    buildIngredientDocuments(container),
    buildGoalDocuments(container),
  ])

  await Promise.all([
    target.client.upsertDocuments(
      target.indexNames.products,
      productSync.toUpsert,
      wait
    ),
    target.client.deleteDocuments(
      target.indexNames.products,
      productSync.toDelete,
      wait
    ),
    target.client.upsertDocuments(
      target.indexNames.ingredients,
      ingredientDocs,
      wait
    ),
    target.client.upsertDocuments(target.indexNames.goals, goalDocs, wait),
  ])

  return {
    products: productSync.toUpsert.length,
    ingredients: ingredientDocs.length,
    goals: goalDocs.length,
  }
}

/**
 * Incrementally syncs specific products into Meilisearch (upserting published, removing drafts).
 */
export async function syncProductsInMeilisearch(
  container: MedusaContainer,
  productIds: string[],
  options: SyncOptions = {}
): Promise<void> {
  const target = resolveTarget(options.target)
  if (!target || productIds.length === 0) {
    return
  }

  const wait = options.waitForCompletion ?? false
  const uniqueIds = Array.from(new Set(productIds))
  const { toUpsert, toDelete } = await buildProductDocuments(
    container,
    uniqueIds
  )

  const foundIds = new Set([
    ...toUpsert.map((doc) => doc.id),
    ...toDelete,
  ])
  const missingIds = uniqueIds.filter((id) => !foundIds.has(id))
  const deleteIds = [...toDelete, ...missingIds]

  await Promise.all([
    target.client.upsertDocuments(target.indexNames.products, toUpsert, wait),
    target.client.deleteDocuments(target.indexNames.products, deleteIds, wait),
  ])
}

/**
 * Deletes removed product IDs from the Meilisearch products index.
 */
export async function deleteProductsFromMeilisearch(
  productIds: string[],
  options: SyncOptions = {}
): Promise<void> {
  const target = resolveTarget(options.target)
  if (!target || productIds.length === 0) {
    return
  }

  await target.client.deleteDocuments(
    target.indexNames.products,
    Array.from(new Set(productIds)),
    options.waitForCompletion ?? false
  )
}

/**
 * Incrementally updates Meilisearch indexes when a Science entity or link changes.
 */
export async function syncScienceChangeInMeilisearch(
  container: MedusaContainer,
  payload: ScienceChangedEventPayload,
  options: SyncOptions = {}
): Promise<void> {
  const target = resolveTarget(options.target)
  if (!target) {
    return
  }

  const wait = options.waitForCompletion ?? false
  const science = container.resolve<ScienceModuleService>(SCIENCE_MODULE)

  switch (payload.entity) {
    case "ingredient": {
      if (payload.action === "deleted" && payload.id) {
        await target.client.deleteDocuments(
          target.indexNames.ingredients,
          [payload.id],
          wait
        )
        const lines = await science.listFormulaLines(
          { ingredient_id: payload.id },
          { take: 500 }
        )
        await syncProductsInMeilisearch(
          container,
          lines.map((l) => l.product_id),
          options
        )
        return
      }
      if (payload.id) {
        const docs = await buildIngredientDocuments(container, [payload.id])
        const lines = await science.listFormulaLines(
          { ingredient_id: payload.id },
          { take: 500 }
        )
        await Promise.all([
          target.client.upsertDocuments(
            target.indexNames.ingredients,
            docs,
            wait
          ),
          syncProductsInMeilisearch(
            container,
            lines.map((l) => l.product_id),
            options
          ),
        ])
      }
      return
    }
    case "goal": {
      if (payload.action === "deleted" && payload.id) {
        await target.client.deleteDocuments(
          target.indexNames.goals,
          [payload.id],
          wait
        )
        const allProducts = await buildProductDocuments(container)
        await target.client.upsertDocuments(
          target.indexNames.products,
          allProducts.toUpsert,
          wait
        )
        return
      }
      if (payload.id) {
        const docs = await buildGoalDocuments(container, [payload.id])
        await target.client.upsertDocuments(target.indexNames.goals, docs, wait)
      }
      return
    }
    case "formula_line": {
      if (payload.product_id) {
        await syncProductsInMeilisearch(container, [payload.product_id], options)
      }
      if (payload.ingredient_id) {
        const docs = await buildIngredientDocuments(container, [
          payload.ingredient_id,
        ])
        await target.client.upsertDocuments(
          target.indexNames.ingredients,
          docs,
          wait
        )
      }
      return
    }
    case "evidence_grade":
    case "study": {
      const tasks: Promise<unknown>[] = []
      if (payload.ingredient_id) {
        tasks.push(
          buildIngredientDocuments(container, [payload.ingredient_id]).then(
            (docs) =>
              target.client.upsertDocuments(
                target.indexNames.ingredients,
                docs,
                wait
              )
          )
        )
      }
      if (payload.goal_id) {
        tasks.push(
          buildGoalDocuments(container, [payload.goal_id]).then((docs) =>
            target.client.upsertDocuments(target.indexNames.goals, docs, wait)
          )
        )
      }
      await Promise.all(tasks)
      return
    }
    case "product_goals": {
      if (payload.product_id) {
        await syncProductsInMeilisearch(container, [payload.product_id], options)
      }
      const goalDocs = await buildGoalDocuments(container)
      await target.client.upsertDocuments(target.indexNames.goals, goalDocs, wait)
      return
    }
    default:
      return
  }
}

/**
 * Runs a typo-tolerant Meilisearch federated search across products, ingredients, and goals.
 */
export async function searchCatalogInMeilisearch(
  input: CatalogSearchInput,
  explicitTarget?: MeilisearchTarget
): Promise<MeiliGroupedSearchResponse> {
  const target = resolveTarget(explicitTarget)
  if (!target) {
    throw new MedusaError(
      MedusaError.Types.UNEXPECTED_STATE,
      "Meilisearch is not configured (missing MEILISEARCH_HOST)."
    )
  }

  const limit = Math.min(Math.max(input.limit ?? 10, 1), 50)
  const types = new Set(
    input.result_types && input.result_types.length > 0
      ? input.result_types
      : (["product", "ingredient", "goal"] as const)
  )

  const productFilters: string[] = []
  if (input.goal) {
    productFilters.push(`goal_slugs = ${quoteFilterValue(input.goal)}`)
  }
  if (input.grade) {
    productFilters.push(`evidence_grade = ${quoteFilterValue(input.grade)}`)
  }
  if (input.format) {
    productFilters.push(`format_category = ${quoteFilterValue(input.format)}`)
  }
  if (input.diet_tag) {
    productFilters.push(`diet_tags = ${quoteFilterValue(input.diet_tag)}`)
  }
  if (typeof input.max_price === "number" && Number.isFinite(input.max_price)) {
    const currencyField = `min_price_${input.currency ?? "usd"}`
    productFilters.push(`${currencyField} <= ${input.max_price}`)
  }

  const ingredientFilters: string[] = []
  if (input.goal) {
    ingredientFilters.push(`goal_slugs = ${quoteFilterValue(input.goal)}`)
  }
  if (input.grade) {
    ingredientFilters.push(`best_grade = ${quoteFilterValue(input.grade)}`)
  }

  const queries: MeilisearchMultiSearchQuery[] = []
  if (types.has("product")) {
    queries.push({
      indexUid: target.indexNames.products,
      q: input.q,
      limit,
      ...(productFilters.length > 0 ? { filter: productFilters } : {}),
    })
  }
  if (types.has("ingredient")) {
    queries.push({
      indexUid: target.indexNames.ingredients,
      q: input.q,
      limit: Math.min(limit, 8),
      ...(ingredientFilters.length > 0 ? { filter: ingredientFilters } : {}),
    })
  }
  if (types.has("goal")) {
    queries.push({
      indexUid: target.indexNames.goals,
      q: input.q,
      limit: Math.min(limit, 6),
    })
  }

  const startedAt = Date.now()
  const multiResult = await target.client.multiSearch(queries)
  const wallMs = Date.now() - startedAt

  const byIndex = new Map(
    multiResult.results.map((res) => [res.indexUid, res])
  )

  const productsRes = byIndex.get(target.indexNames.products)
  const ingredientsRes = byIndex.get(target.indexNames.ingredients)
  const goalsRes = byIndex.get(target.indexNames.goals)

  const engineMs = Math.max(
    productsRes?.processingTimeMs ?? 0,
    ingredientsRes?.processingTimeMs ?? 0,
    goalsRes?.processingTimeMs ?? 0,
    wallMs
  )

  return {
    query: input.q,
    processing_time_ms: engineMs,
    products: {
      hits: (productsRes?.hits ?? []) as unknown as MeiliProductDocument[],
      estimated_total_hits: productsRes?.estimatedTotalHits ?? 0,
      processing_time_ms: productsRes?.processingTimeMs ?? 0,
    },
    ingredients: {
      hits: (ingredientsRes?.hits ?? []) as unknown as MeiliIngredientDocument[],
      estimated_total_hits: ingredientsRes?.estimatedTotalHits ?? 0,
      processing_time_ms: ingredientsRes?.processingTimeMs ?? 0,
    },
    goals: {
      hits: (goalsRes?.hits ?? []) as unknown as MeiliGoalDocument[],
      estimated_total_hits: goalsRes?.estimatedTotalHits ?? 0,
      processing_time_ms: goalsRes?.processingTimeMs ?? 0,
    },
  }
}
