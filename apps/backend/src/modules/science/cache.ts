import { createHash } from "crypto"
import type { ICacheService, MedusaContainer } from "@medusajs/framework/types"
import { Modules } from "@medusajs/framework/utils"

export const SCIENCE_CACHE_TTL_SECONDS = 3600
export const SCIENCE_CACHE_CONTROL_HEADER =
  "public, max-age=300, s-maxage=3600, stale-while-revalidate=600"

export type ScienceCacheStatus = "HIT" | "MISS" | "BYPASS"

export type CachedReadResult<T> = {
  data: T
  cacheStatus: ScienceCacheStatus
  cacheKey: string
}

/**
 * Builds a Redis cache key matching `{module}:{entity}:{id}:{region}`.
 */
export function buildScienceCacheKey(
  entity: string,
  id: string,
  region = "default"
): string {
  const safeEntity = encodeURIComponent(entity)
  const safeId = encodeURIComponent(id)
  const safeRegion = encodeURIComponent(region || "default")
  return `science:${safeEntity}:${safeId}:${safeRegion}`
}

/**
 * Creates a short deterministic hash for query/filter parameter combinations.
 */
export function hashScienceCacheParams(params: Record<string, unknown>): string {
  const normalized = Object.keys(params)
    .sort()
    .reduce<Record<string, unknown>>((acc, key) => {
      const value = params[key]
      if (value !== undefined && value !== null && value !== "") {
        acc[key] = value
      }
      return acc
    }, {})

  if (Object.keys(normalized).length === 0) {
    return "all"
  }

  return createHash("sha256")
    .update(JSON.stringify(normalized))
    .digest("hex")
    .slice(0, 16)
}

/**
 * Safely resolves Medusa's registered cache service when present in the container.
 */
function resolveCacheService(container: MedusaContainer): ICacheService | null {
  try {
    return container.resolve<ICacheService>(Modules.CACHE)
  } catch {
    return null
  }
}

/**
 * Reads a cached Science API payload from Redis/Medusa cache or populates it on miss.
 */
export async function readThroughScienceCache<T>(
  container: MedusaContainer,
  cacheKey: string,
  loader: () => Promise<T>,
  ttlSeconds = SCIENCE_CACHE_TTL_SECONDS
): Promise<CachedReadResult<T>> {
  const cache = resolveCacheService(container)
  if (!cache) {
    const data = await loader()
    return {
      data,
      cacheStatus: "BYPASS",
      cacheKey,
    }
  }

  try {
    const cached = await cache.get<T>(cacheKey)
    if (cached !== null && cached !== undefined) {
      return {
        data: cached,
        cacheStatus: "HIT",
        cacheKey,
      }
    }
  } catch {
    // Fall through to compute fresh response if cache read fails
  }

  const data = await loader()

  try {
    await cache.set(cacheKey, data, ttlSeconds)
  } catch {
    // Non-fatal: serving fresh data succeeds even if cache write fails
  }

  return {
    data,
    cacheStatus: "MISS",
    cacheKey,
  }
}

/**
 * Invalidates cached Science, formula, goal, and quality lookup responses on mutation.
 */
export async function invalidateScienceCache(
  container: MedusaContainer,
  pattern = "science:*"
): Promise<void> {
  const cache = resolveCacheService(container)
  if (!cache) {
    return
  }

  try {
    await cache.invalidate(pattern)
  } catch {
    // Cache invalidation failures should not roll back persisted mutations
  }
}

/**
 * Attaches HTTP caching headers and cache hit/miss diagnostics to Store Science responses.
 */
export function applyScienceCacheHeaders(
  res: { setHeader(name: string, value: string): unknown },
  cacheStatus: ScienceCacheStatus
): void {
  res.setHeader("Cache-Control", SCIENCE_CACHE_CONTROL_HEADER)
  res.setHeader("X-Cache", cacheStatus)
}
