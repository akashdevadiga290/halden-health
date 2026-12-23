import type {
  MedusaContainer,
  RemoteQueryFunction,
} from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { PRODUCTS_DATA, type ProductFixture } from "../../scripts/seed-data/products"
import {
  RECOMMENDATION_RULES_DATA,
  type RecommendationRuleFixture,
} from "../../scripts/seed-data/recommendation-rules"
import { INTERACTION_RULES_DATA } from "../../scripts/seed-data/interaction-rules"
import { SAFETY_MODULE } from "../safety"
import {
  evaluateSafetyCheck,
  type InteractionRuleRecord,
  type SafetyCheckFlag,
  type SafetyCheckResult,
} from "../safety/engine"
import { runSafetyCheck, type SafetyCheckProductRef } from "../safety/evaluator"
import type { QuizAnswersMap } from "./encryption"
import type { QuizBranchingRule } from "./seed"

export type HydratedQuestionRecord = {
  id: string
  key: string
  step_number: number
  step_key: string
  step_label: string
  prompt: string
  help_text?: string | null
  question_type: string
  display_order: number
  is_required: boolean
  branching_rule?: QuizBranchingRule | Record<string, unknown> | null
  options?: Array<{
    id: string
    value: string
    label: string
    description?: string | null
    display_order: number
    branching_tag?: string | null
  }>
}

export type DailyTimingSlot = "morning" | "afternoon" | "with-meals" | "evening"

export type RegimenScheduleEntry = {
  sku: string
  product_id: string
  title: string
  format: string
  quantity: number
  reasons: string[]
}

export type RegimenDailySchedule = {
  morning: RegimenScheduleEntry[]
  afternoon: RegimenScheduleEntry[]
  with_meals: RegimenScheduleEntry[]
  evening: RegimenScheduleEntry[]
}

export type RegimenItemOutput = {
  product_id: string
  variant_id?: string | null
  sku: string
  handle: string
  title: string
  goal_slug: string
  format: string
  format_category: string
  pack_size?: "base" | "90"
  quantity?: number
  daily_timing: string
  lead_grade: string
  usd_one_time: number
  usd_subscribe: number
  score: number
  matched_rules: string[]
  reasons: string[]
  safety_cautions: SafetyCheckFlag[]
}

export type RemovedForSafetyOutput = {
  product_id: string
  sku: string
  handle: string
  title: string
  reasons: string[]
}

export type BuildQuizRegimenResult = {
  under_18_blocked: boolean
  stopped_reason: string | null
  headline_summary: string
  items: RegimenItemOutput[]
  daily_schedule: RegimenDailySchedule
  removed_for_safety: RemovedForSafetyOutput[]
  safety_notices: string[]
  excluded_by_diet_count: number
}

/**
 * Groups regimen items into structured daily schedule buckets (morning, afternoon, with_meals, evening).
 */
export function groupRegimenItemsByDailyTiming(
  items: RegimenItemOutput[]
): RegimenDailySchedule {
  const schedule: RegimenDailySchedule = {
    morning: [],
    afternoon: [],
    with_meals: [],
    evening: [],
  }

  for (const item of items) {
    const entry: RegimenScheduleEntry = {
      sku: item.sku,
      product_id: item.product_id,
      title: item.title,
      format: item.format,
      quantity: Math.max(1, Number(item.quantity) || 1),
      reasons: item.reasons ?? [],
    }
    const timing = String(item.daily_timing ?? "morning")
      .trim()
      .toLowerCase()
    if (timing === "evening") {
      schedule.evening.push(entry)
    } else if (timing === "afternoon") {
      schedule.afternoon.push(entry)
    } else if (timing === "with-meals" || timing === "with_meals") {
      schedule.with_meals.push(entry)
    } else {
      schedule.morning.push(entry)
    }
  }

  return schedule
}

const REPRODUCTIVE_AGE_RANGES = new Set(["18_29", "30_44", "45_59"])

/**
 * Normalizes multi-value or comma-separated quiz answer entries into a clean string array.
 */
export function normalizeAnswerList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .map((item) => String(item ?? "").trim())
      .filter((item) => item.length > 0 && item !== "none")
  }
  if (typeof value === "string") {
    return value
      .split(",")
      .map((item) => item.trim())
      .filter((item) => item.length > 0 && item !== "none")
  }
  return []
}

