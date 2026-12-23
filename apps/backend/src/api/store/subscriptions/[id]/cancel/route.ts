import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { cancelSubscriptionWorkflow } from "../../../../../workflows/subscription"
import type { CancelSubscriptionSchema } from "../../validators"

/**
 * Handles customer cancellation requests with reason capture and save-offer steps
 * ("offer" | "accept_pause" | "accept_discount" | "confirm") and logs events + audit logs.
 */
export async function POST(
  req: AuthenticatedMedusaRequest<z.infer<typeof CancelSubscriptionSchema>>,
  res: MedusaResponse
) {
  const customerId = req.auth_context.actor_id
  const { result: subscription } = await cancelSubscriptionWorkflow(
    req.scope
  ).run({
    input: {
      subscription_id: req.params.id,
      customer_id: customerId,
      reason: req.validatedBody?.reason ?? null,
      save_action: req.validatedBody?.save_action,
      pause_until: req.validatedBody?.pause_until,
      actor_type: "customer",
      actor_id: customerId,
    },
  })

  res.json({ subscription })
}
