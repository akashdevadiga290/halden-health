import { PRODUCTS_DATA } from "./products"

export type RecommendationConditionType =
  | "goal_selected"
  | "goal_deep_dive"
  | "format_preference"
  | "diet_preference"
  | "budget_tier"

export type RecommendationRuleFixture = {
  code: string
  condition_type: RecommendationConditionType
  condition_key: string
  condition_value: string
  product_sku: string
  weight: number
  plain_reason_template: string
}

const DEEP_DIVE_RULES: Omit<RecommendationRuleFixture, "code">[] = [
  // Sleep deep-dive (3)
  {
    condition_type: "goal_deep_dive",
    condition_key: "sleep_pattern",
    condition_value: "trouble_winding_down",
    product_sku: "SLP-02",
    weight: 25,
    plain_reason_template: "Combines chelated magnesium, L-theanine, and glycine for calm evening wind-down.",
  },
  {
    condition_type: "goal_deep_dive",
    condition_key: "sleep_pattern",
    condition_value: "waking_unrefreshed",
    product_sku: "SLP-03",
    weight: 24,
    plain_reason_template: "Delivers a full 3 g research serving of glycine studied for overnight cooling and morning clarity.",
  },
  {
    condition_type: "goal_deep_dive",
    condition_key: "sleep_pattern",
    condition_value: "active_evening_training",
    product_sku: "SLP-05",
    weight: 18,
    plain_reason_template: "Pairs Montmorency tart cherry polyphenols with soluble magnesium after late training sessions.",
  },

  // Energy deep-dive (3)
  {
    condition_type: "goal_deep_dive",
    condition_key: "energy_pattern",
    condition_value: "low_dietary_iron_or_plant_based",
    product_sku: "ENR-02",
    weight: 30,
    plain_reason_template: "Grade A iron bisglycinate with vitamin C supports oxygen transport when dietary iron is low.",
  },
  {
    condition_type: "goal_deep_dive",
    condition_key: "energy_pattern",
    condition_value: "plant_based_b_vitamin_gap",
    product_sku: "ENR-01",
    weight: 24,
    plain_reason_template: "Supplies methylated B12, L-5-MTHF folate, and low-dose active P5P without stimulant spikes.",
  },
  {
    condition_type: "goal_deep_dive",
    condition_key: "energy_pattern",
    condition_value: "indoor_desk_schedule",
    product_sku: "ENR-05",
    weight: 20,
    plain_reason_template: "Maintains baseline vitamin D3 alongside MK-7 for adults working mostly indoors.",
  },

  // Focus deep-dive (3)
  {
    condition_type: "goal_deep_dive",
    condition_key: "focus_pattern",
    condition_value: "deep_work_blocks_caffeine_ok",
    product_sku: "FOC-03",
    weight: 28,
    plain_reason_template: "Grade A 100 mg caffeine + 200 mg L-theanine pairing supports crisp attention without coffee jitters.",
  },
  {
    condition_type: "goal_deep_dive",
    condition_key: "focus_pattern",
    condition_value: "long_term_memory_no_stimulants",
    product_sku: "FOC-02",
    weight: 25,
    plain_reason_template: "Caffeine-free 300 mg standardised Bacopa monnieri studied across 8-12 week recall protocols.",
  },
  {
    condition_type: "goal_deep_dive",
    condition_key: "focus_pattern",
    condition_value: "low_oily_fish_intake",
    product_sku: "FOC-04",
    weight: 20,
    plain_reason_template: "Provides 1,000 mg triglyceride EPA + DHA when weekly oily-fish intake is low.",
  },

  // Stress deep-dive (3)
  {
    condition_type: "goal_deep_dive",
    condition_key: "stress_pattern",
    condition_value: "persistent_workday_pressure",
    product_sku: "STR-01",
    weight: 26,
    plain_reason_template: "Full 600 mg root-only ashwagandha extract matches controlled cortisol and perceived-stress trials.",
  },
  {
    condition_type: "goal_deep_dive",
    condition_key: "stress_pattern",
    condition_value: "low_daytime_mood_balance",
    product_sku: "STR-03",
    weight: 25,
    plain_reason_template: "30 mg HPLC-standardised saffron extract supports positive emotional balance in one daily capsule.",
  },
  {
    condition_type: "goal_deep_dive",
    condition_key: "stress_pattern",
    condition_value: "evening_mental_overdrive",
    product_sku: "STR-05",
    weight: 20,
    plain_reason_template: "2,000 mg magnesium L-threonate supports calm cognitive down-regulation without botanicals.",
  },

  // Gut deep-dive (3)
  {
    condition_type: "goal_deep_dive",
    condition_key: "gut_pattern",
    condition_value: "irregular_fibre_intake",
    product_sku: "GUT-02",
    weight: 30,
    plain_reason_template: "Grade A 5 g pure psyllium husk is the best-evidenced soluble fibre for comfortable regularity.",
  },
  {
    condition_type: "goal_deep_dive",
    condition_key: "gut_pattern",
    condition_value: "daily_microbiome_routine",
    product_sku: "GUT-01",
    weight: 24,
    plain_reason_template: "10 billion CFU across 4 defined lactic strains in a delayed-release vegan capsule.",
  },
  {
    condition_type: "goal_deep_dive",
    condition_key: "gut_pattern",
    condition_value: "heavier_meal_discomfort",
    product_sku: "GUT-03",
    weight: 19,
    plain_reason_template: "Acid-stable amylase, protease, and lipase enzymes taken with the first bite of larger meals.",
  },

  // Immunity deep-dive (3)
  {
    condition_type: "goal_deep_dive",
    condition_key: "immunity_pattern",
    condition_value: "winter_low_sunlight",
    product_sku: "IMM-04",
    weight: 25,
    plain_reason_template: "50 mcg (2,000 IU) cholecalciferol maintains year-round vitamin D sufficiency.",
  },
  {
    condition_type: "goal_deep_dive",
    condition_key: "immunity_pattern",
    condition_value: "acute_seasonal_demand",
    product_sku: "IMM-02",
    weight: 23,
    plain_reason_template: "Ionic zinc acetate lozenges plus vitamin C formulated for short seasonal cycles.",
  },
  {
    condition_type: "goal_deep_dive",
    condition_key: "immunity_pattern",
    condition_value: "spring_pollen_season",
    product_sku: "IMM-05",
    weight: 19,
    plain_reason_template: "Quercetin phytosome and bromelain support seasonal upper-airway comfort.",
  },

  // Hair & Skin deep-dive (3)
  {
    condition_type: "goal_deep_dive",
    condition_key: "hair_skin_pattern",
    condition_value: "skin_elasticity_and_hydration",
    product_sku: "HSK-01",
    weight: 26,
    plain_reason_template: "10 g low-molecular-weight marine collagen peptides paired with 80 mg vitamin C.",
  },
  {
    condition_type: "goal_deep_dive",
    condition_key: "hair_skin_pattern",
    condition_value: "surface_blemish_and_oil_balance",
    product_sku: "HSK-04",
    weight: 24,
    plain_reason_template: "Topical 5% niacinamide + 1% zinc PCA refines barrier appearance without oral supplements.",
  },
  {
    condition_type: "goal_deep_dive",
    condition_key: "hair_skin_pattern",
    condition_value: "vegan_skin_moisture",
    product_sku: "HSK-05",
    weight: 22,
    plain_reason_template: "Fish-free oral hyaluronic acid (120 mg) with konjac phytoceramides for plant-based routines.",
  },

  // Healthy ageing deep-dive (3)
  {
    condition_type: "goal_deep_dive",
    condition_key: "ageing_pattern",
    condition_value: "strength_and_lean_mass",
    product_sku: "AGE-01",
    weight: 30,
    plain_reason_template: "Grade A 5 g micronised creatine monohydrate supports resistance strength and cellular ATP.",
  },
  {
    condition_type: "goal_deep_dive",
    condition_key: "ageing_pattern",
    condition_value: "protein_intake_below_target",
    product_sku: "AGE-05",
    weight: 28,
    plain_reason_template: "Grade A 25 g whey isolate fortified to 2.5 g L-leucine hits the muscle-synthesis threshold.",
  },
  {
    condition_type: "goal_deep_dive",
    condition_key: "ageing_pattern",
    condition_value: "bone_mineral_maintenance",
    product_sku: "AGE-03",
    weight: 24,
    plain_reason_template: "Combines modest calcium citrate, chelated magnesium, vitamin D3, and K2 MK-7.",
  },
]

