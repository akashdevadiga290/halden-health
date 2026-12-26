import { z } from "@medusajs/framework/zod"

/**
 * Query validator for listing integration logs in Medusa Admin.
 */
export const AdminIntegrationsListQuerySchema = z.object({
  provider: z.string().trim().min(1).optional(),
  status: z.enum(["success", "failed", "skipped"]).optional(),
  product_id: z.string().trim().min(1).optional(),
  probe: z
    .preprocess((val) => val === true || val === "true", z.boolean())
    .optional()
    .default(false),
  limit: z.coerce.number().int().min(1).max(50).default(25),
  offset: z.coerce.number().int().min(0).default(0),
})

/**
 * Body validator for manually triggering a full backfill or targeted product sync to Sanity.
 */
export const SyncSanityProductsSchema = z.object({
  product_ids: z.array(z.string().min(1)).optional(),
})

/**
 * Body validator for enabling or disabling a payment provider globally across all regions.
 */
export const TogglePaymentProviderSchema = z.object({
  provider: z.enum(["stripe", "paypal", "razorpay"]),
  enabled: z.boolean(),
})

export type AdminIntegrationsListQuery = z.infer<
  typeof AdminIntegrationsListQuerySchema
>

export type SyncSanityProductsBody = z.infer<typeof SyncSanityProductsSchema>

export type TogglePaymentProviderBody = z.infer<
  typeof TogglePaymentProviderSchema
>
