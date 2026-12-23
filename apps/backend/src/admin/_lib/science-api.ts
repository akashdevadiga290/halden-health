export type AdminGoal = {
  id: string
  slug: string
  name: string
  tagline: string | null
  explainer: string
  lifestyle_tips: string[]
}

export type AdminIngredient = {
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
}

export type AdminFormulaLine = {
  id: string
  product_id: string
  ingredient_id: string
  ingredient?: AdminIngredient
  amount_per_serving: number
  unit: string
  form_used: string | null
  study_dose: number | null
  is_lead: boolean
  display_order: number
  study_dose_pct: number | null
  is_under_dosed: boolean
}

export type AdminEvidenceGrade = {
  id: string
  ingredient_id: string
  goal_id: string
  ingredient?: AdminIngredient
  goal?: AdminGoal
  grade: "A" | "B" | "C" | "UNGRADED"
  summary: string
  typical_study_dose: number | null
  typical_study_unit: string | null
}

export type AdminStudy = {
  id: string
  ingredient_id: string
  goal_id: string
  ingredient?: AdminIngredient
  goal?: AdminGoal
  title: string
  journal: string
  year: number
  participants: number
  weeks: number
  outcome: string
  grade: "A" | "B" | "C"
  is_demo_data: boolean
}

export type CertificateMetricValue =
  | string
  | {
      status?: string
      [key: string]: unknown
    }
  | null
  | undefined

export type AdminCertificate = {
  id: string
  batch_code: string
  product_id: string
  tested_at: string
  test_results: {
    purity_percent: number
    heavy_metals: CertificateMetricValue
    microbes: CertificateMetricValue
    potency_percent_of_label: number
    lab_name: string
    method_reference?: string
    allergen_screen?: string
  }
  is_demo_data: boolean
}

/**
 * Formats a certificate test result metric (either a plain status string or a structured
 * assay object containing `status`) into a safe display string for React rendering.
 */
export function formatCertificateMetric(
  value: CertificateMetricValue
): string {
  if (typeof value === "string") {
    return value
  }
  if (value && typeof value === "object") {
    if (typeof value.status === "string" && value.status.trim()) {
      return value.status
    }
    return "Recorded"
  }
  return "-"
}

/**
 * Helper to call Admin Science API routes using session cookies and JSON payloads.
 */
export async function adminScienceFetch<T>(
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

/**
 * Fetches every page of a paginated Admin Science list endpoint in 50-item batches
 * so selector dropdowns always contain all records (e.g., all 60 ingredients).
 */
export async function fetchAllSciencePages<T>(
  basePath: string,
  listKey: string
): Promise<T[]> {
  const pageSize = 50
  const items: T[] = []
  let offset = 0
  let total = Infinity

  while (offset < total) {
    const separator = basePath.includes("?") ? "&" : "?"
    const res = await adminScienceFetch<
      { count: number } & Record<string, T[] | number>
    >(`${basePath}${separator}limit=${pageSize}&offset=${offset}`)
    const pageItems = (res[listKey] as T[] | undefined) ?? []
    items.push(...pageItems)
    total = typeof res.count === "number" ? res.count : items.length
    if (pageItems.length < pageSize) {
      break
    }
    offset += pageSize
  }

  return items
}
