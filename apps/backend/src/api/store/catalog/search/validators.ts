import { z } from "@medusajs/framework/zod"

/**
 * Query validator for Meilisearch instant catalog search across products, ingredients, and goals.
 */
export const StoreCatalogSearchQuerySchema = z.object({
  q: z.string().default(""),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  goal: z.string().trim().min(1).optional(),
  grade: z.enum(["A", "B", "C", "UNGRADED"]).optional(),
  format: z.string().trim().min(1).optional(),
  diet_tag: z.string().trim().min(1).optional(),
  currency: z.enum(["usd", "gbp", "inr"]).default("usd"),
  max_price: z.coerce.number().nonnegative().optional(),
})

export type StoreCatalogSearchQuery = z.infer<
  typeof StoreCatalogSearchQuerySchema
>
