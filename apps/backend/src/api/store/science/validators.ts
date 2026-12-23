import { z } from "@medusajs/framework/zod"

/**
 * Query validator for `GET /store/science/ingredients` (max 50 items per page).
 */
export const StoreScienceIngredientsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(50),
  offset: z.coerce.number().int().min(0).default(0),
  q: z.string().trim().min(1).optional(),
  goal: z.string().trim().min(1).optional(),
  grade: z.enum(["A", "B", "C", "UNGRADED"]).optional(),
})

/**
 * Query validator for `GET /store/science/ingredients/:slug`.
 */
export const StoreScienceIngredientSlugQuerySchema = z.object({
  goal: z.string().trim().min(1).optional(),
  grade: z.enum(["A", "B", "C"]).optional(),
})

/**
 * Query validator for `GET /store/products/:id/formula`.
 */
export const StoreProductFormulaQuerySchema = z.object({})

/**
 * Query validator for `GET /store/goals` (max 50 items per page).
 */
export const StoreGoalsListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(50),
  offset: z.coerce.number().int().min(0).default(0),
  q: z.string().trim().min(1).optional(),
})

/**
 * Query validator for `GET /store/goals/:slug`.
 */
export const StoreGoalSlugQuerySchema = z.object({})

/**
 * Query validator for `GET /store/quality/:batch`.
 */
export const StoreQualityBatchQuerySchema = z.object({})

export type StoreScienceIngredientsQuery = z.infer<
  typeof StoreScienceIngredientsQuerySchema
>

export type StoreScienceIngredientSlugQuery = z.infer<
  typeof StoreScienceIngredientSlugQuerySchema
>

export type StoreGoalsListQuery = z.infer<typeof StoreGoalsListQuerySchema>

export type StoreEvidenceGradeValue = "A" | "B" | "C" | "UNGRADED"

export type StoreGoalRef = {
  id: string
  slug: string
  name: string
  tagline: string | null
}

export type StoreScienceGradeByGoal = {
  id: string
  grade: StoreEvidenceGradeValue
  summary: string
  typical_study_dose: number | null
  typical_study_unit: string | null
  goal: StoreGoalRef | null
}

export type StoreScienceStudySummary = {
  id: string
  title: string
  journal: string
  year: number
  participants: number
  weeks: number
  outcome: string
  grade: "A" | "B" | "C"
  is_demo_data: boolean
  goal: StoreGoalRef | null
}

export type StoreScienceSafetySummary = {
  upper_limit: string | null
  safety_notes: string | null
  allergens: string[]
  product_safety_tags?: string[]
}

export type StoreScienceIngredientProduct = {
  id: string
  title: string
  handle: string
  thumbnail: string | null
  sku: string | null
  format: string | null
  lead_grade: string | null
  amount_per_serving: number
  unit: string
  form_used: string | null
  study_dose: number | null
  study_dose_pct: number | null
  is_under_dosed: boolean
  is_lead: boolean
  goals: Array<{
    id: string
    slug: string
    name: string
  }>
}

export type StoreScienceIngredientSummary = {
  id: string
  slug: string
  name: string
  form: string
  why_form: string | null
  source: string
  description: string | null
  best_grade: StoreEvidenceGradeValue
  study_count: number
  grades_by_goal: StoreScienceGradeByGoal[]
  safety: StoreScienceSafetySummary
}

export type StoreScienceIngredientDetail = {
  id: string
  slug: string
  name: string
  form: string
  why_form: string | null
  source: string
  description: string | null
  best_grade: StoreEvidenceGradeValue
  grades_by_goal: StoreScienceGradeByGoal[]
  studies: StoreScienceStudySummary[]
  safety: StoreScienceSafetySummary
  products: StoreScienceIngredientProduct[]
}

export type StoreScienceIngredientsListResponse = {
  ingredients: StoreScienceIngredientSummary[]
  count: number
  limit: number
  offset: number
}

export type StoreScienceIngredientDetailResponse = {
  ingredient: StoreScienceIngredientDetail
}

export type StoreDoseStatus =
  | "under_dosed"
  | "at_or_above_study_dose"
  | "no_study_dose"

export type StoreProductFormulaLine = {
  id: string
  product_id: string
  amount_per_serving: number
  unit: string
  form_used: string | null
  study_dose: number | null
  study_dose_pct: number | null
  is_under_dosed: boolean
  dose_status: StoreDoseStatus
  is_lead: boolean
  display_order: number
  ingredient: {
    id: string
    slug: string
    name: string
    form: string
    why_form: string | null
    source: string
    description: string | null
    upper_limit: string | null
    safety_notes: string | null
    allergens: string[]
  } | null
  evidence_grades: Array<
    StoreScienceGradeByGoal & {
      is_product_goal: boolean
    }
  >
  studies: StoreScienceStudySummary[]
}

export type StoreProductFormulaResponse = {
  product_id: string
  product: {
    id: string
    title: string
    handle: string
    thumbnail: string | null
    sku: string | null
    format: string | null
    servings: number | null
    lead_grade: string | null
    benefit_claim: string | null
    how_to_take: string | null
    daily_timing: string | null
    safety_tags: string[]
    goals: StoreGoalRef[]
  }
  formula_lines: StoreProductFormulaLine[]
  has_under_dosed: boolean
  under_dosed_count: number
  latest_certificate: {
    id: string
    batch_code: string
    tested_at: string | Date
    is_demo_data: boolean
  } | null
}

export type StoreGoalSummary = {
  id: string
  slug: string
  name: string
  tagline: string | null
  explainer: string
  lifestyle_tips: string[]
  product_count: number
}

export type StoreGoalsListResponse = {
  goals: StoreGoalSummary[]
  count: number
  limit: number
  offset: number
}

export type StoreGoalEvidenceIngredient = {
  id: string
  grade: StoreEvidenceGradeValue
  summary: string
  typical_study_dose: number | null
  typical_study_unit: string | null
  ingredient: {
    id: string
    slug: string
    name: string
    form: string
    source: string
  } | null
}

export type StoreGoalProductSummary = {
  id: string
  title: string
  handle: string
  thumbnail: string | null
  sku: string | null
  format: string | null
  servings: number | null
  lead_grade: string | null
  benefit_claim: string | null
  safety_tags: string[]
}

export type StoreGoalDetail = {
  id: string
  slug: string
  name: string
  tagline: string | null
  explainer: string
  lifestyle_tips: string[]
  evidence_ingredients: StoreGoalEvidenceIngredient[]
  products: StoreGoalProductSummary[]
  studies: Array<{
    id: string
    title: string
    journal: string
    year: number
    participants: number
    weeks: number
    outcome: string
    grade: "A" | "B" | "C"
    is_demo_data: boolean
    ingredient: {
      id: string
      slug: string
      name: string
    } | null
  }>
}

export type StoreGoalDetailResponse = {
  goal: StoreGoalDetail
}

export type StoreQualityCertificateResponse = {
  certificate: {
    id: string
    batch_code: string
    product_id: string
    tested_at: string | Date
    test_results: Record<string, unknown>
    is_demo_data: boolean
    product: {
      id: string
      title: string
      handle: string
      thumbnail: string | null
      sku: string | null
      format: string | null
    } | null
    other_batches: Array<{
      id: string
      batch_code: string
      tested_at: string | Date
    }>
  }
}
