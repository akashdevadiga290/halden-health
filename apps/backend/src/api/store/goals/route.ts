import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import {
  applyScienceCacheHeaders,
  buildScienceCacheKey,
  hashScienceCacheParams,
  readThroughScienceCache,
} from "../../../modules/science/cache"
import { listStoreGoals } from "../science/query-service"
import {
  StoreGoalsListQuerySchema,
  type StoreGoalsListQuery,
  type StoreGoalsListResponse,
} from "../science/validators"

/**
 * Lists paginated health goals with plain-language explainers, lifestyle tips, and product counts.
 * @oas [get] /store/goals
 * operationId: GetStoreGoals
 * summary: List health goals
 * tags:
 *   - Store Goals
 */
export async function GET(
  req: MedusaRequest<unknown, StoreGoalsListQuery>,
  res: MedusaResponse<StoreGoalsListResponse>
) {
  const query =
    req.validatedQuery ?? StoreGoalsListQuerySchema.parse(req.query ?? {})

  const cacheKey = buildScienceCacheKey("goals", hashScienceCacheParams(query))

  const { data, cacheStatus } = await readThroughScienceCache(
    req.scope,
    cacheKey,
    () => listStoreGoals(req.scope, query)
  )

  applyScienceCacheHeaders(res, cacheStatus)
  res.json(data)
}
