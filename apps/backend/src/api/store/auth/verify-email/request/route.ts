import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { requestSignupVerificationCodeWorkflow } from "../../../../../workflows/auth/email-verification"
import type { StoreRequestSignupOtpSchema } from "../../validators"

/**
 * Sends a 6-digit verification code to confirm a new customer's email address before account creation.
 */
export async function POST(
  req: MedusaRequest<z.infer<typeof StoreRequestSignupOtpSchema>>,
  res: MedusaResponse
) {
  const { result } = await requestSignupVerificationCodeWorkflow(req.scope).run({
    input: req.validatedBody,
  })
  res.json(result)
}
