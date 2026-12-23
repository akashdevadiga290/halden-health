import { z } from "@medusajs/framework/zod"

/**
 * Query validator for listing published product reviews and stats on the PDP.
 */
export const StoreListProductReviewsQuerySchema = z.object({
  sort: z.enum(["helpful", "recent", "rating"]).default("helpful"),
  rating: z.coerce.number().int().min(1).max(5).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  offset: z.coerce.number().int().min(0).default(0),
})

export type StoreListProductReviewsQuery = z.infer<
  typeof StoreListProductReviewsQuerySchema
>

/**
 * Body validator for verifying buyer eligibility from a PDP "Write a review" form.
 */
export const StoreVerifyReviewSchema = z.object({
  order_id: z.string().trim().min(1, "Order ID is required."),
  email: z.string().trim().email("Enter a valid email address."),
  product_id: z.string().trim().min(1, "Product ID is required."),
})

export type StoreVerifyReviewBody = z.infer<typeof StoreVerifyReviewSchema>

/**
 * Body validator for creating a verified product review (via PDP or email session token).
 */
export const StoreCreateReviewSchema = z.object({
  session_token: z.string().trim().min(1, "Review verification token is required."),
  product_id: z.string().trim().min(1),
  rating: z.coerce.number().int().min(1).max(5),
  title: z.string().trim().min(1).max(80),
  body: z.string().trim().min(20).max(2000),
  tags: z.array(z.string().trim().min(1)).max(5).default([]),
  image_ids: z.array(z.string().trim().min(1)).max(4).default([]),
  images: z
    .array(
      z.object({
        file_id: z.string().trim().min(1),
        url: z.string().trim().min(1),
      })
    )
    .max(4)
    .optional(),
})

export type StoreCreateReviewBody = z.infer<typeof StoreCreateReviewSchema>

/**
 * Sanitizes a Review entity into the public storefront shape, stripping PII
 * (`email`, `order_id`, `customer_id`).
 */
export function toPublicReviewPayload(review: {
  id: string
  product_id: string
  display_name: string
  rating: number
  title: string
  body: string
  tags?: unknown
  helpful_count: number
  reply?: string | null
  reply_updated_at?: Date | string | null
  subscribed_months?: number | null
  is_demo_data?: boolean
  reviewed_at?: Date | string | null
  created_at?: Date | string | null
  images?: Array<{
    id: string
    url: string
    sort: number
  }> | null
}) {
  return {
    id: review.id,
    product_id: review.product_id,
    display_name: review.display_name,
    rating: review.rating,
    title: review.title,
    body: review.body,
    tags: Array.isArray(review.tags)
      ? review.tags.map((t) => String(t))
      : [],
    helpful_count: Number(review.helpful_count ?? 0),
    reply: review.reply ?? null,
    reply_updated_at: review.reply_updated_at ?? null,
    subscribed_months:
      typeof review.subscribed_months === "number"
        ? review.subscribed_months
        : null,
    verified_buyer: true,
    is_demo_data: Boolean(review.is_demo_data),
    reviewed_at: review.reviewed_at ?? review.created_at ?? null,
    images: (review.images ?? [])
      .slice()
      .sort((a, b) => a.sort - b.sort)
      .map((img) => ({
        id: img.id,
        url: img.url,
        sort: img.sort,
      })),
  }
}
