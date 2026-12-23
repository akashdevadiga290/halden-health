import type {
  AuthenticatedMedusaRequest,
  MedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { skipSubscriptionWorkflow } from "../../../../../workflows/subscription"

/**
 * Allows support agents or admins to skip the upcoming renewal cycle for a subscription.
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const actorId =
    (req as unknown as Partial<AuthenticatedMedusaRequest>).auth_context
      ?.actor_id ?? null

  const { result: subscription } = await skipSubscriptionWorkflow(
    req.scope
  ).run({
    input: {
      subscription_id: req.params.id,
      actor_type: "admin",
      actor_id: actorId,
    },
  })

  res.json({ subscription })
}
