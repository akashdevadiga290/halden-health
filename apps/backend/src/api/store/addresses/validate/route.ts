import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { validateCheckoutAddressWithPlaces } from "../../../../modules/integration/places-client"
import type { StoreValidateAddressSchema } from "../validators"

/**
 * Validates and normalizes checkout shipping addresses using Google Places Details when
 * a place_id and key exist, falling back cleanly to structural postal validation.
 */
export async function POST(
  req: MedusaRequest<z.infer<typeof StoreValidateAddressSchema>>,
  res: MedusaResponse
) {
  const result = await validateCheckoutAddressWithPlaces(req.validatedBody)
  res.json(result)
}
