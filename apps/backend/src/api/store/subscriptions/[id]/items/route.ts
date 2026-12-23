import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { updateSubscriptionItemsWorkflow } from "../../../../../workflows/subscription"
import type { UpdateSubscriptionItemsSchema } from "../../validators"

/**
 * Adds, removes, or updates item quantities on a customer's upcoming subscription box.
 */
export async function POST(
  req: AuthenticatedMedusaRequest<z.infer<typeof UpdateSubscriptionItemsSchema>>,
  res: MedusaResponse
) {
  const customerId = req.auth_context.actor_id
  const { result: subscription } = await updateSubscriptionItemsWorkflow(
    req.scope
  ).run({
    input: {
      subscription_id: req.params.id,
      customer_id: customerId,
      actor_type: "customer",
      actor_id: customerId,
      ...req.validatedBody,
    },
  })

  res.json({ subscription })
}
