import { getBackendUrl } from "@/lib/medusa"

export type StorePublicReviewImage = {
  id: string
  url: string
  sort: number
}

export type StorePublicReview = {
  id: string
  product_id: string
  display_name: string
  rating: number
  title: string
  body: string
  tags: string[]
  helpful_count: number
  reply: string | null
  reply_updated_at: string | null
  subscribed_months: number | null
  verified_buyer: boolean
  is_demo_data: boolean
  reviewed_at: string | null
  images: StorePublicReviewImage[]
}

export type StoreReviewStats = {
  average_rating: number
  review_count: number
  breakdown: { 5: number; 4: number; 3: number; 2: number; 1: number }
  mentioned_tags: Array<{ tag: string; count: number }>
}

export type StoreProductReviewsPayload = {
  reviews: StorePublicReview[]
  count: number
  limit: number
  offset: number
  stats: StoreReviewStats
  allowed_tags: string[]
}

export type VerifiedEligibleItem = {
  product_id: string
  line_item_id: string
  title: string
  handle: string | null
  thumbnail: string | null
  goal_slug: string | null
  allowed_tags: string[]
  already_reviewed: boolean
}

export type VerifyReviewResponse = {
  session_token: string
  display_name_preview: string
  order: {
    display_id: number | null
    created_at: string | null
  }
  items: VerifiedEligibleItem[]
  all_reviewed?: boolean
}

export const EMPTY_REVIEW_STATS: StoreReviewStats = {
  average_rating: 0,
  review_count: 0,
  breakdown: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
  mentioned_tags: [],
}

/**
 * Builds public headers including the Medusa publishable API key when configured.
 */
export function buildStoreHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const publishableKey = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY
  return {
    ...(publishableKey ? { "x-publishable-api-key": publishableKey } : {}),
    ...extra,
  }
}

/**
 * Fetches published reviews and aggregate statistics for a product handle or ID.
 */
export async function fetchStoreProductReviews(params: {
  productIdOrHandle: string
  sort?: "helpful" | "recent" | "rating"
  rating?: number
  limit?: number
  offset?: number
  revalidateSeconds?: number
}): Promise<StoreProductReviewsPayload> {
  const backendUrl = getBackendUrl()
  const qs = new URLSearchParams()
  if (params.sort) {
    qs.set("sort", params.sort)
  }
  if (typeof params.rating === "number") {
    qs.set("rating", String(params.rating))
  }
  qs.set("limit", String(params.limit ?? 10))
  qs.set("offset", String(params.offset ?? 0))

  try {
    const res = await fetch(
      `${backendUrl}/store/products/${encodeURIComponent(
        params.productIdOrHandle
      )}/reviews?${qs.toString()}`,
      {
        headers: buildStoreHeaders(),
        ...(typeof params.revalidateSeconds === "number"
          ? { next: { revalidate: params.revalidateSeconds } }
          : { cache: "no-store" }),
      }
    )

    if (!res.ok) {
      return {
        reviews: [],
        count: 0,
        limit: params.limit ?? 10,
        offset: params.offset ?? 0,
        stats: EMPTY_REVIEW_STATS,
        allowed_tags: [],
      }
    }

    return (await res.json()) as StoreProductReviewsPayload
  } catch {
    return {
      reviews: [],
      count: 0,
      limit: params.limit ?? 10,
      offset: params.offset ?? 0,
      stats: EMPTY_REVIEW_STATS,
      allowed_tags: [],
    }
  }
}

/**
 * Resolves a product handle on the storefront into its Medusa product ID for write flows.
 */
export async function resolveProductSummaryByHandle(handle: string): Promise<{
  id: string
  title: string
  handle: string
  thumbnail: string | null
} | null> {
  const backendUrl = getBackendUrl()
  const publishableKey = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY
  if (!publishableKey) {
    return null
  }

  try {
    const res = await fetch(
      `${backendUrl}/store/products?handle=${encodeURIComponent(handle)}&limit=1`,
      {
        headers: { "x-publishable-api-key": publishableKey },
        next: { revalidate: 300 },
      }
    )
    if (!res.ok) {
      return null
    }
    const payload = (await res.json()) as {
      products?: Array<{
        id: string
        title: string
        handle: string
        thumbnail?: string | null
      }>
    }
    const product = payload.products?.[0]
    if (!product) {
      return null
    }
    return {
      id: product.id,
      title: product.title,
      handle: product.handle,
      thumbnail: product.thumbnail ?? null,
    }
  } catch {
    return null
  }
}
