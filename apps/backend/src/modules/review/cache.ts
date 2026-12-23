import type { ICacheService, MedusaContainer } from "@medusajs/framework/types"
import { Modules } from "@medusajs/framework/utils"
import type { ProductReviewStats } from "./service"

export const REVIEW_STATS_CACHE_TTL_SECONDS = 600

/**
 * Builds the Redis cache key storing computed review statistics for one product.
 */
export function buildReviewStatsCacheKey(productId: string): string {
  return `review:stats:${encodeURIComponent(productId)}`
}

/**
 * Safely resolves Medusa's cache service when registered in the container.
 */
function resolveCache(container: MedusaContainer): ICacheService | null {
  try {
    return container.resolve<ICacheService>(Modules.CACHE, {
      allowUnregistered: true,
    })
  } catch {
    return null
  }
}

/**
 * Reads product review statistics from the 10-minute cache or computes them via loader.
 */
export async function readThroughReviewStatsCache(
  container: MedusaContainer,
  productId: string,
  loader: () => Promise<ProductReviewStats>
): Promise<{ stats: ProductReviewStats; cacheStatus: "HIT" | "MISS" | "BYPASS" }> {
  const cache = resolveCache(container)
  const key = buildReviewStatsCacheKey(productId)

  if (!cache?.get || !cache?.set) {
    return { stats: await loader(), cacheStatus: "BYPASS" }
  }

  try {
    const cached = await cache.get<ProductReviewStats>(key)
    if (cached && typeof cached.review_count === "number") {
      return { stats: cached, cacheStatus: "HIT" }
    }
  } catch {
    // Fall through to compute fresh stats
  }

  const stats = await loader()
  try {
    await cache.set(key, stats, REVIEW_STATS_CACHE_TTL_SECONDS)
  } catch {
    // Ignore non-fatal cache write errors
  }

  return { stats, cacheStatus: "MISS" }
}

/**
 * Invalidates the cached 10-minute review stats for a product when reviews change status.
 */
export async function invalidateReviewStatsCache(
  container: MedusaContainer,
  productId: string
): Promise<void> {
  const cache = resolveCache(container)
  if (!cache?.invalidate) {
    return
  }

  try {
    await cache.invalidate(buildReviewStatsCacheKey(productId))
  } catch {
    // Non-fatal invalidation failure
  }
}
