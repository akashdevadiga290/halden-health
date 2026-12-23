import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { checkSafetyWorkflow } from "../../../../workflows/safety"
import type { StoreSafetyCheckSchema } from "./validators"

/**
 * Evaluates a set of products (by ID, handle, or ingredient slugs) against the customer's
 * medications, conditions, allergies, diet, pregnancy status, and age gate.
 */
export async function POST(
  req: MedusaRequest<z.infer<typeof StoreSafetyCheckSchema>>,
  res: MedusaResponse
) {
  const { result } = await checkSafetyWorkflow(req.scope).run({
    input: req.validatedBody ?? {},
  })

  res.json(result)
}
