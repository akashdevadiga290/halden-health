import type {
  AuthenticatedMedusaRequest,
  MedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { pauseSubscriptionWorkflow } from "../../../../../workflows/subscription"
import type { AdminPauseSubscriptionSchema } from "../../validators"

/**
 * Allows support agents or admins to pause a subscription until a future date.
 */
export async function POST(
  req: MedusaRequest<z.infer<typeof AdminPauseSubscriptionSchema>>,
  res: MedusaResponse
) {
  const actorId =
    (req as unknown as Partial<AuthenticatedMedusaRequest>).auth_context
      ?.actor_id ?? null

  const { result: subscription } = await pauseSubscriptionWorkflow(
    req.scope
  ).run({
    input: {
      subscription_id: req.params.id,
      pause_until: req.validatedBody.pause_until,
      actor_type: "admin",
      actor_id: actorId,
    },
  })

  res.json({ subscription })
}
