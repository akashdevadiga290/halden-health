import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { SAFETY_QUIZ_MEDICATION_OPTIONS } from "../safety/engine"
import { GOALS_DATA } from "../../scripts/seed-data/goals"
import { RECOMMENDATION_RULES_DATA } from "../../scripts/seed-data/recommendation-rules"
import { QUIZ_MODULE } from "./index"
import type QuizModuleService from "./service"

export type QuizOptionSeed = {
  value: string
  label: string
  description?: string
  branching_tag?: string
}

export type QuizBranchingRule = {
  requires_goal_selected?: string
  requires_not_male?: boolean
  requires_reproductive_age?: boolean
}

export type QuizQuestionSeed = {
  key: string
  step_number: number
  step_key:
    | "about_you"
    | "goals"
    | "goal_deep_dive"
    | "lifestyle"
    | "safety"
    | "preferences"
  step_label: string
  prompt: string
  help_text?: string
  question_type:
    | "single_choice"
    | "multi_choice"
    | "ranked_goals"
    | "boolean"
    | "text"
    | "number"
  display_order: number
  is_required: boolean
  branching_rule?: QuizBranchingRule | null
  options: QuizOptionSeed[]
}

export const DEFAULT_QUIZ_SLUG = "find-my-plan"
export const DEFAULT_QUIZ_VERSION = 1

export const QUIZ_STEPS_CONFIG = [
  { step_number: 1, step_key: "about_you", step_label: "About you" },
  { step_number: 2, step_key: "goals", step_label: "Goals" },
  { step_number: 3, step_key: "goal_deep_dive", step_label: "Goal deep-dive" },
  { step_number: 4, step_key: "lifestyle", step_label: "Lifestyle" },
  { step_number: 5, step_key: "safety", step_label: "Safety" },
  { step_number: 6, step_key: "preferences", step_label: "Preferences" },
] as const

const MEDICATION_LABELS: Record<string, { label: string; description: string }> =
  {
    blood_thinners: {
      label: "Blood thinners / anticoagulants",
      description: "Warfarin, apixaban, rivaroxaban, or high-dose aspirin.",
    },
    antidepressants: {
      label: "SSRIs / SNRIs / antidepressants",
      description: "Serotonergic mood or anxiety prescriptions.",
    },
    thyroid_medication: {
      label: "Thyroid medication",
      description: "Levothyroxine or hyperthyroid management.",
    },
    blood_pressure_medication: {
      label: "Blood pressure medication",
      description: "ACE inhibitors, beta-blockers, or calcium channel blockers.",
    },
    antibiotics: {
      label: "Oral antibiotics",
      description: "Current short-course mineral-binding antibiotics.",
    },
  }

/**
 * Default 6-step Find my plan questionnaire with conditional branching for goal deep-dives,
 * pregnancy relevance, diet exclusions, and age gate protection.
 */
