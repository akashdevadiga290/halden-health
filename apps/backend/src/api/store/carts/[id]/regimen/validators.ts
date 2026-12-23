import { z } from "@medusajs/framework/zod"

const AddRegimenItemOverrideSchema = z.object({
  sku: z.string().min(1).optional(),
  product_id: z.string().min(1).optional(),
  variant_id: z.string().min(1).optional(),
  quantity: z.coerce.number().int().min(1).max(12).optional(),
  pack_size: z.enum(["base", "90"]).optional(),
})

export const StoreAddRegimenToCartSchema = z
  .object({
    regimen_id: z.string().min(1).optional(),
    response_id: z.string().min(1).optional(),
    anonymous_id: z.string().min(1).max(128).nullable().optional(),
    token: z.string().min(1).nullable().optional(),
    billing_plan: z.enum(["monthly", "prepaid_3m"]).default("monthly"),
    cadence_days: z.coerce
      .number()
      .int()
      .refine((v) => v === 30 || v === 60 || v === 90, {
        message: "cadence_days must be 30, 60, or 90",
      })
      .default(30),
    force_is_new_subscriber: z.boolean().optional(),
    items_override: z.array(AddRegimenItemOverrideSchema).max(10).optional(),
  })
  .refine((data) => Boolean(data.regimen_id || data.response_id), {
    message: "Either regimen_id or response_id is required.",
  })
