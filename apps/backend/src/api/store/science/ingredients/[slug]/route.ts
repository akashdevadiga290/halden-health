import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import {
  applyScienceCacheHeaders,
  buildScienceCacheKey,
  hashScienceCacheParams,
  readThroughScienceCache,
} from "../../../../../modules/science/cache"
import { retrieveStoreIngredientBySlug } from "../../query-service"
import {
  StoreScienceIngredientSlugQuerySchema,
  type StoreScienceIngredientDetailResponse,
  type StoreScienceIngredientSlugQuery,
} from "../../validators"

/**
 * Retrieves an ingredient monograph by slug with goal evidence grades, mock studies,
 * safety profile, and products containing it.
 * @oas [get] /store/science/ingredients/{slug}
 * operationId: GetStoreScienceIngredientBySlug
 * summary: Get Science ingredient by slug
 * tags:
 *   - Store Science
 */
export async function GET(
  req: MedusaRequest<unknown, StoreScienceIngredientSlugQuery>,
  res: MedusaResponse<StoreScienceIngredientDetailResponse>
) {
  const slug = req.params.slug
  const query =
    req.validatedQuery ??
    StoreScienceIngredientSlugQuerySchema.parse(req.query ?? {})

  const queryHash = hashScienceCacheParams(query)
  const cacheKey = buildScienceCacheKey("ingredient", `${slug}:${queryHash}`)

  const { data, cacheStatus } = await readThroughScienceCache(
    req.scope,
    cacheKey,
    () => retrieveStoreIngredientBySlug(req.scope, slug, query)
  )

  applyScienceCacheHeaders(res, cacheStatus)
  res.json(data)
}
