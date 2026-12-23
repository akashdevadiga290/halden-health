import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import {
  applyScienceCacheHeaders,
  buildScienceCacheKey,
  hashScienceCacheParams,
  readThroughScienceCache,
} from "../../../../modules/science/cache"
import { listStoreIngredients } from "../query-service"
import {
  StoreScienceIngredientsQuerySchema,
  type StoreScienceIngredientsListResponse,
  type StoreScienceIngredientsQuery,
} from "../validators"

/**
 * Lists paginated Science ingredients with goal evidence grades, study counts, and safety notes.
 * @oas [get] /store/science/ingredients
 * operationId: GetStoreScienceIngredients
 * summary: List Science ingredients
 * tags:
 *   - Store Science
 */
export async function GET(
  req: MedusaRequest<unknown, StoreScienceIngredientsQuery>,
  res: MedusaResponse<StoreScienceIngredientsListResponse>
) {
  const query =
    req.validatedQuery ??
    StoreScienceIngredientsQuerySchema.parse(req.query ?? {})

  const cacheKey = buildScienceCacheKey(
    "ingredients",
    hashScienceCacheParams(query)
  )

  const { data, cacheStatus } = await readThroughScienceCache(
    req.scope,
    cacheKey,
    () => listStoreIngredients(req.scope, query)
  )

  applyScienceCacheHeaders(res, cacheStatus)
  res.json(data)
}
