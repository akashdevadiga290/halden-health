import { CATALOG_CLINICAL_BY_HANDLE } from "@/lib/compare-catalog"
import { getBackendUrl } from "@/lib/medusa"
import type { ShopProductItem } from "@/lib/shop-catalog"

export type SafetyTriggerCategory = "medication" | "condition"
export type SafetySeverity = "exclude" | "caution" | "note"
export type SafetyBadgeLabel = "AVOID" | "CAUTION" | "TIMING"

export type SafetyOptionItem = {
  code: string
  label: string
  category: SafetyTriggerCategory
  aliases: string[]
}

export type InteractionRuleSummary = {
  code: string
  ingredientSlug: string
  triggerType:
    | "medication"
    | "condition"
    | "life_stage"
    | "sensitivity"
    | "diet_or_allergen"
  triggerCode: string
  severity: SafetySeverity
  headline: string
  plainReason: string
  guidance: string
}

export type SafetyCheckFlag = {
  rule_code: string
  product_id: string
  product_handle: string | null
  product_title: string
  ingredient_slug: string | null
  ingredient_name: string | null
  trigger_type: string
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

export type FlaggedProductSummary = {
  product: ShopProductItem
  highestSeverity: SafetySeverity
  badgeLabel: SafetyBadgeLabel
  summaryText: string
  guidanceText: string
  flags: SafetyCheckFlag[]
}

export const MEDICATION_OPTIONS: SafetyOptionItem[] = [
  {
    code: "thyroid_medication",
    label: "Levothyroxine (thyroid)",
    category: "medication",
    aliases: [
      "levothyroxine",
      "thyroid",
      "thyroid medication",
      "synthroid",
      "liothyronine",
    ],
  },
  {
    code: "antidepressants",
    label: "Sertraline / SSRIs",
    category: "medication",
    aliases: [
      "sertraline",
      "ssri",
      "snri",
      "maoi",
      "antidepressants",
      "antidepressant",
      "fluoxetine",
      "escitalopram",
    ],
  },
  {
    code: "blood_thinners",
    label: "Blood thinners (warfarin)",
    category: "medication",
    aliases: [
      "blood thinners",
      "blood thinner",
      "warfarin",
      "anticoagulant",
      "anticoagulants",
      "apixaban",
    ],
  },
  {
    code: "blood_pressure_medication",
    label: "Blood pressure meds",
    category: "medication",
    aliases: [
      "blood pressure",
      "blood pressure medication",
      "antihypertensives",
      "lisinopril",
      "amlodipine",
    ],
  },
  {
    code: "antibiotics",
    label: "Antibiotics",
    category: "medication",
    aliases: [
      "antibiotics",
      "antibiotic",
      "doxycycline",
      "ciprofloxacin",
      "tetracycline",
    ],
  },
]

export const CONDITION_OPTIONS: SafetyOptionItem[] = [
  {
    code: "pregnant_or_breastfeeding",
    label: "Pregnancy or breastfeeding",
    category: "condition",
    aliases: [
      "pregnancy",
      "pregnant",
      "breastfeeding",
      "lactation",
      "nursing",
    ],
  },
  {
    code: "under_18",
    label: "Under 18",
    category: "condition",
    aliases: ["under 18", "minor", "adolescent"],
  },
  {
    code: "caffeine_sensitive",
    label: "Caffeine sensitivity",
    category: "condition",
    aliases: ["caffeine", "caffeine sensitive", "caffeine sensitivity"],
  },
  {
    code: "renal_impairment",
    label: "Kidney impairment",
    category: "condition",
    aliases: ["kidney", "renal", "renal impairment", "kidney impairment"],
  },
  {
    code: "upcoming_lab_tests",
    label: "Upcoming blood tests",
    category: "condition",
    aliases: ["lab tests", "blood tests", "upcoming lab tests", "biotin"],
  },
  {
    code: "vegan_diet",
    label: "Vegan / vegetarian",
    category: "condition",
    aliases: ["vegan", "vegetarian", "vegan diet"],
  },
  {
    code: "fish_allergy",
    label: "Fish allergy",
    category: "condition",
    aliases: ["fish", "fish allergy", "seafood"],
  },
  {
    code: "dairy_allergy",
    label: "Dairy allergy",
    category: "condition",
    aliases: ["dairy", "milk", "milk allergy", "dairy allergy", "whey"],
  },
]

const UNDER_18_AGE_GATE_MESSAGE =
  "Halden is formulated for adults aged 18 and over. Please speak with a paediatric clinician before using adult supplements."

const PREGNANCY_NOTICE_MESSAGE =
  "Talk to your doctor first before starting or changing supplements while pregnant or breastfeeding."

const OFFLINE_INTERACTION_RULES: InteractionRuleSummary[] = [
  {
    code: "INT-01",
    ingredientSlug: "vitamin-k2",
    triggerType: "medication",
    triggerCode: "blood_thinners",
    severity: "exclude",
    headline: "Vitamin K2 conflicts with vitamin-K-antagonist blood thinners",
    plainReason:
      "Menaquinone-7 directly participates in clotting-factor activation and can alter anticoagulation targets.",
    guidance:
      "Do not supplement vitamin K2 alongside prescription anticoagulants unless explicitly titrated by your prescribing clinician.",
  },
  {
    code: "INT-02",
    ingredientSlug: "omega-3-epa",
    triggerType: "medication",
    triggerCode: "blood_thinners",
    severity: "caution",
    headline: "Marine EPA requires clinician review with blood thinners",
    plainReason:
      "Concentrated long-chain omega-3 fatty acids can modestly influence platelet aggregation at higher intakes.",
    guidance:
      "Confirm total daily EPA + DHA intake with your physician or pharmacist if taking anticoagulant or antiplatelet therapy.",
  },
  {
    code: "INT-03",
    ingredientSlug: "omega-3-dha",
    triggerType: "medication",
    triggerCode: "blood_thinners",
    severity: "caution",
    headline: "Marine DHA requires clinician review with blood thinners",
    plainReason:
      "Combined marine omega-3 softgels contribute to total omega-3 intake alongside blood-thinning medication.",
    guidance:
      "Keep your care team informed when adding marine omega-3 supplements.",
  },
  {
    code: "INT-04",
    ingredientSlug: "algae-omega-3",
    triggerType: "medication",
    triggerCode: "blood_thinners",
    severity: "caution",
    headline: "Algae EPA + DHA requires clinician review with blood thinners",
    plainReason:
      "Microalgae omega-3 supplies the same bioactive EPA and DHA fatty acids as marine oil.",
    guidance:
      "Check with your prescriber before combining concentrated omega-3s with prescription blood thinners.",
  },
  {
    code: "INT-05",
    ingredientSlug: "quercetin",
    triggerType: "medication",
    triggerCode: "blood_thinners",
    severity: "caution",
    headline: "Quercetin phytosome caution with anticoagulants",
    plainReason:
      "Concentrated flavonoids may interact with drug-transport proteins and platelet pathways.",
    guidance:
      "Consult your pharmacist before pairing 500 mg quercetin with narrow-window anticoagulants.",
  },
  {
    code: "INT-06",
    ingredientSlug: "bromelain",
    triggerType: "medication",
    triggerCode: "blood_thinners",
    severity: "caution",
    headline: "Bromelain enzyme caution with blood-thinning therapy",
    plainReason:
      "Proteolytic pineapple-stem enzymes can have mild additive effects alongside antiplatelet or anticoagulant agents.",
    guidance:
      "Seek pharmacist advice before combining bromelain formulas with blood thinners.",
  },
  {
    code: "INT-07",
    ingredientSlug: "tart-cherry",
    triggerType: "medication",
    triggerCode: "blood_thinners",
    severity: "caution",
    headline: "Concentrated tart cherry polyphenol caution with blood thinners",
    plainReason:
      "High-polyphenol fruit concentrates warrant routine medication review when on anticoagulation.",
    guidance:
      "Discuss concentrated polyphenol powders with your clinician if taking prescription anticoagulants.",
  },
  {
    code: "INT-08",
    ingredientSlug: "saffron-extract",
    triggerType: "medication",
    triggerCode: "antidepressants",
    severity: "exclude",
    headline: "Saffron extract excluded alongside prescription antidepressants",
    plainReason:
      "Standardised Crocus sativus extracts influence serotonergic signalling pathways studied in mood trials.",
    guidance:
      "Avoid self-combining saffron supplements with SSRIs, SNRIs, or MAOIs without direct medical supervision.",
  },
  {
    code: "INT-09",
    ingredientSlug: "rhodiola-rosea",
    triggerType: "medication",
    triggerCode: "antidepressants",
    severity: "caution",
    headline:
      "Rhodiola rosea caution with serotonergic or stimulating medications",
    plainReason:
      "Adaptogenic rosavins and salidroside may overlap with monoamine pathways.",
    guidance:
      "Consult your prescribing physician before pairing Rhodiola with antidepressant medication.",
  },
  {
    code: "INT-10",
    ingredientSlug: "l-tyrosine",
    triggerType: "medication",
    triggerCode: "antidepressants",
    severity: "exclude",
    headline: "L-Tyrosine excluded with MAOI antidepressant therapy",
    plainReason:
      "Free-form tyrosine is a direct catecholamine precursor and can interact adversely with monoamine oxidase inhibitors.",
    guidance:
      "Do not take supplemental L-tyrosine if prescribed MAOI medication.",
  },
  {
    code: "INT-11",
    ingredientSlug: "ashwagandha-root",
    triggerType: "medication",
    triggerCode: "thyroid_medication",
    severity: "exclude",
    headline: "Ashwagandha root excluded with thyroid hormone medication",
    plainReason:
      "Clinical studies report ashwagandha can alter circulating thyroid hormone levels and complicate dosing.",
    guidance:
      "Skip ashwagandha if taking thyroid replacement or anti-thyroid medication unless monitored by an endocrinologist.",
  },
  {
    code: "INT-12",
    ingredientSlug: "calcium-citrate",
    triggerType: "medication",
    triggerCode: "thyroid_medication",
    severity: "note",
    headline: "Separate calcium citrate by 4 hours from thyroid tablets",
    plainReason:
      "Divalent calcium binds oral thyroid hormone in the digestive tract and reduces absorption when swallowed together.",
    guidance:
      "Take Bone Support with dinner if you take thyroid medication on waking.",
  },
  {
    code: "INT-13",
    ingredientSlug: "iron-bisglycinate",
    triggerType: "medication",
    triggerCode: "thyroid_medication",
    severity: "note",
    headline: "Separate Gentle Iron by 4 hours from thyroid medication",
    plainReason:
      "Supplemental iron forms insoluble complexes with oral thyroid hormone when co-ingested.",
    guidance:
      "Space iron capsules at least 4 hours apart from morning thyroid tablets.",
  },
  {
    code: "INT-14",
    ingredientSlug: "lemon-balm",
    triggerType: "medication",
    triggerCode: "thyroid_medication",
    severity: "caution",
    headline: "Lemon balm extract caution with thyroid medication",
    plainReason:
      "Concentrated Melissa officinalis extracts have been studied for mild interactions with thyroid hormone binding.",
    guidance:
      "Check with your clinician before daily lemon balm use alongside thyroid therapy.",
  },
  {
    code: "INT-15",
    ingredientSlug: "ashwagandha-root",
    triggerType: "life_stage",
    triggerCode: "pregnant_or_breastfeeding",
    severity: "exclude",
    headline: "Ashwagandha is not recommended during pregnancy or breastfeeding",
    plainReason:
      "Traditional safety monographs and modern guidelines advise against Withania somnifera extracts during gestation.",
    guidance:
      "Choose pregnancy-appropriate prenatal care guided by your obstetric clinician.",
  },
  {
    code: "INT-16",
    ingredientSlug: "rhodiola-rosea",
    triggerType: "life_stage",
    triggerCode: "pregnant_or_breastfeeding",
    severity: "exclude",
    headline: "Rhodiola rosea excluded during pregnancy and lactation",
    plainReason:
      "Controlled human safety data during pregnancy and breastfeeding are not established for Rhodiola extracts.",
    guidance:
      "Discontinue adaptogenic botanicals when pregnant or nursing.",
  },
  {
    code: "INT-17",
    ingredientSlug: "saw-palmetto",
    triggerType: "life_stage",
    triggerCode: "pregnant_or_breastfeeding",
    severity: "exclude",
    headline: "Saw palmetto is contraindicated in pregnancy and breastfeeding",
    plainReason:
      "Liposterolic berry extracts influence androgen metabolism and must not be used during gestation or lactation.",
    guidance:
      "Do not use Hair Density Complex while pregnant, trying to conceive, or breastfeeding.",
  },
  {
    code: "INT-18",
    ingredientSlug: "saffron-extract",
    triggerType: "life_stage",
    triggerCode: "pregnant_or_breastfeeding",
    severity: "caution",
    headline: "Concentrated saffron extract caution in pregnancy",
    plainReason:
      "Supplemental stigma extracts exceed culinary spice amounts and lack routine gestational safety trials.",
    guidance:
      "Consult your midwife or obstetric physician before taking concentrated botanicals.",
  },
  {
    code: "INT-19",
    ingredientSlug: "caffeine",
    triggerType: "life_stage",
    triggerCode: "pregnant_or_breastfeeding",
    severity: "caution",
    headline: "Count supplemental caffeine toward the 200 mg/day pregnancy limit",
    plainReason:
      "Caffeine clearance slows during pregnancy; total daily intake from drinks and supplements should stay below 200 mg.",
    guidance:
      "Prefer caffeine-free energy and focus options while pregnant or breastfeeding.",
  },
  {
    code: "INT-20",
    ingredientSlug: "caffeine",
    triggerType: "sensitivity",
    triggerCode: "caffeine_sensitive",
    severity: "exclude",
    headline:
      "Contains oral caffeine — excluded for caffeine-sensitive profiles",
    plainReason:
      "Even 50–100 mg oral caffeine can provoke restlessness or delayed sleep onset in slow caffeine metabolisers.",
    guidance:
      "Select non-stimulant focus or energy formulas such as Bacopa Memory or B-Complex Active.",
  },
  {
    code: "INT-21",
    ingredientSlug: "coq10-ubiquinol",
    triggerType: "medication",
    triggerCode: "blood_pressure_medication",
    severity: "caution",
    headline:
      "Monitor blood pressure when pairing Ubiquinol with antihypertensives",
    plainReason:
      "Ubiquinol may have mild additive vascular effects alongside blood-pressure-lowering medication.",
    guidance:
      "Share your supplement list with your physician if taking antihypertensive therapy.",
  },
  {
    code: "INT-22",
    ingredientSlug: "magnesium-glycinate",
    triggerType: "medication",
    triggerCode: "antibiotics",
    severity: "note",
    headline:
      "Separate magnesium by 2–4 hours from fluoroquinolone or tetracycline antibiotics",
    plainReason:
      "Chelated minerals can bind certain oral antibiotics in the gut if swallowed at the same time.",
    guidance:
      "Space evening magnesium at least 3 hours away from antibiotic doses.",
  },
  {
    code: "INT-23",
    ingredientSlug: "magnesium-l-threonate",
    triggerType: "condition",
    triggerCode: "renal_impairment",
    severity: "caution",
    headline:
      "Supplemental magnesium requires medical clearance in kidney impairment",
    plainReason:
      "Healthy kidneys excrete excess magnesium; reduced renal clearance increases accumulation risk.",
    guidance:
      "Consult your nephrologist or GP before supplementing magnesium if you have kidney impairment.",
  },
  {
    code: "INT-24",
    ingredientSlug: "creatine-monohydrate",
    triggerType: "condition",
    triggerCode: "renal_impairment",
    severity: "caution",
    headline:
      "Creatine monohydrate raises serum creatinine readings and requires review in renal conditions",
    plainReason:
      "Creatine breakdown elevates blood creatinine lab markers and warrants clinician oversight if kidney function is reduced.",
    guidance:
      "Inform your physician before taking creatine if you have pre-existing kidney concerns or upcoming renal lab panels.",
  },
  {
    code: "INT-25",
    ingredientSlug: "biotin",
    triggerType: "condition",
    triggerCode: "upcoming_lab_tests",
    severity: "note",
    headline: "Pause 2,500 mcg biotin 72 hours before blood tests",
    plainReason:
      "Supplemental biotin can skew streptavidin-biotin immunoassays including thyroid and cardiac lab panels.",
    guidance:
      "Stop Hair Density Complex 3 days prior to scheduled phlebotomy and inform the lab.",
  },
  {
    code: "INT-26",
    ingredientSlug: "marine-collagen",
    triggerType: "diet_or_allergen",
    triggerCode: "fish_allergy",
    severity: "exclude",
    headline: "Contains hydrolysed whitefish peptides (fish allergen)",
    plainReason:
      "Derived directly from marine whitefish skin and unsuitable for fish-allergic or vegan customers.",
    guidance:
      "Exclude if allergic to fish or following a plant-based diet; consider Hyaluronic Skin Capsules instead.",
  },
  {
    code: "INT-27",
    ingredientSlug: "omega-3-epa",
    triggerType: "diet_or_allergen",
    triggerCode: "fish_allergy",
    severity: "exclude",
    headline: "Marine fish oil allergen — switch to Algae Omega-3 (vegan)",
    plainReason: "Refined pelagic fish oil carries a declarable fish allergen.",
    guidance: "Choose Algae Omega-3 (vegan) for fish-free EPA + DHA.",
  },
  {
    code: "INT-28",
    ingredientSlug: "whey-protein-isolate",
    triggerType: "diet_or_allergen",
    triggerCode: "dairy_allergy",
    severity: "exclude",
    headline: "Contains cow’s milk whey protein (dairy allergen)",
    plainReason:
      "Micro-filtered whey isolate retains milk proteins and is unsafe for milk-allergic or vegan individuals.",
    guidance: "Exclude for dairy allergy or vegan diets.",
  },
  {
    code: "INT-29",
    ingredientSlug: "softgel-gelatin-shell",
    triggerType: "diet_or_allergen",
    triggerCode: "vegan_diet",
    severity: "exclude",
    headline:
      "Bovine gelatin softgel shell — excluded for vegan/vegetarian profiles",
    plainReason: "Standard lipid softgels use animal-derived gelatin.",
    guidance:
      "Filter for vegan capsules, powders, or Algae Omega-3 tapioca-starch vegan softgels.",
  },
  {
    code: "INT-30",
    ingredientSlug: "citrus-pectin-gummy-base",
    triggerType: "diet_or_allergen",
    triggerCode: "vegan_diet",
    severity: "exclude",
    headline: "Gelatin gummy matrix — excluded for vegan/vegetarian profiles",
    plainReason:
      "Chewable gummies in this catalog use bovine gelatin for texture.",
    guidance:
      "Select vegan capsule or powder equivalents for your chosen goal.",
  },
]

const SEVERITY_WEIGHT: Record<SafetySeverity, number> = {
  exclude: 3,
  caution: 2,
  note: 1,
}

/**
 * Maps internal engine severity codes to customer-facing badge labels (`AVOID`, `CAUTION`, `TIMING`).
 */
export function mapSeverityToBadgeLabel(
  severity: SafetySeverity
): SafetyBadgeLabel {
  switch (severity) {
    case "exclude":
      return "AVOID"
    case "caution":
      return "CAUTION"
    case "note":
      return "TIMING"
  }
}

/**
 * Evaluates all catalog products locally against the 30 authoritative safety rules whenever
 * the Medusa backend is offline or unreachable during build/test.
 */
export function runOfflineSafetyCheck(
  catalog: ShopProductItem[],
  medications: string[],
  conditions: string[]
): SafetyCheckResult {
  const triggerSet = new Set([...medications, ...conditions])
  const blockedUnder18 = triggerSet.has("under_18")
  const hasPregnancy = triggerSet.has("pregnant_or_breastfeeding")

  const rulesByIngredient = new Map<string, InteractionRuleSummary[]>()
  for (const rule of OFFLINE_INTERACTION_RULES) {
    if (!triggerSet.has(rule.triggerCode)) {
      continue
    }
    const list = rulesByIngredient.get(rule.ingredientSlug) ?? []
    list.push(rule)
    rulesByIngredient.set(rule.ingredientSlug, list)
  }

  const flags: SafetyCheckFlag[] = []
  const excludedSet = new Set<string>()
  const cautionSet = new Set<string>()
  const noteSet = new Set<string>()
  const safeSet = new Set<string>()

  for (const product of catalog) {
    const meta = CATALOG_CLINICAL_BY_HANDLE.get(product.handle)
    const ingredientSlugs = meta?.ingredientSlugs ?? []
    const safetyTags = meta?.safetyTags ?? []
    const seenCodes = new Set<string>()
    const productFlags: SafetyCheckFlag[] = []

    if (blockedUnder18) {
      productFlags.push({
        rule_code: "AGE-18",
        product_id: product.id,
        product_handle: product.handle,
        product_title: product.title,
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

    for (const slug of ingredientSlugs) {
      const matched = rulesByIngredient.get(slug) ?? []
      for (const rule of matched) {
        if (seenCodes.has(rule.code)) {
          continue
        }
        seenCodes.add(rule.code)
        productFlags.push({
          rule_code: rule.code,
          product_id: product.id,
          product_handle: product.handle,
          product_title: product.title,
          ingredient_slug: slug,
          ingredient_name: slug.replace(/-/g, " "),
          trigger_type: rule.triggerType,
          trigger_code: rule.triggerCode,
          severity: rule.severity,
          headline: rule.headline,
          reason: rule.plainReason,
          guidance: rule.guidance,
        })
      }
    }

    if (
      triggerSet.has("vegan_diet") &&
      safetyTags.includes("fish-or-gelatin") &&
      !seenCodes.has("INT-29") &&
      !seenCodes.has("INT-30")
    ) {
      const fallbackRule = OFFLINE_INTERACTION_RULES.find(
        (r) => r.code === "INT-29"
      )
      if (fallbackRule) {
        productFlags.push({
          rule_code: fallbackRule.code,
          product_id: product.id,
          product_handle: product.handle,
          product_title: product.title,
          ingredient_slug: fallbackRule.ingredientSlug,
          ingredient_name: fallbackRule.ingredientSlug.replace(/-/g, " "),
          trigger_type: fallbackRule.triggerType,
          trigger_code: fallbackRule.triggerCode,
          severity: fallbackRule.severity,
          headline: fallbackRule.headline,
          reason: fallbackRule.plainReason,
          guidance: fallbackRule.guidance,
        })
      }
    }

    productFlags.sort(
      (a, b) => SEVERITY_WEIGHT[b.severity] - SEVERITY_WEIGHT[a.severity]
    )
    flags.push(...productFlags)

    if (productFlags.some((f) => f.severity === "exclude")) {
      excludedSet.add(product.id)
    } else if (productFlags.some((f) => f.severity === "caution")) {
      cautionSet.add(product.id)
    } else if (productFlags.some((f) => f.severity === "note")) {
      noteSet.add(product.id)
    } else {
      safeSet.add(product.id)
    }
  }

  return {
    safe: !blockedUnder18 && excludedSet.size === 0 && cautionSet.size === 0,
    blocked_under_18: blockedUnder18,
    blocked_reason: blockedUnder18 ? UNDER_18_AGE_GATE_MESSAGE : null,
    pregnancy_notice: hasPregnancy ? PREGNANCY_NOTICE_MESSAGE : null,
    normalized_triggers: Array.from(triggerSet),
    flags,
    excluded_product_ids: Array.from(excludedSet),
    caution_product_ids: Array.from(cautionSet),
    note_product_ids: Array.from(noteSet),
    safe_product_ids: Array.from(safeSet),
    checked_rule_count: OFFLINE_INTERACTION_RULES.length,
  }
}

/**
 * Calls `POST /store/safety/check` against the Medusa backend across all 40 catalog products,
 * falling back cleanly to the deterministic local rule engine if the server is unavailable.
 */
export async function checkCatalogSafety(
  catalog: ShopProductItem[],
  medications: string[],
  conditions: string[]
): Promise<SafetyCheckResult> {
  if (medications.length === 0 && conditions.length === 0) {
    return {
      safe: true,
      blocked_under_18: false,
      blocked_reason: null,
      pregnancy_notice: null,
      normalized_triggers: [],
      flags: [],
      excluded_product_ids: [],
      caution_product_ids: [],
      note_product_ids: [],
      safe_product_ids: catalog.map((p) => p.id),
      checked_rule_count: OFFLINE_INTERACTION_RULES.length,
    }
  }

  const backendUrl = getBackendUrl()
  const publishableKey = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY

  const payloadProducts = catalog.map((item) => {
    const meta = CATALOG_CLINICAL_BY_HANDLE.get(item.handle)
    return {
      product_id: item.id,
      handle: item.handle,
      title: item.title,
      ingredient_slugs: meta?.ingredientSlugs ?? [],
      safety_tags: meta?.safetyTags ?? [],
    }
  })

  try {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 3000)

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    }
    if (publishableKey) {
      headers["x-publishable-api-key"] = publishableKey
    }

    const res = await fetch(`${backendUrl}/store/safety/check`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        products: payloadProducts,
        medications,
        conditions,
      }),
      signal: controller.signal,
    })

    clearTimeout(timeout)

    if (!res.ok) {
      return runOfflineSafetyCheck(catalog, medications, conditions)
    }

    const data = (await res.json()) as SafetyCheckResult
    if (!data || !Array.isArray(data.flags)) {
      return runOfflineSafetyCheck(catalog, medications, conditions)
    }
    return data
  } catch {
    return runOfflineSafetyCheck(catalog, medications, conditions)
  }
}

