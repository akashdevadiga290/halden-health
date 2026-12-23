import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import {
  applyScienceCacheHeaders,
  buildScienceCacheKey,
  readThroughScienceCache,
} from "../../../../modules/science/cache"
import { retrieveStoreCertificateByBatch } from "../../science/query-service"
import type { StoreQualityCertificateResponse } from "../../science/validators"

/**
 * Retrieves a third-party Certificate of Analysis by batch code along with linked product details.
 * @oas [get] /store/quality/{batch}
 * operationId: GetStoreQualityCertificateByBatch
 * summary: Get batch Certificate of Analysis
 * tags:
 *   - Store Quality
 */
export async function GET(
  req: MedusaRequest,
  res: MedusaResponse<StoreQualityCertificateResponse>
) {
  const batch = req.params.batch.trim()
  const cacheKey = buildScienceCacheKey("quality", batch.toUpperCase())

  const { data, cacheStatus } = await readThroughScienceCache(
    req.scope,
    cacheKey,
    () => retrieveStoreCertificateByBatch(req.scope, batch)
  )

  applyScienceCacheHeaders(res, cacheStatus)
  res.json(data)
}
