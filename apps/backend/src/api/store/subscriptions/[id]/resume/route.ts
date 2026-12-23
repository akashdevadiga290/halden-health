import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { resumeSubscriptionWorkflow } from "../../../../../workflows/subscription"
import type { ResumeSubscriptionSchema } from "../../validators"

/**
 * Resumes a paused, skipped, or cancelled customer subscription to active status.
 */
export async function POST(
  req: AuthenticatedMedusaRequest<z.infer<typeof ResumeSubscriptionSchema>>,
  res: MedusaResponse
) {
  const customerId = req.auth_context.actor_id
  const { result: subscription } = await resumeSubscriptionWorkflow(
    req.scope
  ).run({
    input: {
      subscription_id: req.params.id,
      customer_id: customerId,
      next_renewal_at: req.validatedBody?.next_renewal_at,
      actor_type: "customer",
      actor_id: customerId,
    },
  })

  res.json({ subscription })
}