const PREFERENCE_AND_BUDGET_RULES: Omit<RecommendationRuleFixture, "code">[] = [
  // Format & vegan swaps (10)
  {
    condition_type: "diet_preference",
    condition_key: "vegan",
    condition_value: "true",
    product_sku: "AGE-02",
    weight: 22,
    plain_reason_template: "100% plant-based microalgae EPA + DHA in a tapioca softgel replaces marine fish oil.",
  },
  {
    condition_type: "diet_preference",
    condition_key: "vegan",
    condition_value: "true",
    product_sku: "HSK-05",
    weight: 18,
    plain_reason_template: "Vegan oral hyaluronic acid and konjac ceramides provide skin hydration support without marine collagen.",
  },
  {
    condition_type: "format_preference",
    condition_key: "preferred_format",
    condition_value: "powder",
    product_sku: "SLP-03",
    weight: 15,
    plain_reason_template: "Dissolves cleanly in evening water or herbal tea without swallowing capsules.",
  },
  {
    condition_type: "format_preference",
    condition_key: "preferred_format",
    condition_value: "powder",
    product_sku: "GUT-02",
    weight: 15,
    plain_reason_template: "Single-ingredient soluble fibre powder suited to customers avoiding pills.",
  },
  {
    condition_type: "format_preference",
    condition_key: "preferred_format",
    condition_value: "powder",
    product_sku: "AGE-01",
    weight: 15,
    plain_reason_template: "Unflavoured micronised powder mixes into morning water or shakes.",
  },
  {
    condition_type: "format_preference",
    condition_key: "preferred_format",
    condition_value: "gummy",
    product_sku: "ENR-04",
    weight: 14,
    plain_reason_template: "Chewable gummy format delivering measured 50 mg caffeine with 100 mg L-theanine.",
  },
  {
    condition_type: "format_preference",
    condition_key: "preferred_format",
    condition_value: "gummy",
    product_sku: "GUT-04",
    weight: 14,
    plain_reason_template: "Convenient post-meal chewable ginger and peppermint gummies.",
  },
  {
    condition_type: "format_preference",
    condition_key: "preferred_format",
    condition_value: "topical",
    product_sku: "HSK-03",
    weight: 16,
    plain_reason_template: "Leave-in scalp serum for customers preferring topical care over oral capsules.",
  },
  {
    condition_type: "format_preference",
    condition_key: "preferred_format",
    condition_value: "topical",
    product_sku: "HSK-04",
    weight: 16,
    plain_reason_template: "Direct topical 5% niacinamide application for targeted barrier care.",
  },
  {
    condition_type: "format_preference",
    condition_key: "preferred_format",
    condition_value: "capsule",
    product_sku: "SLP-01",
    weight: 12,
    plain_reason_template: "Simple two-capsule evening magnesium bisglycinate with 90-serving refill option.",
  },

  // Budget-conscious high-evidence essentials (6)
  {
    condition_type: "budget_tier",
    condition_key: "monthly_budget",
    condition_value: "essential_under_30",
    product_sku: "IMM-01",
    weight: 14,
    plain_reason_template: "High-value daily 500 mg vitamin C staple under $20/month.",
  },
  {
    condition_type: "budget_tier",
    condition_key: "monthly_budget",
    condition_value: "essential_under_30",
    product_sku: "IMM-04",
    weight: 16,
    plain_reason_template: "Cost-effective 2,000 IU vitamin D3 baseline essential.",
  },
  {
    condition_type: "budget_tier",
    condition_key: "monthly_budget",
    condition_value: "essential_under_30",
    product_sku: "GUT-02",
    weight: 18,
    plain_reason_template: "Grade A soluble fibre at one of the lowest cost-per-serving points in the catalog.",
  },
  {
    condition_type: "budget_tier",
    condition_key: "monthly_budget",
    condition_value: "essential_under_30",
    product_sku: "ENR-02",
    weight: 16,
    plain_reason_template: "Grade A chelated iron bisglycinate priced accessibly for daily replenishment.",
  },
  {
    condition_type: "budget_tier",
    condition_key: "monthly_budget",
    condition_value: "essential_under_30",
    product_sku: "ENR-01",
    weight: 14,
    plain_reason_template: "Active methylated B-complex offering strong daily value.",
  },
  {
    condition_type: "budget_tier",
    condition_key: "monthly_budget",
    condition_value: "essential_under_30",
    product_sku: "AGE-01",
    weight: 18,
    plain_reason_template: "Pure Grade A creatine monohydrate delivers maximum clinical value per dollar.",
  },
]

