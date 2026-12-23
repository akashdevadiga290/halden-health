import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { SUBSCRIPTION_MODULE } from "../../../../modules/subscription"
import type SubscriptionModuleService from "../../../../modules/subscription/service"

/**
 * Retrieves a single subscription with items and audit events for admin support views.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const subscriptionService =
    req.scope.resolve<SubscriptionModuleService>(SUBSCRIPTION_MODULE)
  const subscription = await subscriptionService.retrieveSubscription(
    req.params.id,
    { relations: ["items", "events"] }
  )

  res.json({ subscription })
}
