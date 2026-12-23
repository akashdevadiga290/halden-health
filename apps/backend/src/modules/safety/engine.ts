export type SafetySeverity = "exclude" | "caution" | "note"

export type SafetyTriggerType =
  | "medication"
  | "condition"
  | "life_stage"
  | "sensitivity"
  | "diet_or_allergen"
  | "age_gate"

export type InteractionRuleRecord = {
  code: string
  ingredient_slug: string
  trigger_type: Exclude<SafetyTriggerType, "age_gate">
  trigger_code: string
  severity: SafetySeverity
  headline: string
  plain_reason: string
  guidance: string
  is_active?: boolean
}

export type SafetyProductInput = {
  product_id: string
  product_handle?: string | null
  product_title: string
  ingredient_slugs: string[]
  ingredient_names_by_slug?: Record<string, string>
  safety_tags?: string[]
}

export type SafetyCheckRequestContext = {
  products: SafetyProductInput[]
  medications?: string[]
  conditions?: string[]
  allergies?: string[]
  diet?: string | null
  pregnant_or_breastfeeding?: boolean
  under_18?: boolean
  age?: number | null
}

export type SafetyCheckFlag = {
  rule_code: string
  product_id: string
  product_handle: string | null
  product_title: string
  ingredient_slug: string | null
  ingredient_name: string | null
  trigger_type: SafetyTriggerType
  trigger_code: string
  severity: SafetySeverity
  headline: string
  reason: string
  guidance: string
}

export type SafetyCheckResult = {
  safe: boolean
  blocked_under_18: boolean
  blocked_reason: string | null
  pregnancy_notice: string | null
  normalized_triggers: string[]
  flags: SafetyCheckFlag[]
  excluded_product_ids: string[]
  caution_product_ids: string[]
  note_product_ids: string[]
  safe_product_ids: string[]
  checked_rule_count: number
}

export const SAFETY_QUIZ_MEDICATION_OPTIONS = [
  "blood_thinners",
  "antidepressants",
  "thyroid_medication",
  "blood_pressure_medication",
  "antibiotics",
] as const

export const SAFETY_QUIZ_CONDITION_OPTIONS = [
  "pregnant_or_breastfeeding",
  "under_18",
  "caffeine_sensitive",
  "renal_impairment",
  "liver_impairment",
  "upcoming_lab_tests",
  "vegan_diet",
  "fish_allergy",
  "dairy_allergy",
] as const

const TRIGGER_ALIAS_MAP: Record<string, string> = {
  blood_thinners: "blood_thinners",
  blood_thinner: "blood_thinners",
  anticoagulants: "blood_thinners",
  warfarin: "blood_thinners",
  antidepressants: "antidepressants",
  antidepressant: "antidepressants",
  ssri: "antidepressants",
  snri: "antidepressants",
  maoi: "antidepressants",
  thyroid_medication: "thyroid_medication",
  thyroid: "thyroid_medication",
  levothyroxine: "thyroid_medication",
  blood_pressure_medication: "blood_pressure_medication",
  blood_pressure: "blood_pressure_medication",
  antihypertensives: "blood_pressure_medication",
  antibiotics: "antibiotics",
  antibiotic: "antibiotics",
  pregnant_or_breastfeeding: "pregnant_or_breastfeeding",
  pregnant: "pregnant_or_breastfeeding",
  pregnancy: "pregnant_or_breastfeeding",
  breastfeeding: "pregnant_or_breastfeeding",
  lactation: "pregnant_or_breastfeeding",
  nursing: "pregnant_or_breastfeeding",
  under_18: "under_18",
  minor: "under_18",
  caffeine_sensitive: "caffeine_sensitive",
  caffeine_sensitivity: "caffeine_sensitive",
  caffeine: "caffeine_sensitive",
  renal_impairment: "renal_impairment",
  kidney_impairment: "renal_impairment",
  kidney_disease: "renal_impairment",
  renal: "renal_impairment",
  liver_impairment: "liver_impairment",
  hepatic_impairment: "liver_impairment",
  upcoming_lab_tests: "upcoming_lab_tests",
  lab_tests: "upcoming_lab_tests",
  blood_tests: "upcoming_lab_tests",
  vegan_diet: "vegan_diet",
  vegan: "vegan_diet",
  vegetarian: "vegan_diet",
  fish_allergy: "fish_allergy",
  fish: "fish_allergy",
  seafood: "fish_allergy",
  dairy_allergy: "dairy_allergy",
  dairy: "dairy_allergy",
  milk: "dairy_allergy",
  milk_allergy: "dairy_allergy",
  whey: "dairy_allergy",
}