export const DEFAULT_QUIZ_QUESTIONS: QuizQuestionSeed[] = [
  // Step 1: About you
  {
    key: "age_range",
    step_number: 1,
    step_key: "about_you",
    step_label: "About you",
    prompt: "Which age group are you in?",
    help_text:
      "Halden Health formulas are designed for adults aged 18 and over.",
    question_type: "single_choice",
    display_order: 1,
    is_required: true,
    branching_rule: null,
    options: [
      {
        value: "under_18",
        label: "Under 18",
        branching_tag: "stops_quiz_under_18",
      },
      { value: "18_29", label: "18-29", branching_tag: "reproductive_age" },
      { value: "30_44", label: "30-44", branching_tag: "reproductive_age" },
      { value: "45_59", label: "45-59", branching_tag: "reproductive_age" },
      { value: "60_plus", label: "60+" },
    ],
  },
  {
    key: "sex",
    step_number: 1,
    step_key: "about_you",
    step_label: "About you",
    prompt: "What biological sex is recorded on your health profile?",
    help_text:
      "Used only to skip non-applicable life-stage safety questions.",
    question_type: "single_choice",
    display_order: 2,
    is_required: true,
    branching_rule: null,
    options: [
      { value: "female", label: "Female" },
      { value: "male", label: "Male" },
      { value: "prefer_not_to_say", label: "Prefer not to say" },
    ],
  },
  {
    key: "diet",
    step_number: 1,
    step_key: "about_you",
    step_label: "About you",
    prompt: "Which eating pattern best matches your typical week?",
    help_text:
      "Choosing vegan automatically hides gelatin and fish-oil formulas.",
    question_type: "single_choice",
    display_order: 3,
    is_required: true,
    branching_rule: null,
    options: [
      { value: "omnivore", label: "Omnivore (no restrictions)" },
      { value: "pescatarian", label: "Pescatarian" },
      {
        value: "vegetarian",
        label: "Vegetarian",
        branching_tag: "hides_gelatin_fish",
      },
      {
        value: "vegan",
        label: "Vegan / 100% plant-based",
        branching_tag: "hides_gelatin_fish",
      },
    ],
  },

  // Step 2: Goals
  {
    key: "ranked_goals",
    step_number: 2,
    step_key: "goals",
    step_label: "Goals",
    prompt: "Choose 1 to 3 health goals you want to focus on first.",
    help_text: "Order matters: your first pick receives highest weight.",
    question_type: "ranked_goals",
    display_order: 4,
    is_required: true,
    branching_rule: null,
    options: GOALS_DATA.map((goal) => ({
      value: goal.slug,
      label: goal.name,
      description: goal.tagline,
    })),
  },

  // Step 3: Goal deep-dive (each conditionally displayed ONLY if that goal was picked)
  {
    key: "sleep_pattern",
    step_number: 3,
    step_key: "goal_deep_dive",
    step_label: "Goal deep-dive",
    prompt: "What describes your sleep challenge most closely?",
    question_type: "single_choice",
    display_order: 5,
    is_required: false,
    branching_rule: { requires_goal_selected: "sleep" },
    options: [
      {
        value: "trouble_winding_down",
        label: "Trouble winding down before bed",
      },
      {
        value: "waking_unrefreshed",
        label: "Waking during the night or unrefreshed",
      },
      {
        value: "active_evening_training",
        label: "Sore or restless after evening workouts",
      },
    ],
  },
  {
    key: "energy_pattern",
    step_number: 3,
    step_key: "goal_deep_dive",
    step_label: "Goal deep-dive",
    prompt: "Which context best explains your daytime energy goal?",
    question_type: "single_choice",
    display_order: 6,
    is_required: false,
    branching_rule: { requires_goal_selected: "energy" },
    options: [
      {
        value: "low_dietary_iron_or_plant_based",
        label: "Low dietary iron or plant-heavy diet",
      },
      {
        value: "plant_based_b_vitamin_gap",
        label: "Mid-afternoon dips or plant-based B-vitamin gap",
      },
      {
        value: "indoor_desk_schedule",
        label: "Mostly indoor schedule with minimal midday sun",
      },
    ],
  },
  {
    key: "focus_pattern",
    step_number: 3,
    step_key: "goal_deep_dive",
    step_label: "Goal deep-dive",
    prompt: "How do you want to support your focus?",
    question_type: "single_choice",
    display_order: 7,
    is_required: false,
    branching_rule: { requires_goal_selected: "focus" },
    options: [
      {
        value: "deep_work_blocks_caffeine_ok",
        label: "Smooth alert focus for work blocks (caffeine OK)",
      },
      {
        value: "long_term_memory_no_stimulants",
        label: "Stimulant-free recall and sustained attention",
      },
      {
        value: "low_oily_fish_intake",
        label: "Brain and DHA support with low oily fish intake",
      },
    ],
  },
  {
    key: "stress_pattern",
    step_number: 3,
    step_key: "goal_deep_dive",
    step_label: "Goal deep-dive",
    prompt: "Where does stress show up most for you?",
    question_type: "single_choice",
    display_order: 8,
    is_required: false,
    branching_rule: { requires_goal_selected: "stress" },
    options: [
      {
        value: "persistent_workday_pressure",
        label: "Persistent daytime demand and high workload",
      },
      {
        value: "low_daytime_mood_balance",
        label: "Daytime mood balance and emotional steadiness",
      },
      {
        value: "evening_mental_overdrive",
        label: "Evening mental overdrive when trying to switch off",
      },
    ],
  },
  {
    key: "gut_pattern",
    step_number: 3,
    step_key: "goal_deep_dive",
    step_label: "Goal deep-dive",
    prompt: "Which digestive area do you want to support first?",
    question_type: "single_choice",
    display_order: 9,
    is_required: false,
    branching_rule: { requires_goal_selected: "gut" },
    options: [
      {
        value: "irregular_fibre_intake",
        label: "Daily regularity and soluble fibre intake",
      },
      {
        value: "daily_microbiome_routine",
        label: "Everyday microbiome diversity and comfort",
      },
      {
        value: "heavier_meal_discomfort",
        label: "Fullness or heaviness after rich meals",
      },
    ],
  },
  {
    key: "immunity_pattern",
    step_number: 3,
    step_key: "goal_deep_dive",
    step_label: "Goal deep-dive",
    prompt: "What drives your immunity focus?",
    question_type: "single_choice",
    display_order: 10,
    is_required: false,
    branching_rule: { requires_goal_selected: "immunity" },
    options: [
      {
        value: "winter_low_sunlight",
        label: "Low winter sunlight baseline support",
      },
      {
        value: "acute_seasonal_demand",
        label: "Heavy travel or crowded seasonal demand",
      },
      {
        value: "spring_pollen_season",
        label: "Seasonal pollen and sinus sensitivity",
      },
    ],
  },
  {
    key: "hair_skin_pattern",
    step_number: 3,
    step_key: "goal_deep_dive",
    step_label: "Goal deep-dive",
    prompt: "Which hair and skin outcome matters most right now?",
    question_type: "single_choice",
    display_order: 11,
    is_required: false,
    branching_rule: { requires_goal_selected: "hair-and-skin" },
    options: [
      {
        value: "skin_elasticity_and_hydration",
        label: "Skin firmness, elasticity, and hydration",
      },
      {
        value: "surface_blemish_and_oil_balance",
        label: "Topical clarity, oil balance, and skin barrier",
      },
      {
        value: "vegan_skin_moisture",
        label: "Plant-based oral skin barrier moisture",
      },
    ],
  },
  {
    key: "ageing_pattern",
    step_number: 3,
    step_key: "goal_deep_dive",
    step_label: "Goal deep-dive",
    prompt: "Which healthy-ageing pillar is your priority?",
    question_type: "single_choice",
    display_order: 12,
    is_required: false,
    branching_rule: { requires_goal_selected: "healthy-ageing" },
    options: [
      {
        value: "strength_and_lean_mass",
        label: "Strength training output and lean muscle maintenance",
      },
      {
        value: "protein_intake_below_target",
        label: "Bridging daily protein intake targets",
      },
      {
        value: "bone_mineral_maintenance",
        label: "Long-term bone mineral matrix support",
      },
    ],
  },

  // Step 4: Lifestyle
  {
    key: "caffeine_tolerance",
    step_number: 4,
    step_key: "lifestyle",
    step_label: "Lifestyle",
    prompt: "How do you respond to caffeine?",
    question_type: "single_choice",
    display_order: 13,
    is_required: true,
    branching_rule: null,
    options: [
      {
        value: "none",
        label: "Avoid caffeine / feel jittery even on small amounts",
      },
      { value: "moderate", label: "Enjoy 1-2 cups before early afternoon" },
      { value: "regular", label: "Tolerate caffeine comfortably" },
    ],
  },
  {
    key: "daily_routine",
    step_number: 4,
    step_key: "lifestyle",
    step_label: "Lifestyle",
    prompt: "Which schedule sounds closest to your typical day?",
    question_type: "single_choice",
    display_order: 14,
    is_required: false,
    branching_rule: null,
    options: [
      { value: "desk_indoor", label: "Mostly indoor desk or screen work" },
      {
        value: "active_training",
        label: "Regular gym, running, or sport sessions",
      },
      { value: "shift_or_travel", label: "Rotating hours or frequent travel" },
      { value: "balanced", label: "Mixed indoor and outdoor routine" },
    ],
  },

  // Step 5: Safety
  {
    key: "pregnant_or_breastfeeding",
    step_number: 5,
    step_key: "safety",
    step_label: "Safety",
    prompt: "Are you currently pregnant, trying to conceive, or breastfeeding?",
    help_text:
      "Shown only when relevant so we automatically exclude restricted herbs or high-dose actives.",
    question_type: "boolean",
    display_order: 15,
    is_required: true,
    branching_rule: {
      requires_not_male: true,
      requires_reproductive_age: true,
    },
    options: [
      { value: "false", label: "No" },
      { value: "true", label: "Yes" },
    ],
  },
  {
    key: "medications",
    step_number: 5,
    step_key: "safety",
    step_label: "Safety",
    prompt: "Do you take any of these medication classes regularly?",
    help_text:
      "Checked against our clinical interaction database before building your plan.",
    question_type: "multi_choice",
    display_order: 16,
    is_required: true,
    branching_rule: null,
    options: [
      ...SAFETY_QUIZ_MEDICATION_OPTIONS.map((code) => ({
        value: code,
        label: MEDICATION_LABELS[code]?.label ?? code,
        description: MEDICATION_LABELS[code]?.description,
      })),
      { value: "none", label: "None of these" },
    ],
  },
  {
    key: "conditions",
    step_number: 5,
    step_key: "safety",
    step_label: "Safety",
    prompt: "Do any of these health considerations apply to you?",
    question_type: "multi_choice",
    display_order: 17,
    is_required: true,
    branching_rule: null,
    options: [
      { value: "caffeine_sensitive", label: "Sensitive to caffeine" },
      { value: "renal_impairment", label: "Kidney / renal impairment" },
      { value: "liver_impairment", label: "Liver condition" },
      {
        value: "upcoming_lab_tests",
        label: "Upcoming thyroid or blood diagnostic lab tests",
      },
      { value: "none", label: "None of these" },
    ],
  },
  {
    key: "allergies",
    step_number: 5,
    step_key: "safety",
    step_label: "Safety",
    prompt: "Any ingredient sensitivities or allergies?",
    question_type: "multi_choice",
    display_order: 18,
    is_required: true,
    branching_rule: null,
    options: [
      { value: "fish_allergy", label: "Fish or marine oil allergy" },
      { value: "dairy_allergy", label: "Dairy / whey allergy" },
      { value: "none", label: "No known allergies" },
    ],
  },

  // Step 6: Preferences
  {
    key: "preferred_format",
    step_number: 6,
    step_key: "preferences",
    step_label: "Preferences",
    prompt: "Do you prefer a specific supplement format?",
    question_type: "single_choice",
    display_order: 19,
    is_required: false,
    branching_rule: null,
    options: [
      { value: "capsule", label: "Capsules / softgels" },
      { value: "powder", label: "Mixable powders" },
      { value: "gummy", label: "Gummies" },
      { value: "topical", label: "Include topical skin/scalp formulas" },
      { value: "no_preference", label: "No preference (best fit)" },
    ],
  },
  {
    key: "monthly_budget",
    step_number: 6,
    step_key: "preferences",
    step_label: "Preferences",
    prompt: "What monthly routine scope fits best right now?",
    question_type: "single_choice",
    display_order: 20,
    is_required: false,
    branching_rule: null,
    options: [
      {
        value: "essential_under_30",
        label: "Essential core (~2 targeted staples)",
      },
      {
        value: "balanced_40_80",
        label: "Balanced plan (3 complementary staples)",
      },
      {
        value: "comprehensive_80_plus",
        label: "Comprehensive plan (up to 4 formulas)",
      },
    ],
  },
]

