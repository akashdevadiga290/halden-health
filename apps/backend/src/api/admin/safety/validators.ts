import { z } from "@medusajs/framework/zod"

export const AdminListSafetyRulesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
  q: z.string().optional(),
  severity: z.enum(["exclude", "caution", "note"]).optional(),
})

export const AdminUpsertSafetyRuleSchema = z.object({
  code: z.string().min(1).max(40),
  ingredient_slug: z.string().min(1).max(120),
  trigger_type: z.enum([
    "medication",
    "condition",
    "life_stage",
    "sensitivity",
    "diet_or_allergen",
  ]),
  trigger_code: z.string().min(1).max(120),
  severity: z.enum(["exclude", "caution", "note"]),
  headline: z.string().min(1).max(240),
  plain_reason: z.string().min(1).max(600),
  guidance: z.string().min(1).max(600),
  is_active: z.boolean().default(true),
})
