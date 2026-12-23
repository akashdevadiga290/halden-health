import { z } from "@medusajs/framework/zod"

const SafetyProductRefSchema = z.union([
  z.string().min(1),
  z.object({
    product_id: z.string().min(1).optional(),
    id: z.string().min(1).optional(),
    handle: z.string().min(1).optional(),
    title: z.string().min(1).optional(),
    ingredient_slugs: z.array(z.string().min(1)).optional(),
    safety_tags: z.array(z.string().min(1)).optional(),
  }),
])

export const StoreSafetyCheckSchema = z.object({
  products: z.array(SafetyProductRefSchema).max(50).optional(),
  product_ids: z.array(z.string().min(1)).max(50).optional(),
  medications: z.array(z.string().min(1)).max(50).optional(),
  conditions: z.array(z.string().min(1)).max(50).optional(),
  allergies: z.array(z.string().min(1)).max(50).optional(),
  diet: z.string().min(1).nullable().optional(),
  pregnant_or_breastfeeding: z.boolean().optional(),
  under_18: z.boolean().optional(),
  age: z.number().int().min(0).max(120).nullable().optional(),
})
