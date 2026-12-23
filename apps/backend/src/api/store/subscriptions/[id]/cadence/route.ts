import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { changeSubscriptionCadenceWorkflow } from "../../../../../workflows/subscription"
import type { ChangeSubscriptionCadenceSchema } from "../../validators"

/**
 * Updates the customer's subscription cadence (30, 60, or 90 days) and/or next delivery date.
 */
export async function POST(
  req: AuthenticatedMedusaRequest<
    z.infer<typeof ChangeSubscriptionCadenceSchema>
  >,
  res: MedusaResponse
) {
  const customerId = req.auth_context.actor_id
  const { result: subscription } = await changeSubscriptionCadenceWorkflow(
    req.scope
  ).run({
    input: {
      subscription_id: req.params.id,
      customer_id: customerId,
      actor_type: "customer",
      actor_id: customerId,
      cadence_days: req.validatedBody.cadence_days,
      next_renewal_at: req.validatedBody.next_renewal_at,
    },
  })

  res.json({ subscription })
}
