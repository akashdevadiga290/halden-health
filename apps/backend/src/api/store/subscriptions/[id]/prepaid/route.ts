import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { switchSubscriptionToPrepaidWorkflow } from "../../../../../workflows/subscription"
import type { SwitchSubscriptionPrepaidSchema } from "../../validators"

/**
 * Converts an active/skipped subscription to a 3-month prepaid plan and charges the
 * discounted 3-month total off-session immediately via the saved payment provider.
 */
export async function POST(
  req: AuthenticatedMedusaRequest<
    z.infer<typeof SwitchSubscriptionPrepaidSchema>
  >,
  res: MedusaResponse
) {
  const customerId = req.auth_context.actor_id
  const { result: subscription } = await switchSubscriptionToPrepaidWorkflow(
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
