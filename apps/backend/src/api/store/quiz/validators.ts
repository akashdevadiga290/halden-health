import { z } from "@medusajs/framework/zod"

export const StoreGetCurrentQuizQuerySchema = z.object({
  age_range: z.string().min(1).optional(),
  sex: z.string().min(1).optional(),
  diet: z.string().min(1).optional(),
  goals: z.string().optional(),
})

export const StoreQuizConsentSchema = z.object({
  accepted: z.boolean(),
  purpose: z.string().min(1).max(120).optional(),
  version: z.string().min(1).max(64).optional(),
  given_at: z.string().optional(),
})

export const StoreSubmitQuizResponseSchema = z.object({
  response_id: z.string().min(1).nullable().optional(),
  quiz_id: z.string().min(1).nullable().optional(),
  anonymous_id: z.string().min(1).max(128).nullable().optional(),
  consent_id: z.string().min(1).nullable().optional(),
  consent: StoreQuizConsentSchema.nullable().optional(),
  current_step: z.number().int().min(1).max(6).optional(),
  answers: z.record(z.string(), z.unknown()).default({}),
  complete: z.boolean().optional(),
  save_and_resume: z.boolean().optional(),
  resume_email: z.string().email().nullable().optional(),
})

export const StoreGetQuizRegimenQuerySchema = z.object({
  anonymous_id: z.string().min(1).max(128).optional(),
  token: z.string().min(1).optional(),
})

export const StoreQuizSaveLinkSchema = z.object({
  email: z.string().email(),
  anonymous_id: z.string().min(1).max(128).nullable().optional(),
})

export const StoreLinkQuizResponsesSchema = z.object({
  anonymous_id: z.string().min(1).max(128),
})

export const StoreResumeQuizQuerySchema = z.object({
  token: z.string().min(1),
  anonymous_id: z.string().min(1).max(128).optional(),
})

const StoreRegimenItemPatchSchema = z.object({
  sku: z.string().min(1).optional(),
  product_id: z.string().min(1).optional(),
  variant_id: z.string().min(1).nullable().optional(),
  pack_size: z.enum(["base", "90"]).optional(),
  quantity: z.coerce.number().int().min(1).max(12).optional(),
  daily_timing: z
    .enum(["morning", "afternoon", "with-meals", "evening"])
    .optional(),
})

export const StoreEditQuizRegimenSchema = z.object({
  anonymous_id: z.string().min(1).max(128).nullable().optional(),
  token: z.string().min(1).nullable().optional(),
  name: z.string().min(1).max(120).nullable().optional(),
  remove_skus: z.array(z.string().min(1)).max(20).optional(),
  remove_product_ids: z.array(z.string().min(1)).max(20).optional(),
  add_skus: z.array(z.string().min(1)).max(20).optional(),
  add_product_ids: z.array(z.string().min(1)).max(20).optional(),
  item_updates: z.array(StoreRegimenItemPatchSchema).max(20).optional(),
})

export const StoreSaveRegimenSchema = z.object({
  anonymous_id: z.string().min(1).max(128).nullable().optional(),
  name: z.string().min(1).max(120).nullable().optional(),
})

export const StoreQuizEmailPlanSchema = z.object({
  email: z.string().trim().email(),
  anonymous_id: z.string().min(1).max(128).nullable().optional(),
})
