import { z } from "@medusajs/framework/zod"

export const AdminQuizOptionSchema = z.object({
  id: z.string().min(1).optional(),
  value: z.string().min(1).max(120),
  label: z.string().min(1).max(200),
  description: z.string().max(400).nullable().optional(),
  display_order: z.coerce.number().int().min(0).optional(),
  branching_tag: z.string().max(120).nullable().optional(),
})

export const AdminQuizBranchingRuleSchema = z
  .object({
    requires_goal_selected: z.string().min(1).optional(),
    requires_not_male: z.boolean().optional(),
    requires_reproductive_age: z.boolean().optional(),
  })
  .nullable()
  .optional()

export const AdminCreateQuizVersionSchema = z.object({
  slug: z.string().min(1).max(100).optional(),
  title: z.string().min(1).max(160),
  description: z.string().max(500).nullable().optional(),
  is_active: z.boolean().optional(),
  clone_from_quiz_id: z.string().min(1).nullable().optional(),
})

export const AdminUpdateQuizSchema = z.object({
  title: z.string().min(1).max(160).optional(),
  description: z.string().max(500).nullable().optional(),
  is_active: z.boolean().optional(),
})

export const AdminUpsertQuestionSchema = z.object({
  quiz_id: z.string().min(1),
  key: z.string().min(1).max(120),
  step_number: z.coerce.number().int().min(1).max(6),
  step_key: z.string().min(1).max(64).default("about_you"),
  step_label: z.string().min(1).max(100).optional(),
  prompt: z.string().min(1).max(500),
  help_text: z.string().max(500).nullable().optional(),
  question_type: z.enum([
    "single_choice",
    "multi_choice",
    "ranked_goals",
    "boolean",
    "text",
    "number",
  ]),
  display_order: z.coerce.number().int().min(0).default(1),
  is_required: z.boolean().default(true),
  branching_rule: AdminQuizBranchingRuleSchema,
  options: z.array(AdminQuizOptionSchema).max(50).optional(),
})

export const AdminListRulesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
  q: z.string().optional(),
  condition_type: z.string().optional(),
})

export const AdminUpsertRecommendationRuleSchema = z.object({
  code: z.string().min(1).max(40),
  condition_type: z.enum([
    "goal_selected",
    "goal_deep_dive",
    "format_preference",
    "diet_preference",
    "budget_tier",
    "lifestyle",
  ]),
  condition_key: z.string().min(1).max(120),
  condition_value: z.string().min(1).max(160),
  product_sku: z.string().min(1).max(40),
  weight: z.coerce.number().min(0).max(100),
  plain_reason_template: z.string().min(1).max(600),
  is_active: z.boolean().default(true),
})

export const AdminSupportQuizAccessQuerySchema = z.object({
  reason: z.string().min(3).max(400),
})
