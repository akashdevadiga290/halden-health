import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { SUBSCRIPTION_MODULE } from "../../../modules/subscription"
import type SubscriptionModuleService from "../../../modules/subscription/service"

/**
 * Lists paginated subscriptions belonging to the currently authenticated customer.
 */
export async function GET(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) {
  const subscriptionService =
    req.scope.resolve<SubscriptionModuleService>(SUBSCRIPTION_MODULE)
  const customerId = req.auth_context.actor_id

  const limit = Math.min(Number(req.query.limit ?? 50) || 50, 50)
  const offset = Math.max(Number(req.query.offset ?? 0) || 0, 0)

  const [subscriptions, count] =
    await subscriptionService.listAndCountSubscriptions(
      { customer_id: customerId },
      {
        take: limit,
        skip: offset,
        relations: ["items", "events"],
        order: { created_at: "DESC" },
      }
    )

  res.json({ subscriptions, count, limit, offset })
}
