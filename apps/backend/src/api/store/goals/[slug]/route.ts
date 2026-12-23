import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import {
  applyScienceCacheHeaders,
  buildScienceCacheKey,
  readThroughScienceCache,
} from "../../../../modules/science/cache"
import { retrieveStoreGoalBySlug } from "../../science/query-service"
import type { StoreGoalDetailResponse } from "../../science/validators"

/**
 * Retrieves a single health goal by slug with evidence-ranked ingredients,
 * best-evidence-first products, lifestyle tips, and mock studies.
 * @oas [get] /store/goals/{slug}
 * operationId: GetStoreGoalBySlug
 * summary: Get health goal by slug
 * tags:
 *   - Store Goals
 */
export async function GET(
  req: MedusaRequest,
  res: MedusaResponse<StoreGoalDetailResponse>
) {
  const slug = req.params.slug
  const cacheKey = buildScienceCacheKey("goal", slug)

  const { data, cacheStatus } = await readThroughScienceCache(
    req.scope,
    cacheKey,
    () => retrieveStoreGoalBySlug(req.scope, slug)
  )

  applyScienceCacheHeaders(res, cacheStatus)
  res.json(data)
}
