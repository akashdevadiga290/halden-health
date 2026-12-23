import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { createMeilisearchClientFromEnv } from "../../../../modules/meilisearch"

export type StoreCatalogSearchKeyResponse = {
  host: string
  search_api_key: string
  indexes: {
    products: string
    ingredients: string
    goals: string
  }
}

/**
 * Returns the public Meilisearch endpoint, index names, and a scoped search-only API key
 * for low-latency browser instant search.
 * @oas [get] /store/catalog/search-key
 * operationId: GetStoreCatalogSearchKey
 * summary: Get Meilisearch search-only client configuration
 * tags:
 *   - Store Search
 */
export async function GET(
  _req: MedusaRequest,
  res: MedusaResponse<StoreCatalogSearchKeyResponse>
) {
  const meili = createMeilisearchClientFromEnv()
  if (!meili) {
    throw new MedusaError(
      MedusaError.Types.UNEXPECTED_STATE,
      "Meilisearch is not configured."
    )
  }

  const indexList = Object.values(meili.config.indexNames)
  const searchApiKey = await meili.client.getOrCreateSearchOnlyKey(indexList)

  res.setHeader("Cache-Control", "public, max-age=300")
  res.json({
    host: meili.config.host,
    search_api_key: searchApiKey,
    indexes: meili.config.indexNames,
  })
}