/**
 * Idempotently seeds the active Quiz version, 6-step Questions/Options, and all 80 RecommendationRule records.
 */
export async function seedQuizCatalogAndRules(
  container: MedusaContainer
): Promise<{
  quiz_id: string
  question_count: number
  option_count: number
  rule_count: number
}> {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const quizService = container.resolve<QuizModuleService>(QUIZ_MODULE)

  const existingQuizzes = await quizService.listQuizzes(
    { slug: DEFAULT_QUIZ_SLUG, version: DEFAULT_QUIZ_VERSION },
    { take: 1 }
  )

  let quiz = existingQuizzes[0]
  if (!quiz) {
    quiz = await quizService.createQuizzes({
      slug: DEFAULT_QUIZ_SLUG,
      version: DEFAULT_QUIZ_VERSION,
      title: "Find my plan",
      description:
        "Evidence-led 6-step assessment with clinical safety screening and 2-4 product regimen matching.",
      is_active: true,
      steps_config: QUIZ_STEPS_CONFIG as unknown as Record<string, unknown>,
    })
  } else {
    quiz = await quizService.updateQuizzes({
      id: quiz.id,
      is_active: true,
      steps_config: QUIZ_STEPS_CONFIG as unknown as Record<string, unknown>,
    })
  }

  let questionCount = 0
  let optionCount = 0

  for (const qSeed of DEFAULT_QUIZ_QUESTIONS) {
    const existingQuestions = await quizService.listQuestions(
      { quiz_id: quiz.id, key: qSeed.key },
      { take: 1 }
    )
    const questionPayload = {
      quiz_id: quiz.id,
      key: qSeed.key,
      step_number: qSeed.step_number,
      step_key: qSeed.step_key,
      step_label: qSeed.step_label,
      prompt: qSeed.prompt,
      help_text: qSeed.help_text ?? null,
      question_type: qSeed.question_type,
      display_order: qSeed.display_order,
      is_required: qSeed.is_required,
      branching_rule:
        (qSeed.branching_rule as Record<string, unknown> | null) ?? null,
    }

    const question = existingQuestions[0]
      ? await quizService.updateQuestions({
          id: existingQuestions[0].id,
          ...questionPayload,
        })
      : await quizService.createQuestions(questionPayload)

    questionCount += 1

    for (let idx = 0; idx < qSeed.options.length; idx++) {
      const optSeed = qSeed.options[idx]
      const existingOpts = await quizService.listOptions(
        { question_id: question.id, value: optSeed.value },
        { take: 1 }
      )
      const optPayload = {
        question_id: question.id,
        value: optSeed.value,
        label: optSeed.label,
        description: optSeed.description ?? null,
        display_order: idx + 1,
        branching_tag: optSeed.branching_tag ?? null,
      }

      if (existingOpts[0]) {
        await quizService.updateOptions({
          id: existingOpts[0].id,
          ...optPayload,
        })
      } else {
        await quizService.createOptions(optPayload)
      }
      optionCount += 1
    }
  }

  let ruleCount = 0
  for (const rSeed of RECOMMENDATION_RULES_DATA) {
    const existingRules = await quizService.listRecommendationRules(
      { code: rSeed.code },
      { take: 1 }
    )
    const rulePayload = {
      code: rSeed.code,
      condition_type: rSeed.condition_type,
      condition_key: rSeed.condition_key,
      condition_value: rSeed.condition_value,
      product_sku: rSeed.product_sku,
      weight: rSeed.weight,
      plain_reason_template: rSeed.plain_reason_template,
      is_active: true,
    }

    if (existingRules[0]) {
      await quizService.updateRecommendationRules({
        id: existingRules[0].id,
        ...rulePayload,
      })
    } else {
      await quizService.createRecommendationRules(rulePayload)
    }
    ruleCount += 1
  }

  logger.info(
    `Seeded Quiz "${quiz.slug}" v${quiz.version} (${questionCount} questions, ${optionCount} options, ${ruleCount} recommendation rules).`
  )

  return {
    quiz_id: quiz.id,
    question_count: questionCount,
    option_count: optionCount,
    rule_count: ruleCount,
  }
}
