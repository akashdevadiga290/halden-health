import { z } from "@medusajs/framework/zod"

/**
 * Query validator for listing and filtering reviews in Medusa Admin.
 */
export const AdminListReviewsQuerySchema = z.object({
  status: z.enum(["published", "draft", "deleted"]).optional(),
  product_id: z.string().trim().min(1).optional(),
  rating: z.coerce.number().int().min(1).max(5).optional(),
  source: z.enum(["pdp", "email"]).optional(),
  date_from: z.string().trim().min(1).optional(),
  date_to: z.string().trim().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
})

export type AdminListReviewsQuery = z.infer<typeof AdminListReviewsQuerySchema>

/**
 * Body validator for moderating one review (status, tags, staff reply, or single image removal).
 */
export const AdminUpdateReviewSchema = z.object({
  status: z.enum(["published", "draft"]).optional(),
  tags: z.array(z.string().trim().min(1)).max(8).optional(),
  reply: z.string().max(1500).nullable().optional(),
  remove_image_id: z.string().trim().min(1).optional(),
})

export type AdminUpdateReviewBody = z.infer<typeof AdminUpdateReviewSchema>

/**
 * Body validator for bulk moderation actions (`publish`, `draft`, `delete`, `restore`).
 */
export const AdminBulkReviewActionSchema = z.object({
  ids: z.array(z.string().trim().min(1)).min(1).max(100),
  action: z.enum(["publish", "draft", "delete", "restore"]),
})

export type AdminBulkReviewActionBody = z.infer<
  typeof AdminBulkReviewActionSchema
>
