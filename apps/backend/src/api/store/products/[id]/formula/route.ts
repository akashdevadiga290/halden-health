import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import {
  applyScienceCacheHeaders,
  buildScienceCacheKey,
  readThroughScienceCache,
} from "../../../../../modules/science/cache"
import { retrieveStoreProductFormula } from "../../../science/query-service"
import type { StoreProductFormulaResponse } from "../../../science/validators"

/**
 * Retrieves a published product's formula lines with clinical study-dose comparison,
 * under-dose flags, evidence grades, and mock studies.
 * @oas [get] /store/products/{id}/formula
 * operationId: GetStoreProductFormula
 * summary: Get product formula breakdown
 * tags:
 *   - Store Science
 */
export async function GET(
  req: MedusaRequest,
  res: MedusaResponse<StoreProductFormulaResponse>
) {
  const productIdOrHandle = req.params.id
  const cacheKey = buildScienceCacheKey("formula", productIdOrHandle)

  const { data, cacheStatus } = await readThroughScienceCache(
    req.scope,
    cacheKey,
    () => retrieveStoreProductFormula(req.scope, productIdOrHandle)
  )

  applyScienceCacheHeaders(res, cacheStatus)
  res.json(data)
}
