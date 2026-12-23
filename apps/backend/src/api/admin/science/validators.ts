import { z } from "@medusajs/framework/zod"

/**
 * Shared pagination and filter query schema for Admin Science list endpoints (max 50 items).
 */
export const ScienceListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(50),
  offset: z.coerce.number().int().min(0).default(0),
  q: z.string().optional(),
  product_id: z.string().optional(),
  ingredient_id: z.string().optional(),
  goal_id: z.string().optional(),
})

export const CreateGoalSchema = z.object({
  slug: z.string().min(1),
  name: z.string().min(1),
  tagline: z.string().nullable().optional(),
  explainer: z.string().min(1),
  lifestyle_tips: z.array(z.string()).optional(),
})

export const UpdateGoalSchema = CreateGoalSchema.partial()

export const CreateIngredientSchema = z.object({
  slug: z.string().min(1),
  name: z.string().min(1),
  form: z.string().min(1),
  why_form: z.string().nullable().optional(),
  source: z.string().min(1),
  description: z.string().nullable().optional(),
  upper_limit: z.string().nullable().optional(),
  safety_notes: z.string().nullable().optional(),
  allergens: z.array(z.string()).optional(),
})

export const UpdateIngredientSchema = CreateIngredientSchema.partial()

export const CreateFormulaLineSchema = z.object({
  product_id: z.string().min(1),
  ingredient_id: z.string().min(1),
  amount_per_serving: z.coerce.number().positive(),
  unit: z.string().min(1),
  form_used: z.string().nullable().optional(),
  study_dose: z.coerce.number().positive().nullable().optional(),
  is_lead: z.boolean().optional(),
  display_order: z.coerce.number().int().min(0).optional(),
})

export const UpdateFormulaLineSchema = CreateFormulaLineSchema.omit({
  product_id: true,
}).partial()

export const CreateEvidenceGradeSchema = z.object({
  ingredient_id: z.string().min(1),
  goal_id: z.string().min(1),
  grade: z.enum(["A", "B", "C", "UNGRADED"]),
  summary: z.string().min(1),
  typical_study_dose: z.coerce.number().positive().nullable().optional(),
  typical_study_unit: z.string().nullable().optional(),
})

export const UpdateEvidenceGradeSchema = CreateEvidenceGradeSchema.partial()

export const CreateStudySchema = z.object({
  ingredient_id: z.string().min(1),
  goal_id: z.string().min(1),
  title: z.string().min(1),
  journal: z.string().min(1),
  year: z.coerce.number().int().min(1990).max(2030),
  participants: z.coerce.number().int().min(1),
  weeks: z.coerce.number().int().min(1),
  outcome: z.string().min(1),
  grade: z.enum(["A", "B", "C"]),
  is_demo_data: z.boolean().optional(),
})

export const UpdateStudySchema = CreateStudySchema.partial()

const CertificateMetricSchema = z.union([
  z.string().min(1),
  z.object({ status: z.string().min(1) }).passthrough(),
])

export const CertificateResultsSchema = z.object({
  purity_percent: z.coerce.number().min(0).max(100),
  heavy_metals: CertificateMetricSchema,
  microbes: CertificateMetricSchema,
  potency_percent_of_label: z.coerce.number().min(0).max(200),
  lab_name: z.string().min(1),
})

export const CreateCertificateSchema = z.object({
  batch_code: z.string().min(1),
  product_id: z.string().min(1),
  tested_at: z.string().min(1),
  test_results: CertificateResultsSchema,
  is_demo_data: z.boolean().optional(),
})

export const UpdateCertificateSchema = CreateCertificateSchema.omit({
  product_id: true,
}).partial()

export const SetProductGoalsSchema = z.object({
  goal_ids: z.array(z.string()),
})