/**
 * Builds exact 80 quiz recommendation rules: 40 goal-baseline SKU weights (deprioritising under-dosed
 * demos), 24 goal deep-dive rules, and 16 format/vegan/budget preference rules.
 */
function buildRecommendationRulesData(): RecommendationRuleFixture[] {
  const baseGoalRules: Omit<RecommendationRuleFixture, "code">[] =
    PRODUCTS_DATA.map((product) => {
      const isUnderDosed = product.safety_tags.includes("under-dosed-demo")
      const gradeWeight =
        product.lead_grade === "A" ? 40 : product.lead_grade === "B" ? 30 : 18
      const weight = isUnderDosed ? 5 : gradeWeight

      return {
        condition_type: "goal_selected",
        condition_key: "primary_or_ranked_goal",
        condition_value: product.goal_slug,
        product_sku: product.sku,
        weight,
        plain_reason_template: isUnderDosed
          ? `${product.title} matches your ${product.goal_slug.replace(/-/g, " ")} goal, though its per-serving dose sits below half the typical study benchmark.`
          : `Grade ${product.lead_grade} evidence for ${product.goal_slug.replace(/-/g, " ")}: ${product.benefit_claim}`,
      }
    })

  const combined = [
    ...baseGoalRules,
    ...DEEP_DIVE_RULES,
    ...PREFERENCE_AND_BUDGET_RULES,
  ]

  return combined.map((rule, index) => ({
    code: `REC-${String(index + 1).padStart(2, "0")}`,
    ...rule,
  }))
}

export const RECOMMENDATION_RULES_DATA: RecommendationRuleFixture[] =
  buildRecommendationRulesData()
