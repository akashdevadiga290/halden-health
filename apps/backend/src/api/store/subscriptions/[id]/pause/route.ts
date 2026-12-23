import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { pauseSubscriptionWorkflow } from "../../../../../workflows/subscription"
import type { PauseSubscriptionSchema } from "../../validators"

/**
 * Pauses the customer's subscription until a chosen date (max 3 months) and writes a paused event.
 */
export async function POST(
  req: AuthenticatedMedusaRequest<z.infer<typeof PauseSubscriptionSchema>>,
  res: MedusaResponse
) {
  const customerId = req.auth_context.actor_id
  const { result: subscription } = await pauseSubscriptionWorkflow(
    req.scope
  ).run({
    input: {
      subscription_id: req.params.id,
      customer_id: customerId,
      pause_until: req.validatedBody.pause_until,
      actor_type: "customer",
      actor_id: customerId,
    },
  })

  res.json({ subscription })
}
