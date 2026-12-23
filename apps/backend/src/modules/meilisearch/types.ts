export type MeiliResultType = "product" | "ingredient" | "goal"

export type MeiliIndexNames = {
  products: string
  ingredients: string
  goals: string
}

export type MeiliProductDoseItem = {
  ingredient_slug: string
  ingredient_name: string
  amount_per_serving: number
  unit: string
  form_used: string | null
  study_dose: number | null
  study_dose_pct: number | null
  is_under_dosed: boolean
  is_lead: boolean
  label: string
}

export type MeiliProductPriceCurrency = {
  currency_code: string
  one_time: number | null
  subscription: number | null
}

export type MeiliProductDocument = {
  id: string
  result_type: "product"
  name: string
  title: string
  handle: string
  sku: string | null
  thumbnail: string | null
  description: string | null
  status: string
  sales_channel_ids: string[]
  ingredients: string[]
  ingredient_slugs: string[]
  doses: MeiliProductDoseItem[]
  doses_summary: string
  lead_dose_summary: string | null
  has_under_dosed: boolean
  goals: string[]
  goal_slugs: string[]
  evidence_grade: "A" | "B" | "C" | "UNGRADED" | null
  format: string | null
  format_category: string | null
  servings: number | null
  diet_tags: string[]
  safety_tags: string[]
  price: {
    usd: MeiliProductPriceCurrency
    gbp: MeiliProductPriceCurrency
    inr: MeiliProductPriceCurrency
  }
  min_price_usd: number | null
  subscription_price_usd: number | null
  min_price_gbp: number | null
  subscription_price_gbp: number | null
  min_price_inr: number | null
  subscription_price_inr: number | null
  default_variant_id: string | null
  benefit_claim: string | null
  in_stock: boolean
}

export type MeiliIngredientDocument = {
  id: string
  result_type: "ingredient"
  slug: string
  name: string
  form: string
  source: string
  description: string | null
  upper_limit: string | null
  allergens: string[]
  goals: string[]
  goal_slugs: string[]
  evidence_grades: Array<{
    goal_slug: string
    goal_name: string
    grade: string
  }>
  best_grade: "A" | "B" | "C" | "UNGRADED"
  study_count: number
  product_count: number
}

export type MeiliGoalDocument = {
  id: string
  result_type: "goal"
  slug: string
  name: string
  tagline: string | null
  explainer: string
  lifestyle_tips: string[]
  ingredient_names: string[]
  product_count: number
}

export type MeiliSearchHitGroup<T> = {
  hits: T[]
  estimated_total_hits: number
  processing_time_ms: number
}

export type MeiliGroupedSearchResponse = {
  query: string
  processing_time_ms: number
  products: MeiliSearchHitGroup<MeiliProductDocument>
  ingredients: MeiliSearchHitGroup<MeiliIngredientDocument>
  goals: MeiliSearchHitGroup<MeiliGoalDocument>
}

export type ScienceChangedEventPayload = {
  entity:
    | "goal"
    | "ingredient"
    | "formula_line"
    | "evidence_grade"
    | "study"
    | "certificate"
    | "product_goals"
  action: "created" | "updated" | "deleted" | "linked"
  id?: string
  product_id?: string
  ingredient_id?: string
  goal_id?: string
}
