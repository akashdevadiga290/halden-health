import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { REVIEW_MODULE } from "../../../modules/review"
import type ReviewModuleService from "../../../modules/review/service"
import {
  AdminListReviewsQuerySchema,
  type AdminListReviewsQuery,
} from "./validators"

/**
 * Lists reviews in Medusa Admin with filters for status (including soft-deleted),
 * product, rating, source, and date range, enriched with product titles.
 */
export async function GET(
  req: MedusaRequest<unknown, AdminListReviewsQuery>,
  res: MedusaResponse
) {
  const queryParams =
    req.validatedQuery ?? AdminListReviewsQuerySchema.parse(req.query ?? {})
  const reviewService = req.scope.resolve<ReviewModuleService>(REVIEW_MODULE)
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)

  const filters: Record<string, unknown> = {}
  if (queryParams.product_id) {
    filters.product_id = queryParams.product_id
  }
  if (typeof queryParams.rating === "number") {
    filters.rating = queryParams.rating
  }
  if (queryParams.source) {
    filters.source = queryParams.source
  }
  if (queryParams.status === "published" || queryParams.status === "draft") {
    filters.status = queryParams.status
  }

  const reviewedAtFilter: Record<string, Date> = {}
  if (queryParams.date_from) {
    const parsedFrom = new Date(queryParams.date_from)
    if (!Number.isNaN(parsedFrom.getTime())) {
      reviewedAtFilter.$gte = parsedFrom
    }
  }
  if (queryParams.date_to) {
    const parsedTo = new Date(queryParams.date_to)
    if (!Number.isNaN(parsedTo.getTime())) {
      parsedTo.setHours(23, 59, 59, 999)
      reviewedAtFilter.$lte = parsedTo
    }
  }
  if (Object.keys(reviewedAtFilter).length > 0) {
    filters.reviewed_at = reviewedAtFilter
  }

  if (queryParams.status === "deleted") {
    filters.deleted_at = { $ne: null }
  }

  const [rows, count] = await reviewService.listAndCountReviews(filters, {
    relations: ["images"],
    withDeleted: queryParams.status === "deleted",
    order: { reviewed_at: "DESC", created_at: "DESC" },
    take: queryParams.limit,
    skip: queryParams.offset,
  })

  const productIds = Array.from(new Set(rows.map((r) => r.product_id)))
  const productById = new Map<string, { title: string; handle: string }>()
  if (productIds.length > 0) {
    const { data: products } = await query.graph({
      entity: "product",
      fields: ["id", "title", "handle"],
      filters: { id: productIds },
    })
    for (const p of products as Array<{
      id: string
      title?: string
      handle?: string
    }>) {
      productById.set(p.id, {
        title: p.title ?? p.id,
        handle: p.handle ?? "",
      })
    }
  }

  const enriched = rows.map((row) => {
    const prod = productById.get(row.product_id)
    return {
      ...row,
      product_title: prod?.title ?? row.product_id,
      product_handle: prod?.handle ?? null,
    }
  })

  res.json({
    reviews: enriched,
    count,
    limit: queryParams.limit,
    offset: queryParams.offset,
  })
}
