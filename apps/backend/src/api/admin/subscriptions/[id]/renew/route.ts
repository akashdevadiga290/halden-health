import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import type { AdminRenewSubscriptionSchema } from "../../../../store/subscriptions/validators"
import { renewSubscriptionWorkflow } from "../../../../../workflows/subscription"

/**
 * Triggers a manual subscription renewal run (charging saved method and creating an order).
 */
export async function POST(
  req: MedusaRequest<z.infer<typeof AdminRenewSubscriptionSchema>>,
  res: MedusaResponse
) {
  const { result } = await renewSubscriptionWorkflow(req.scope).run({
    input: {
      subscription_id: req.params.id,
      actor_type: "admin",
      force_now: Boolean(req.validatedBody?.force_now),
    },
  })

  res.json({ renewal: result })
}
