import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { togglePaymentProviderWorkflow } from "../../../../workflows/payment-options"
import {
  TogglePaymentProviderSchema,
  type TogglePaymentProviderBody,
} from "../validators"

/**
 * Enables or disables a payment provider (`stripe`, `paypal`, or `razorpay`) globally
 * across every Medusa region so store admins control availability without country restrictions.
 */
export async function POST(
  req: MedusaRequest<TogglePaymentProviderBody>,
  res: MedusaResponse
) {
  const body =
    req.validatedBody ?? TogglePaymentProviderSchema.parse(req.body ?? {})

  const { result } = await togglePaymentProviderWorkflow(req.scope).run({
    input: {
      provider: body.provider,
      enabled: body.enabled,
    },
  })

  res.json(result)
}