/**
 * Checks whether the respondent indicated they are under 18 years old.
 */
export function isUnder18Answer(answers: QuizAnswersMap): boolean {
  if (answers.under_18 === true) {
    return true
  }
  if (String(answers.age_range ?? "").trim() === "under_18") {
    return true
  }
  if (typeof answers.age === "number" && answers.age < 18) {
    return true
  }
  const conditions = normalizeAnswerList(answers.conditions)
  return conditions.includes("under_18")
}

/**
 * Checks whether the respondent selected a vegan or vegetarian dietary pattern
 * where fish-oil and animal-gelatin formulas should be excluded.
 */
export function isPlantBasedDiet(answers: QuizAnswersMap): boolean {
  const diet = String(answers.diet ?? "").trim().toLowerCase()
  return diet === "vegan" || diet === "vegetarian"
}

/**
 * Filters a sorted list of quiz questions dynamically according to current answers:
 * deep-dive questions show only for chosen goals, pregnancy shows only when relevant,
 * and an under-18 selection halts all remaining steps.
 */
export function filterVisibleQuizQuestions(
  questions: HydratedQuestionRecord[],
  partialAnswers: QuizAnswersMap = {}
): HydratedQuestionRecord[] {
  const sorted = [...questions].sort(
    (a, b) => a.step_number - b.step_number || a.display_order - b.display_order
  )

  if (isUnder18Answer(partialAnswers)) {
    return sorted.filter((q) => q.key === "age_range")
  }

  const selectedGoals = new Set(normalizeAnswerList(partialAnswers.ranked_goals))
  const sex = String(partialAnswers.sex ?? "").trim().toLowerCase()
  const ageRange = String(partialAnswers.age_range ?? "").trim()
  const hasReproductiveAge = REPRODUCTIVE_AGE_RANGES.has(ageRange)
  const vegan = String(partialAnswers.diet ?? "").trim().toLowerCase() === "vegan"

  return sorted
    .filter((question) => {
      const rule = (question.branching_rule ?? null) as QuizBranchingRule | null
      if (!rule) {
        return true
      }

      if (
        rule.requires_goal_selected &&
        !selectedGoals.has(rule.requires_goal_selected)
      ) {
        return false
      }

      if (rule.requires_not_male && sex === "male") {
        return false
      }

      if (
        rule.requires_reproductive_age &&
        ageRange.length > 0 &&
        !hasReproductiveAge
      ) {
        return false
      }

      return true
    })
    .map((question) => {
      const options = [...(question.options ?? [])].sort(
        (a, b) => a.display_order - b.display_order
      )
      if (!vegan) {
        return { ...question, options }
      }
      return {
        ...question,
        options: options.filter(
          (opt) => opt.branching_tag !== "non_vegan_only"
        ),
      }
    })
}

/**
 * Maps quiz answers into structured clinical Safety module triggers so Safety runs
 * identically for the quiz, cart, and standalone checker.
 */
export function extractSafetyContextFromAnswers(answers: QuizAnswersMap): {
  medications: string[]
  conditions: string[]
  allergies: string[]
  diet: string | null
  pregnant_or_breastfeeding: boolean
  under_18: boolean
  age: number | null
} {
  const medications = normalizeAnswerList(answers.medications)
  const conditions = normalizeAnswerList(answers.conditions)
  const allergies = normalizeAnswerList(answers.allergies)
  const diet =
    typeof answers.diet === "string" && answers.diet.trim()
      ? answers.diet.trim()
      : null

  const caffeineTolerance = String(answers.caffeine_tolerance ?? "")
    .trim()
    .toLowerCase()
  if (
    caffeineTolerance === "none" &&
    !conditions.includes("caffeine_sensitive")
  ) {
    conditions.push("caffeine_sensitive")
  }

  const rawPregnant = answers.pregnant_or_breastfeeding
  const pregnantOrBreastfeeding =
    rawPregnant === true || String(rawPregnant).toLowerCase() === "true"

  const under18 = isUnder18Answer(answers)
  const age = typeof answers.age === "number" ? answers.age : null

  return {
    medications,
    conditions,
    allergies,
    diet,
    pregnant_or_breastfeeding: pregnantOrBreastfeeding,
    under_18: under18,
    age,
  }
}

/**
 * Resolves live Medusa product IDs by handle when a DB query service is available,
 * gracefully falling back to SKU IDs during unit tests.
 */