const SEVERITY_WEIGHT: Record<SafetySeverity, number> = {
  exclude: 3,
  caution: 2,
  note: 1,
}

export const UNDER_18_AGE_GATE_MESSAGE =
  "Halden is formulated for adults aged 18 and over. Please speak with a paediatric clinician before using adult supplements."

export const PREGNANCY_NOTICE_MESSAGE =
  "Talk to your doctor first before starting or changing supplements while pregnant or breastfeeding."

/**
 * Normalizes a single medication, condition, sensitivity, or diet token to canonical form.
 */
export function normalizeSafetyTriggerCode(raw: string): string | null {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_")
    .replace(/[^a-z0-9_]/g, "")

  if (!cleaned || cleaned === "none") {
    return null
  }

  return TRIGGER_ALIAS_MAP[cleaned] ?? cleaned
}

/**
 * Collects and deduplicates all canonical safety triggers from quiz, cart, or checker inputs.
 */
export function normalizeSafetyTriggers(
  ctx: Pick<
    SafetyCheckRequestContext,
    | "medications"
    | "conditions"
    | "allergies"
    | "diet"
    | "pregnant_or_breastfeeding"
    | "under_18"
    | "age"
  >
): string[] {
  const collected = new Set<string>()
  const rawTokens = [
    ...(ctx.medications ?? []),
    ...(ctx.conditions ?? []),
    ...(ctx.allergies ?? []),
    ...(ctx.diet ? [ctx.diet] : []),
  ]

  for (const token of rawTokens) {
    const normalized = normalizeSafetyTriggerCode(token)
    if (normalized) {
      collected.add(normalized)
    }
  }

  if (ctx.pregnant_or_breastfeeding) {
    collected.add("pregnant_or_breastfeeding")
  }

  if (
    ctx.under_18 === true ||
    (typeof ctx.age === "number" && Number.isFinite(ctx.age) && ctx.age < 18)
  ) {
    collected.add("under_18")
  }

  return Array.from(collected)
}

/**
 * Evaluates products against the single authoritative set of Safety interaction rules,
 * guaranteeing identical outcomes across quiz, cart, and standalone interaction checker.
 */
