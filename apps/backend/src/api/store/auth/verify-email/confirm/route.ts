import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { confirmSignupVerificationCodeWorkflow } from "../../../../../workflows/auth/email-verification"
import type { StoreConfirmSignupOtpSchema } from "../../validators"

/**
 * Verifies the 6-digit sign-up code, creates the customer account, and returns a customer JWT session.
 */
export async function POST(
  req: MedusaRequest<z.infer<typeof StoreConfirmSignupOtpSchema>>,
  res: MedusaResponse
) {
  const { result } = await confirmSignupVerificationCodeWorkflow(req.scope).run({
    input: req.validatedBody,
  })
  res.json(result)
}
