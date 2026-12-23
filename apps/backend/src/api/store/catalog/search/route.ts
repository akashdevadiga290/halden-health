import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import {
  resolveMeilisearchConfig,
  searchCatalogInMeilisearch,
  type MeiliGroupedSearchResponse,
} from "../../../../modules/meilisearch"
import {
  StoreCatalogSearchQuerySchema,
  type StoreCatalogSearchQuery,
} from "./validators"

/**
 * Queries Meilisearch across products, ingredients, and goals with typo tolerance
 * and clinical metadata filters, returning grouped results.
 * @oas [get] /store/catalog/search
 * operationId: GetStoreCatalogSearch
 * summary: Search products, ingredients, and goals via Meilisearch
 * tags:
 *   - Store Search
 */
export async function GET(
  req: MedusaRequest<unknown, StoreCatalogSearchQuery>,
  res: MedusaResponse<MeiliGroupedSearchResponse>
) {
  if (!resolveMeilisearchConfig()) {
    throw new MedusaError(
      MedusaError.Types.UNEXPECTED_STATE,
      "Meilisearch is not configured."
    )
  }

  const query =
    req.validatedQuery ??
    StoreCatalogSearchQuerySchema.parse(req.query ?? {})

  const result = await searchCatalogInMeilisearch({
    q: query.q,
    limit: query.limit,
    goal: query.goal,
    grade: query.grade,
    format: query.format,
    diet_tag: query.diet_tag,
    currency: query.currency,
    max_price: query.max_price,
  })

  res.json(result)
}
