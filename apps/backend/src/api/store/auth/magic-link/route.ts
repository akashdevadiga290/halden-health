import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { requestCustomerMagicLinkWorkflow } from "../../../../workflows/auth/magic-link"
import type { StoreRequestMagicLinkSchema } from "../validators"

/**
 * Issues a single-use 15-minute customer sign-in link and delivers it via Resend / Mailpit.
 */
export async function POST(
  req: MedusaRequest<z.infer<typeof StoreRequestMagicLinkSchema>>,
  res: MedusaResponse
) {
  const { result } = await requestCustomerMagicLinkWorkflow(req.scope).run({
    input: req.validatedBody,
  })

  res.json({
    sent: result.sent,
    expires_in_minutes: result.expires_in_minutes,
  })
}
