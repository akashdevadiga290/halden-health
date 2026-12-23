import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { autocompletePlacesAddresses } from "../../../../modules/integration/places-client"
import type { StoreAutocompleteAddressesSchema } from "../validators"

/**
 * Returns address autocomplete suggestions from Google Places API v1 with timeout,
 * exponential backoff retries, and clean fallback to empty suggestions for manual entry.
 */
export async function POST(
  req: MedusaRequest<z.infer<typeof StoreAutocompleteAddressesSchema>>,
  res: MedusaResponse
) {
  const result = await autocompletePlacesAddresses(req.validatedBody)
  res.json(result)
}
