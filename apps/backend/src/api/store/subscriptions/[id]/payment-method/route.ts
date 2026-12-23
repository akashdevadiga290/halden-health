import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { updateSubscriptionPaymentMethodWorkflow } from "../../../../../workflows/subscription"
import type { UpdateSubscriptionPaymentMethodSchema } from "../../validators"

/**
 * Replaces the saved payment provider and method token used for future subscription renewals.
 */
export async function POST(
  req: AuthenticatedMedusaRequest<
    z.infer<typeof UpdateSubscriptionPaymentMethodSchema>
  >,
  res: MedusaResponse
) {
  const customerId = req.auth_context.actor_id
  const { result: subscription } = await updateSubscriptionPaymentMethodWorkflow(
    req.scope
  ).run({
    input: {
      subscription_id: req.params.id,
      customer_id: customerId,
      payment_provider: req.validatedBody.payment_provider,
      saved_payment_method_token:
        req.validatedBody.saved_payment_method_token,
      account_holder_id: req.validatedBody.account_holder_id,
      actor_type: "customer",
      actor_id: customerId,
    },
  })

  res.json({ subscription })
}
