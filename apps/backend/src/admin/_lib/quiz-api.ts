export type AdminQuizOption = {
  id: string
  question_id?: string
  value: string
  label: string
  description: string | null
  display_order: number
  branching_tag: string | null
}

export type AdminQuizBranchingRule = {
  requires_goal_selected?: string
  requires_not_male?: boolean
  requires_reproductive_age?: boolean
}

export type AdminQuizQuestion = {
  id: string
  quiz_id: string
  key: string
  step_number: number
  step_key: string
  step_label: string
  prompt: string
  help_text: string | null
  question_type:
    | "single_choice"
    | "multi_choice"
    | "ranked_goals"
    | "boolean"
    | "text"
    | "number"
  display_order: number
  is_required: boolean
  branching_rule: AdminQuizBranchingRule | null
  options: AdminQuizOption[]
}

export type AdminQuizVersion = {
  id: string
  slug: string
  version: number
  title: string
  description: string | null
  is_active: boolean
}

export type AdminQuizOverview = {
  selected_quiz: AdminQuizVersion | null
  quizzes: AdminQuizVersion[]
  questions: AdminQuizQuestion[]
  stats: {
    questions_count: number
    rules_count: number
    encrypted_responses_count: number
    regimens_count: number
    consent_records_count: number
  }
}

export type AdminRecommendationRule = {
  id: string
  code: string
  condition_type:
    | "goal_selected"
    | "goal_deep_dive"
    | "format_preference"
    | "diet_preference"
    | "budget_tier"
    | "lifestyle"
  condition_key: string
  condition_value: string
  product_sku: string
  weight: number
  plain_reason_template: string
  is_active: boolean
}

export type AdminRecommendationRulesPage = {
  rules: AdminRecommendationRule[]
  count: number
  limit: number
  offset: number
}

/**
 * Helper to call Admin Quiz API routes using Medusa Admin session cookies and JSON payloads.
 */
export async function adminQuizFetch<T>(
  path: string,
  init?: { method?: "GET" | "POST" | "DELETE"; body?: unknown }
): Promise<T> {
  const response = await fetch(path, {
    method: init?.method ?? "GET",
    credentials: "include",
    headers: {
      "content-type": "application/json",
    },
    ...(init?.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
  })

  if (!response.ok) {
    const errText = await response.text().catch(() => "")
    throw new Error(errText || `Request failed with HTTP ${response.status}`)
  }

  return (await response.json()) as T
}