async function resolveLiveProductIdsByHandle(
  container: MedusaContainer,
  handles: string[]
): Promise<Map<string, string>> {
  const map = new Map<string, string>()
  try {
    const query = container.resolve<RemoteQueryFunction>(
      ContainerRegistrationKeys.QUERY,
      { allowUnregistered: true }
    )
    if (!query?.graph || handles.length === 0) {
      return map
    }
    const { data } = await query.graph({
      entity: "product",
      fields: ["id", "handle"],
      filters: { handle: handles },
    })
    for (const row of data as Array<{ id: string; handle?: string | null }>) {
      if (row.handle) {
        map.set(row.handle, row.id)
      }
    }
  } catch {
    // Unit-test or no-product-DB fallback uses fixture SKUs cleanly
  }
  return map
}

/**
 * Checks whether a single RecommendationRule condition matches the respondent's answers.
 */
function matchesRecommendationRule(
  rule: RecommendationRuleFixture,
  answers: QuizAnswersMap,
  rankedGoals: string[]
): { matched: boolean; weightMultiplier: number } {
  switch (rule.condition_type as string) {
    case "goal_selected": {
      const idx = rankedGoals.indexOf(rule.condition_value)
      if (idx === -1) {
        return { matched: false, weightMultiplier: 0 }
      }
      // First goal gets full weight, second 0.85, third 0.7
      const multiplier = idx === 0 ? 1 : idx === 1 ? 0.85 : 0.7
      return { matched: true, weightMultiplier: multiplier }
    }

    case "goal_deep_dive":
    case "format_preference":
    case "budget_tier":
    case "lifestyle": {
      const answerValue = answers[rule.condition_key]
      if (Array.isArray(answerValue)) {
        const hit = answerValue.map(String).includes(rule.condition_value)
        return { matched: hit, weightMultiplier: hit ? 1 : 0 }
      }
      const hit = String(answerValue ?? "").trim() === rule.condition_value
      return { matched: hit, weightMultiplier: hit ? 1 : 0 }
    }

    case "diet_preference": {
      if (rule.condition_key === "vegan" && rule.condition_value === "true") {
        const hit = String(answers.diet ?? "").trim().toLowerCase() === "vegan"
        return { matched: hit, weightMultiplier: hit ? 1 : 0 }
      }
      const hit =
        String(answers[rule.condition_key] ?? "").trim() === rule.condition_value
      return { matched: hit, weightMultiplier: hit ? 1 : 0 }
    }

    default:
      return { matched: false, weightMultiplier: 0 }
  }
}

/**
 * Executes Safety rules FIRST (halting immediately on under-18 and filtering exclusions),
 * then evaluates weighted RecommendationRules to build a balanced 2-4 product regimen.
 */
