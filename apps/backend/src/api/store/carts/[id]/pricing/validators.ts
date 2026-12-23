import { z } from "@medusajs/framework/zod"

export const UpdateCartPricingOptionsSchema = z.object({
  billing_plan: z.enum(["monthly", "prepaid_3m"]).optional(),
  is_quiz_regimen: z.boolean().optional(),
  force_is_new_subscriber: z.boolean().optional(),
  line_updates: z
    .array(
      z.object({
        item_id: z.string().min(1),
        purchase_type: z.enum(["subscription", "one_time"]).optional(),
        billing_plan: z.enum(["monthly", "prepaid_3m"]).optional(),
        cadence_days: z.coerce.number().int().min(7).max(365).optional(),
      })
    )
    .optional(),
})
