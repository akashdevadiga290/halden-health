import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { reactivateSubscriptionWorkflow } from "../../../../../workflows/subscription"
import type { ReactivateSubscriptionSchema } from "../../validators"

/**
 * Reactivates a cancelled customer subscription back to active status.
 */
export async function POST(
  req: AuthenticatedMedusaRequest<z.infer<typeof ReactivateSubscriptionSchema>>,
  res: MedusaResponse
) {
  const customerId = req.auth_context.actor_id
  const { result: subscription } = await reactivateSubscriptionWorkflow(
    req.scope
  ).run({
    input: {
      subscription_id: req.params.id,
      customer_id: customerId,
      actor_type: "customer",
      actor_id: customerId,
      next_renewal_at: req.validatedBody?.next_renewal_at,
    },
  })

  res.json({ subscription })
}