export async function buildQuizRegimen(
  container: MedusaContainer,
  params: {
    answers: QuizAnswersMap
    rules?: RecommendationRuleFixture[]
    catalog?: ProductFixture[]
  }
): Promise<BuildQuizRegimenResult> {
  const answers = params.answers ?? {}
  const safetyContext = extractSafetyContextFromAnswers(answers)
  const catalog = params.catalog ?? PRODUCTS_DATA
  const rules =
    params.rules && params.rules.length > 0
      ? params.rules
      : RECOMMENDATION_RULES_DATA

  const liveIdByHandle = await resolveLiveProductIdsByHandle(
    container,
    catalog.map((p) => p.handle)
  )

  const resolveProductId = (p: ProductFixture): string =>
    liveIdByHandle.get(p.handle) ?? p.sku

  const productById = new Map<string, ProductFixture>()
  const safetyProductRefs: SafetyCheckProductRef[] = catalog.map((p) => {
    const id = resolveProductId(p)
    productById.set(id, p)
    return {
      product_id: id,
      handle: p.handle,
      title: p.title,
      ingredient_slugs: p.formula.map((f) => f.ingredient_slug),
      safety_tags: p.safety_tags,
    }
  })

  // Step 1: ALWAYS run the shared Safety rules engine before scoring recommendations
  let safetyResult: SafetyCheckResult
  const hasSafetyService = container.hasRegistration?.(SAFETY_MODULE)
  if (hasSafetyService) {
    safetyResult = await runSafetyCheck(container, {
      products: safetyProductRefs,
      ...safetyContext,
    })
  } else {
    safetyResult = evaluateSafetyCheck(
      {
        products: safetyProductRefs.map((ref, idx) => ({
          product_id: catalog[idx].sku,
          product_handle: catalog[idx].handle,
          product_title: catalog[idx].title,
          ingredient_slugs: catalog[idx].formula.map((f) => f.ingredient_slug),
          safety_tags: catalog[idx].safety_tags,
        })),
        ...safetyContext,
      },
      INTERACTION_RULES_DATA as InteractionRuleRecord[]
    )
  }

  if (safetyResult.blocked_under_18) {
    return {
      under_18_blocked: true,
      stopped_reason:
        safetyResult.blocked_reason ??
        "Halden Health supplements are formulated for adults aged 18 and older.",
      headline_summary:
        "Assessment stopped: supplements are formulated for adults 18 and over.",
      items: [],
      daily_schedule: groupRegimenItemsByDailyTiming([]),
      removed_for_safety: [],
      safety_notices: safetyResult.blocked_reason
        ? [safetyResult.blocked_reason]
        : [],
      excluded_by_diet_count: 0,
    }
  }

  const excludedIds = new Set(safetyResult.excluded_product_ids)
  const flagsByProductId = new Map<string, SafetyCheckFlag[]>()
  for (const flag of safetyResult.flags) {
    const list = flagsByProductId.get(flag.product_id) ?? []
    list.push(flag)
    flagsByProductId.set(flag.product_id, list)
  }

  // Track diet exclusions explicitly (vegan/vegetarian hides fish-oil and gelatin)
  const plantBased = isPlantBasedDiet(answers)
  let excludedByDietCount = 0

  const removedForSafety: RemovedForSafetyOutput[] = []
  const eligibleProducts: ProductFixture[] = []

  for (const product of catalog) {
    const productId = resolveProductId(product)
    const isDietRestricted =
      plantBased && product.safety_tags.includes("fish-or-gelatin")

    if (isDietRestricted) {
      excludedByDietCount += 1
    }

    if (excludedIds.has(productId)) {
      const excludeReasons = (flagsByProductId.get(productId) ?? [])
        .filter((f) => f.severity === "exclude")
        .map((f) => `${f.headline}: ${f.reason}`)
      removedForSafety.push({
        product_id: productId,
        sku: product.sku,
        handle: product.handle,
        title: product.title,
        reasons:
          excludeReasons.length > 0
            ? excludeReasons
            : ["Excluded by safety screening rules."],
      })
      continue
    }

    if (isDietRestricted) {
      removedForSafety.push({
        product_id: productId,
        sku: product.sku,
        handle: product.handle,
        title: product.title,
        reasons: [
          "Hidden because your diet excludes fish-derived oils or bovine gelatin.",
        ],
      })
      continue
    }

    eligibleProducts.push(product)
  }

  // Step 2: Score safe, diet-eligible products using RecommendationRules
  const rankedGoals = normalizeAnswerList(answers.ranked_goals)
  const scoreMap = new Map<
    string,
    {
      product: ProductFixture
      score: number
      matched_rules: string[]
      reasons: string[]
    }
  >()

  for (const product of eligibleProducts) {
    scoreMap.set(product.sku, {
      product,
      score: 0,
      matched_rules: [],
      reasons: [],
    })
  }

  for (const rule of rules) {
    const entry = scoreMap.get(rule.product_sku)
    if (!entry) {
      continue
    }
    const { matched, weightMultiplier } = matchesRecommendationRule(
      rule,
      answers,
      rankedGoals
    )
    if (!matched) {
      continue
    }

    entry.score += rule.weight * weightMultiplier
    entry.matched_rules.push(rule.code)
    if (!entry.reasons.includes(rule.plain_reason_template)) {
      entry.reasons.push(rule.plain_reason_template)
    }
  }

  // If caffeine tolerance is "none", further avoid/penalize caffeinated products
  if (safetyContext.conditions.includes("caffeine_sensitive")) {
    for (const entry of scoreMap.values()) {
      if (entry.product.safety_tags.includes("caffeine")) {
        entry.score -= 10
      }
    }
  }

  // Sort candidates by score desc, then evidence grade ("A" > "B" > "C"), then price asc
  const gradeRank: Record<string, number> = { A: 3, B: 2, C: 1 }
  const rankedCandidates = Array.from(scoreMap.values())
    .filter((entry) => entry.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) {
        return b.score - a.score
      }
      const gradeDiff =
        (gradeRank[b.product.lead_grade] ?? 0) -
        (gradeRank[a.product.lead_grade] ?? 0)
      if (gradeDiff !== 0) {
        return gradeDiff
      }
      return a.product.usd_subscribe - b.product.usd_subscribe
    })

  // Step 3: Select 2-4 products balanced across chosen goals when possible
  const monthlyBudget = String(answers.monthly_budget ?? "").trim()
  const targetCount =
    monthlyBudget === "essential_under_30"
      ? 2
      : monthlyBudget === "balanced_40_80"
      ? 3
      : 4

  const chosen: typeof rankedCandidates = []
  const usedSkus = new Set<string>()
  const goalCounts = new Map<string, number>()

  // First pass: pick top match per distinct selected goal to cover customer's priorities
  for (const goalSlug of rankedGoals) {
    if (chosen.length >= targetCount) {
      break
    }
    const bestForGoal = rankedCandidates.find(
      (c) =>
        !usedSkus.has(c.product.sku) &&
        (c.product.goal_slug === goalSlug ||
          c.product.secondary_goal_slugs?.includes(goalSlug))
    )
    if (bestForGoal) {
      chosen.push(bestForGoal)
      usedSkus.add(bestForGoal.product.sku)
      goalCounts.set(
        bestForGoal.product.goal_slug,
        (goalCounts.get(bestForGoal.product.goal_slug) ?? 0) + 1
      )
    }
  }

  // Second pass: fill remaining slots up to targetCount (enforcing min 2 when eligible candidates exist)
  for (const candidate of rankedCandidates) {
    if (chosen.length >= targetCount) {
      break
    }
    if (usedSkus.has(candidate.product.sku)) {
      continue
    }
    chosen.push(candidate)
    usedSkus.add(candidate.product.sku)
  }

  // Fallback safeguard: ensure at least 2 products when safe catalog permits
  if (chosen.length < 2) {
    const safeFallbacks = eligibleProducts
      .filter((p) => !usedSkus.has(p.sku) && !p.safety_tags.includes("under-dosed-demo"))
      .sort((a, b) => (gradeRank[b.lead_grade] ?? 0) - (gradeRank[a.lead_grade] ?? 0))
    for (const p of safeFallbacks) {
      if (chosen.length >= 2) {
        break
      }
      chosen.push({
        product: p,
        score: 0.5,
        matched_rules: [],
        reasons: [
          `Foundational ${p.goal_slug.replace(/-/g, " ")} support that fits your safety profile.`,
        ],
      })
      usedSkus.add(p.sku)
    }
  }

  const items: RegimenItemOutput[] = chosen.slice(0, 4).map((entry) => {
    const productId = resolveProductId(entry.product)
    const cautions = (flagsByProductId.get(productId) ?? []).filter(
      (f) => f.severity !== "exclude"
    )
    return {
      product_id: productId,
      sku: entry.product.sku,
      handle: entry.product.handle,
      title: entry.product.title,
      goal_slug: entry.product.goal_slug,
      format: entry.product.format,
      format_category: entry.product.format_category,
      pack_size: "base",
      quantity: 1,
      daily_timing: entry.product.daily_timing,
      lead_grade: entry.product.lead_grade,
      usd_one_time: entry.product.usd_one_time,
      usd_subscribe: entry.product.usd_subscribe,
      score: Math.round(entry.score * 100) / 100,
      matched_rules: entry.matched_rules,
      reasons: entry.reasons,
      safety_cautions: cautions,
    }
  })

  const dailySchedule = groupRegimenItemsByDailyTiming(items)

  const safetyNotices: string[] = []
  if (safetyResult.pregnancy_notice) {
    safetyNotices.push(safetyResult.pregnancy_notice)
  }
  if (excludedByDietCount > 0) {
    safetyNotices.push(
      `Excluded ${excludedByDietCount} fish-oil or gelatin formula(s) to match your dietary preferences.`
    )
  }
  if (removedForSafety.length > 0 && excludedByDietCount < removedForSafety.length) {
    safetyNotices.push(
      `Filtered ${removedForSafety.length - excludedByDietCount} formula(s) based on your medication or health safety answers.`
    )
  }

  const goalSummary =
    rankedGoals.length > 0
      ? rankedGoals.slice(0, 3).join(", ").replace(/-/g, " ")
      : "everyday wellbeing"

  return {
    under_18_blocked: false,
    stopped_reason: null,
    headline_summary: `Your ${items.length}-product plan for ${goalSummary}.`,
    items,
    daily_schedule: dailySchedule,
    removed_for_safety: removedForSafety,
    safety_notices: safetyNotices,
    excluded_by_diet_count: excludedByDietCount,
  }
}

