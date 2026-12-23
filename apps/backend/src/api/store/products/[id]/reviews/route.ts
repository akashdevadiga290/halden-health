import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import {
  REVIEW_MODULE,
  computeProductReviewStats,
  getAllowedReviewTagsForGoal,
  readThroughReviewStatsCache,
} from "../../../../../modules/review"
import type ReviewModuleService from "../../../../../modules/review/service"
import {
  StoreListProductReviewsQuerySchema,
  toPublicReviewPayload,
  type StoreListProductReviewsQuery,
} from "../../../reviews/validators"

/**
 * Resolves a product by ID or handle (excluding deleted products so deleted products hide store reviews).
 */
async function resolveActiveProduct(req: MedusaRequest, idOrHandle: string) {
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const isHandle = !idOrHandle.startsWith("prod_")
  const { data } = await query.graph({
    entity: "product",
    fields: ["id", "handle", "title", "deleted_at", "metadata"],
    filters: isHandle ? { handle: idOrHandle } : { id: idOrHandle },
  })
  const product = data?.[0] as
    | {
        id: string
        handle?: string
        deleted_at?: string | Date | null
        metadata?: Record<string, unknown> | null
      }
    | undefined

  if (!product || product.deleted_at) {
    return null
  }
  return product
}

/**
 * Returns published reviews (sorted by helpful, recent, or rating) alongside cached
 * 10-minute aggregate stats and allowed review tags for a product.
 * @oas [get] /store/products/{id}/reviews
 * operationId: GetStoreProductReviews
 * summary: List verified product reviews and aggregate statistics
 * tags:
 *   - Store Reviews
 */
export async function GET(
  req: MedusaRequest<unknown, StoreListProductReviewsQuery>,
  res: MedusaResponse
) {
  const query =
    req.validatedQuery ??
    StoreListProductReviewsQuerySchema.parse(req.query ?? {})

  const product = await resolveActiveProduct(req, req.params.id)
  if (!product) {
    res.json({
      reviews: [],
      count: 0,
      limit: query.limit,
      offset: query.offset,
      stats: {
        average_rating: 0,
        review_count: 0,
        breakdown: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
        mentioned_tags: [],
      },
      allowed_tags: getAllowedReviewTagsForGoal(null),
    })
    return
  }

  const reviewService = req.scope.resolve<ReviewModuleService>(REVIEW_MODULE)
  const goalSlug =
    typeof product.metadata?.primary_goal === "string"
      ? product.metadata.primary_goal
      : null

  const { stats } = await readThroughReviewStatsCache(
    req.scope,
    product.id,
    async () => {
      const allPublished = await reviewService.listReviews(
        { product_id: product.id, status: "published" },
        { select: ["id", "rating", "tags", "status", "deleted_at"], take: 2000 }
      )
      return computeProductReviewStats(allPublished)
    }
  )

  const orderSpec: Record<string, "ASC" | "DESC"> =
    query.sort === "recent"
      ? { reviewed_at: "DESC", created_at: "DESC" }
      : query.sort === "rating"
        ? { rating: "DESC", helpful_count: "DESC" }
        : { helpful_count: "DESC", reviewed_at: "DESC" }

  const filters: Record<string, unknown> = {
    product_id: product.id,
    status: "published",
  }
  if (typeof query.rating === "number") {
    filters.rating = query.rating
  }

  const [rows, totalCount] = await reviewService.listAndCountReviews(filters, {
    relations: ["images"],
    order: orderSpec,
    take: query.limit,
    skip: query.offset,
  })

  res.json({
    reviews: rows.map((row) => toPublicReviewPayload(row)),
    count: totalCount,
    limit: query.limit,
    offset: query.offset,
    stats,
    allowed_tags: getAllowedReviewTagsForGoal(goalSlug),
  })
}
