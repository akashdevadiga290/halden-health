import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { swapSubscriptionItemWorkflow } from "../../../../../workflows/subscription"
import type { SwapSubscriptionItemSchema } from "../../validators"

/**
 * Swaps a product or variant format on the customer's upcoming subscription box.
 */
export async function POST(
  req: AuthenticatedMedusaRequest<z.infer<typeof SwapSubscriptionItemSchema>>,
  res: MedusaResponse
) {
  const customerId = req.auth_context.actor_id
  const { result: subscription } = await swapSubscriptionItemWorkflow(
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