export type RegimenEditItemPatch = {
  sku?: string
  product_id?: string
  variant_id?: string | null
  pack_size?: "base" | "90"
  quantity?: number
  daily_timing?: DailyTimingSlot
}

export type ApplyCustomerRegimenEditsInput = {
  existing_items: RegimenItemOutput[]
  existing_removed: RemovedForSafetyOutput[]
  answers: QuizAnswersMap
  remove_skus?: string[]
  remove_product_ids?: string[]
  add_skus?: string[]
  add_product_ids?: string[]
  item_updates?: RegimenEditItemPatch[]
  catalog?: ProductFixture[]
}

/**
 * Applies customer regimen edits (removing, adding, resizing packs, or adjusting daily timing),
 * re-evaluates Safety exclusions on every resulting SKU using the customer's quiz safety profile,
 * and rebuilds the daily_schedule and removed_for_safety lists.
 */
export async function applyCustomerEditsToRegimen(
  container: MedusaContainer,
  input: ApplyCustomerRegimenEditsInput
): Promise<{
  items: RegimenItemOutput[]
  daily_schedule: RegimenDailySchedule
  removed_for_safety: RemovedForSafetyOutput[]
  safety_notices: string[]
}> {
  const catalog = input.catalog ?? PRODUCTS_DATA
  const liveIdByHandle = await resolveLiveProductIdsByHandle(
    container,
    catalog.map((p) => p.handle)
  )

  const resolveProductId = (p: ProductFixture): string =>
    liveIdByHandle.get(p.handle) ?? p.sku

  const fixtureBySku = new Map(catalog.map((p) => [p.sku.toUpperCase(), p]))
  const fixtureByProductId = new Map<string, ProductFixture>()
  for (const p of catalog) {
    fixtureByProductId.set(resolveProductId(p), p)
    fixtureByProductId.set(p.sku, p)
  }

  const removeSkuSet = new Set(
    (input.remove_skus ?? []).map((s) => s.trim().toUpperCase())
  )
  const removeIdSet = new Set(
    (input.remove_product_ids ?? []).map((id) => id.trim())
  )

  const nextMap = new Map<string, RegimenItemOutput>()
  for (const item of input.existing_items ?? []) {
    if (
      removeSkuSet.has(item.sku.toUpperCase()) ||
      removeIdSet.has(item.product_id)
    ) {
      continue
    }
    nextMap.set(item.sku.toUpperCase(), { ...item })
  }

  const additions = [
    ...(input.add_skus ?? []).map((sku) =>
      fixtureBySku.get(sku.trim().toUpperCase())
    ),
    ...(input.add_product_ids ?? []).map((id) =>
      fixtureByProductId.get(id.trim())
    ),
  ].filter((p): p is ProductFixture => Boolean(p))

  for (const product of additions) {
    const skuKey = product.sku.toUpperCase()
    if (!nextMap.has(skuKey)) {
      nextMap.set(skuKey, {
        product_id: resolveProductId(product),
        sku: product.sku,
        handle: product.handle,
        title: product.title,
        goal_slug: product.goal_slug,
        format: product.format,
        format_category: product.format_category,
        pack_size: "base",
        quantity: 1,
        daily_timing: product.daily_timing,
        lead_grade: product.lead_grade,
        usd_one_time: product.usd_one_time,
        usd_subscribe: product.usd_subscribe,
        score: 1,
        matched_rules: [],
        reasons: [
          `Added by you for ${product.goal_slug.replace(/-/g, " ")} support.`,
        ],
        safety_cautions: [],
      })
    }
  }

  for (const patch of input.item_updates ?? []) {
    const skuTarget =
      patch.sku?.trim().toUpperCase() ??
      (patch.product_id
        ? fixtureByProductId.get(patch.product_id.trim())?.sku.toUpperCase()
        : undefined)
    if (!skuTarget) {
      continue
    }
    const existing = nextMap.get(skuTarget)
    if (!existing) {
      continue
    }
    nextMap.set(skuTarget, {
      ...existing,
      variant_id:
        patch.variant_id !== undefined ? patch.variant_id : existing.variant_id,
      pack_size: patch.pack_size ?? existing.pack_size ?? "base",
      quantity:
        typeof patch.quantity === "number" && patch.quantity >= 1
          ? Math.floor(patch.quantity)
          : existing.quantity ?? 1,
      daily_timing: patch.daily_timing ?? existing.daily_timing,
    })
  }

  const candidateItems = Array.from(nextMap.values())
  const safetyContext = extractSafetyContextFromAnswers(input.answers ?? {})
  const plantBased = isPlantBasedDiet(input.answers ?? {})

  const refs: SafetyCheckProductRef[] = candidateItems.map((item) => {
    const fixture = fixtureBySku.get(item.sku.toUpperCase())
    return {
      product_id: item.product_id,
      handle: item.handle,
      title: item.title,
      ingredient_slugs: fixture
        ? fixture.formula.map((f) => f.ingredient_slug)
        : [],
      safety_tags: fixture ? fixture.safety_tags : [],
    }
  })

  const hasSafetyService = container.hasRegistration?.(SAFETY_MODULE)
  const safetyResult = hasSafetyService
    ? await runSafetyCheck(container, { products: refs, ...safetyContext })
    : evaluateSafetyCheck(
        {
          products: candidateItems.map((item) => {
            const fixture = fixtureBySku.get(item.sku.toUpperCase())
            return {
              product_id: item.product_id,
              product_handle: item.handle,
              product_title: item.title,
              ingredient_slugs: fixture
                ? fixture.formula.map((f) => f.ingredient_slug)
                : [],
              safety_tags: fixture ? fixture.safety_tags : [],
            }
          }),
          ...safetyContext,
        },
        INTERACTION_RULES_DATA as InteractionRuleRecord[]
      )

  const excludedIds = new Set(safetyResult.excluded_product_ids)
  const flagsByProduct = new Map<string, SafetyCheckFlag[]>()
  for (const flag of safetyResult.flags) {
    const list = flagsByProduct.get(flag.product_id) ?? []
    list.push(flag)
    flagsByProduct.set(flag.product_id, list)
  }

  const removedBySku = new Map<string, RemovedForSafetyOutput>(
    (input.existing_removed ?? []).map((row) => [row.sku.toUpperCase(), row])
  )
  const finalItems: RegimenItemOutput[] = []
  const safetyNotices: string[] = []
  if (safetyResult.pregnancy_notice) {
    safetyNotices.push(safetyResult.pregnancy_notice)
  }

  for (const item of candidateItems) {
    const fixture = fixtureBySku.get(item.sku.toUpperCase())
    const dietBlocked =
      plantBased && fixture?.safety_tags.includes("fish-or-gelatin")

    if (excludedIds.has(item.product_id)) {
      const reasons = (flagsByProduct.get(item.product_id) ?? [])
        .filter((f) => f.severity === "exclude")
        .map((f) => `${f.headline}: ${f.reason}`)
      removedBySku.set(item.sku.toUpperCase(), {
        product_id: item.product_id,
        sku: item.sku,
        handle: item.handle,
        title: item.title,
        reasons:
          reasons.length > 0
            ? reasons
            : ["Excluded by safety screening rules."],
      })
      safetyNotices.push(
        `Removed "${item.title}" after safety screening found an active conflict.`
      )
      continue
    }

    if (dietBlocked) {
      removedBySku.set(item.sku.toUpperCase(), {
        product_id: item.product_id,
        sku: item.sku,
        handle: item.handle,
        title: item.title,
        reasons: [
          "Hidden because your diet excludes fish-derived oils or bovine gelatin.",
        ],
      })
      safetyNotices.push(
        `Removed "${item.title}" because it contains fish oil or bovine gelatin.`
      )
      continue
    }

    const cautions = (flagsByProduct.get(item.product_id) ?? []).filter(
      (f) => f.severity !== "exclude"
    )
    finalItems.push({
      ...item,
      safety_cautions: cautions,
    })
  }

  return {
    items: finalItems,
    daily_schedule: groupRegimenItemsByDailyTiming(finalItems),
    removed_for_safety: Array.from(removedBySku.values()),
    safety_notices: safetyNotices,
  }
}