export function evaluateSafetyCheck(
  context: SafetyCheckRequestContext,
  rules: InteractionRuleRecord[]
): SafetyCheckResult {
  const activeRules = rules.filter((rule) => rule.is_active !== false)
  const triggers = normalizeSafetyTriggers(context)
  const triggerSet = new Set(triggers)

  const blockedUnder18 = triggerSet.has("under_18")
  const hasPregnancy = triggerSet.has("pregnant_or_breastfeeding")

  const rulesByIngredient = new Map<string, InteractionRuleRecord[]>()
  for (const rule of activeRules) {
    if (!triggerSet.has(rule.trigger_code)) {
      continue
    }
    const existing = rulesByIngredient.get(rule.ingredient_slug) ?? []
    existing.push(rule)
    rulesByIngredient.set(rule.ingredient_slug, existing)
  }

  const flags: SafetyCheckFlag[] = []
  const excludedSet = new Set<string>()
  const cautionSet = new Set<string>()
  const noteSet = new Set<string>()
  const safeSet = new Set<string>()

  for (const product of context.products) {
    const seenRuleCodes = new Set<string>()
    const productFlags: SafetyCheckFlag[] = []

    if (blockedUnder18) {
      productFlags.push({
        rule_code: "AGE-18",
        product_id: product.product_id,
        product_handle: product.product_handle ?? null,
        product_title: product.product_title,
        ingredient_slug: null,
        ingredient_name: null,
        trigger_type: "age_gate",
        trigger_code: "under_18",
        severity: "exclude",
        headline: "Adult-only formulation (18+)",
        reason: UNDER_18_AGE_GATE_MESSAGE,
        guidance:
          "Halden regimens and standalone supplements are restricted to adults 18+.",
      })
    }

    for (const slug of product.ingredient_slugs) {
      const matched = rulesByIngredient.get(slug) ?? []
      for (const rule of matched) {
        if (seenRuleCodes.has(rule.code)) {
          continue
        }
        seenRuleCodes.add(rule.code)

        productFlags.push({
          rule_code: rule.code,
          product_id: product.product_id,
          product_handle: product.product_handle ?? null,
          product_title: product.product_title,
          ingredient_slug: slug,
          ingredient_name: product.ingredient_names_by_slug?.[slug] ?? slug,
          trigger_type: rule.trigger_type,
          trigger_code: rule.trigger_code,
          severity: rule.severity,
          headline: rule.headline,
          reason: rule.plain_reason,
          guidance: rule.guidance,
        })
      }
    }

    // Tag fallback in case a vegan product shell check uses product metadata tags without expanded formula lines
    if (
      triggerSet.has("vegan_diet") &&
      product.safety_tags?.includes("fish-or-gelatin") &&
      !seenRuleCodes.has("INT-29") &&
      !seenRuleCodes.has("INT-30")
    ) {
      const gelatinRule = activeRules.find(
        (r) => r.code === "INT-29" || r.code === "INT-30"
      )
      if (gelatinRule) {
        productFlags.push({
          rule_code: gelatinRule.code,
          product_id: product.product_id,
          product_handle: product.product_handle ?? null,
          product_title: product.product_title,
          ingredient_slug: gelatinRule.ingredient_slug,
          ingredient_name:
            product.ingredient_names_by_slug?.[gelatinRule.ingredient_slug] ??
            gelatinRule.ingredient_slug,
          trigger_type: gelatinRule.trigger_type,
          trigger_code: gelatinRule.trigger_code,
          severity: gelatinRule.severity,
          headline: gelatinRule.headline,
          reason: gelatinRule.plain_reason,
          guidance: gelatinRule.guidance,
        })
      }
    }

    productFlags.sort(
      (a, b) => SEVERITY_WEIGHT[b.severity] - SEVERITY_WEIGHT[a.severity]
    )
    flags.push(...productFlags)

    if (productFlags.some((f) => f.severity === "exclude")) {
      excludedSet.add(product.product_id)
    } else if (productFlags.some((f) => f.severity === "caution")) {
      cautionSet.add(product.product_id)
    } else if (productFlags.some((f) => f.severity === "note")) {
      noteSet.add(product.product_id)
    } else {
      safeSet.add(product.product_id)
    }
  }

  return {
    safe: !blockedUnder18 && excludedSet.size === 0 && cautionSet.size === 0,
    blocked_under_18: blockedUnder18,
    blocked_reason: blockedUnder18 ? UNDER_18_AGE_GATE_MESSAGE : null,
    pregnancy_notice: hasPregnancy ? PREGNANCY_NOTICE_MESSAGE : null,
    normalized_triggers: triggers,
    flags,
    excluded_product_ids: Array.from(excludedSet),
    caution_product_ids: Array.from(cautionSet),
    note_product_ids: Array.from(noteSet),
    safe_product_ids: Array.from(safeSet),
    checked_rule_count: activeRules.length,
  }
}
