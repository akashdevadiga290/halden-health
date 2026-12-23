import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { verifyCustomerMagicLinkWorkflow } from "../../../../../workflows/auth/magic-link"
import type { StoreVerifyMagicLinkSchema } from "../../validators"

/**
 * Exchanges a single-use 15-minute magic sign-in token for a Medusa customer session JWT.
 */
export async function POST(
  req: MedusaRequest<z.infer<typeof StoreVerifyMagicLinkSchema>>,
  res: MedusaResponse
) {
  const { result } = await verifyCustomerMagicLinkWorkflow(req.scope).run({
    input: req.validatedBody,
  })

  res.json(result)
}