/**
 * Groups backend safety flags by product and sorts highest-severity products first.
 */
export function groupFlagsByProduct(
  result: SafetyCheckResult,
  catalog: ShopProductItem[]
): FlaggedProductSummary[] {
  const byId = new Map<string, ShopProductItem>(
    catalog.map((item) => [item.id, item])
  )
  const byHandle = new Map<string, ShopProductItem>(
    catalog.map((item) => [item.handle, item])
  )
  const grouped = new Map<
    string,
    { product: ShopProductItem; flags: SafetyCheckFlag[] }
  >()

  for (const flag of result.flags) {
    const product =
      byId.get(flag.product_id) ??
      (flag.product_handle ? byHandle.get(flag.product_handle) : undefined)
    if (!product) {
      continue
    }

    const entry = grouped.get(product.id) ?? { product, flags: [] }
    entry.flags.push(flag)
    grouped.set(product.id, entry)
  }

  return Array.from(grouped.values())
    .map(({ product, flags }): FlaggedProductSummary => {
      const sorted = [...flags].sort(
        (a, b) => SEVERITY_WEIGHT[b.severity] - SEVERITY_WEIGHT[a.severity]
      )
      const top = sorted[0]
      const uniqueHeadlines = Array.from(
        new Set(sorted.map((item) => item.headline))
      )
      const summaryText =
        uniqueHeadlines.length > 1
          ? uniqueHeadlines.slice(0, 2).join(". ")
          : `${top.headline} — ${top.reason}`

      return {
        product,
        highestSeverity: top.severity,
        badgeLabel: mapSeverityToBadgeLabel(top.severity),
        summaryText,
        guidanceText: top.guidance,
        flags: sorted,
      }
    })
    .sort((a, b) => {
      const diff =
        SEVERITY_WEIGHT[b.highestSeverity] - SEVERITY_WEIGHT[a.highestSeverity]
      if (diff !== 0) {
        return diff
      }
      return a.product.title.localeCompare(b.product.title)
    })
}
