import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { getScienceStoreOpenApiSpec } from "../openapi"

/**
 * Serves the OpenAPI 3.1.0 JSON specification for Store Science, Formula, Goal,
 * and Quality endpoints.
 */
export async function GET(_req: MedusaRequest, res: MedusaResponse) {
  res.setHeader("Cache-Control", "public, max-age=3600")
  res.json(getScienceStoreOpenApiSpec())
}
