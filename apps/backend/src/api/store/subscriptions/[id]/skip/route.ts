import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { skipSubscriptionWorkflow } from "../../../../../workflows/subscription"

/**
 * Skips the next delivery cycle for the customer's subscription and logs a skipped event.
 */
export async function POST(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) {
  const customerId = req.auth_context.actor_id
  const { result: subscription } = await skipSubscriptionWorkflow(
    req.scope
  ).run({
    input: {
      subscription_id: req.params.id,
      customer_id: customerId,
      actor_type: "customer",
      actor_id: customerId,
    },
  })

  res.json({ subscription })
}
