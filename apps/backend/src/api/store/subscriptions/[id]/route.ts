import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { SUBSCRIPTION_MODULE } from "../../../../modules/subscription"
import type SubscriptionModuleService from "../../../../modules/subscription/service"

/**
 * Retrieves a single subscription with items and event history for the authenticated customer.
 */
export async function GET(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) {
  const subscriptionService =
    req.scope.resolve<SubscriptionModuleService>(SUBSCRIPTION_MODULE)
  const customerId = req.auth_context.actor_id
  const subscription = await subscriptionService.retrieveSubscription(
    req.params.id,
    { relations: ["items", "events"] }
  )

  if (subscription.customer_id !== customerId) {
    throw new MedusaError(
      MedusaError.Types.NOT_FOUND,
      `Subscription '${req.params.id}' was not found.`
    )
  }

  res.json({ subscription })
}
