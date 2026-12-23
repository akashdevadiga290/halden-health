export type HaldenAdminRole = "super_admin" | "support_agent" | "science_editor"

export type AdminPermissionsPayload = {
  actor_id: string | null
  role: HaldenAdminRole
  rbac_module_active: boolean
  permissions: {
    role: HaldenAdminRole
    rbac_module_active: boolean
    can_view_subscriptions: boolean
    can_act_on_subscriptions: boolean
    can_view_quiz_responses: boolean
    can_edit_quiz_config: boolean
    can_edit_science_and_safety: boolean
    can_export_audit_logs: boolean
    can_manage_roles: boolean
  }
}

export type AdminSubscriptionItem = {
  id: string
  product_id: string
  variant_id: string
  title: string
  sku: string | null
  quantity: number
  price_rule: Record<string, unknown> | null
}

export type AdminSubscriptionEvent = {
  id: string
  event_type: string
  actor_type: string
  actor_id: string | null
  occurred_at: string
  payload: Record<string, unknown> | null
}

export type AdminSubscriptionRecord = {
  id: string
  customer_id: string
  region_id: string
  currency_code: string
  status: string
  cadence_days: number
  next_renewal_at: string
  payment_provider: string
  saved_payment_method_token: string | null
  prepaid_until: string | null
  pause_until: string | null
  skipped_until: string | null
  retry_count: number
  cancel_reason: string | null
  metadata: Record<string, unknown> | null
  created_at?: string
  items: AdminSubscriptionItem[]
  events: AdminSubscriptionEvent[]
}

export type AdminQuizResponseSummary = {
  id: string
  quiz_id: string
  quiz_version: number
  customer_id: string | null
  anonymous_id: string | null
  consent_id: string
  status: string
  current_step: number
  completed_at: string | null
  created_at: string | null
}

export type AdminSupportQuizAccessPayload = {
  response_id: string
  customer_id: string | null
  quiz_version: number
  status: string
  accessed_at: string
  reason: string
  answers: Record<string, unknown>
  regimen: {
    id: string
    headline_summary: string
    items: Array<{
      sku: string
      title: string
      daily_timing: string
      format: string
      reasons: string[]
      matched_rules: string[]
      safety_cautions?: Array<{ headline: string; reason: string }>
    }>
    removed_for_safety: Array<{
      sku: string
      title: string
      reasons: string[]
    }>
    safety_notices: string[]
  } | null
}

export type AdminSafetyRule = {
  id: string
  code: string
  ingredient_slug: string
  trigger_type:
    | "medication"
    | "condition"
    | "life_stage"
    | "sensitivity"
    | "diet_or_allergen"
  trigger_code: string
  severity: "exclude" | "caution" | "note"
  headline: string
  plain_reason: string
  guidance: string
  is_active: boolean
}

export type AdminRbacUserRow = {
  id: string
  email: string
  first_name: string | null
  last_name: string | null
  role: HaldenAdminRole
  raw_role: string | null
}

export type AdminRbacUsersPayload = {
  current_user_id?: string | null
  rbac_module_active: boolean
  available_roles: HaldenAdminRole[]
  users: AdminRbacUserRow[]
}

/**
 * Shared fetch wrapper for Admin Extension routes sending session cookies and JSON payloads.
 */
export async function adminExtFetch<T>(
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
