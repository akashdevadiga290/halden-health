import type {
  AuthenticatedMedusaRequest,
  MedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { creditSubscriptionWorkflow } from "../../../../../workflows/subscription"
import type { AdminCreditSubscriptionSchema } from "../../validators"

/**
 * Issues a renewal credit to a customer's subscription with a recorded support reason and audit log.
 */
export async function POST(
  req: MedusaRequest<z.infer<typeof AdminCreditSubscriptionSchema>>,
  res: MedusaResponse
) {
  const actorId =
    (req as unknown as Partial<AuthenticatedMedusaRequest>).auth_context
      ?.actor_id ?? null

  const { result: subscription } = await creditSubscriptionWorkflow(
    req.scope
  ).run({
    input: {
      subscription_id: req.params.id,
      amount: req.validatedBody.amount,
      reason: req.validatedBody.reason,
      actor_type: "admin",
      actor_id: actorId,
    },
  })

  res.json({ subscription })
}
