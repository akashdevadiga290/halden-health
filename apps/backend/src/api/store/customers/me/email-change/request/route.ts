import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { requestEmailChangeCodeWorkflow } from "../../../../../../workflows/auth/email-verification"
import type { StoreRequestEmailChangeOtpSchema } from "../../validators"

/**
 * Sends a 6-digit verification code to a signed-in customer's proposed new email address.
 */
export async function POST(
  req: AuthenticatedMedusaRequest<
    z.infer<typeof StoreRequestEmailChangeOtpSchema>
  >,
  res: MedusaResponse
) {
  const { result } = await requestEmailChangeCodeWorkflow(req.scope).run({
    input: {
      customer_id: req.auth_context.actor_id,
      new_email: req.validatedBody.new_email,
    },
  })
  res.json(result)
}
