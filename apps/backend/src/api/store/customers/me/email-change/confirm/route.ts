import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { confirmEmailChangeCodeWorkflow } from "../../../../../../workflows/auth/email-verification"
import type { StoreConfirmEmailChangeOtpSchema } from "../../validators"

/**
 * Verifies a 6-digit code sent to a customer's new email address and updates their account email.
 */
export async function POST(
  req: AuthenticatedMedusaRequest<
    z.infer<typeof StoreConfirmEmailChangeOtpSchema>
  >,
  res: MedusaResponse
) {
  const { result } = await confirmEmailChangeCodeWorkflow(req.scope).run({
    input: {
      customer_id: req.auth_context.actor_id,
      new_email: req.validatedBody.new_email,
      code: req.validatedBody.code,
    },
  })
  res.json(result)
}
