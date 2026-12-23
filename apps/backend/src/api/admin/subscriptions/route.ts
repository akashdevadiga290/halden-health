import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { SUBSCRIPTION_MODULE } from "../../../modules/subscription"
import type SubscriptionModuleService from "../../../modules/subscription/service"

/**
 * Lists paginated subscriptions for support and admin inspection.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const subscriptionService =
    req.scope.resolve<SubscriptionModuleService>(SUBSCRIPTION_MODULE)
  const limit = Math.min(Number(req.query.limit ?? 50) || 50, 50)
  const offset = Math.max(Number(req.query.offset ?? 0) || 0, 0)

  const filters: Record<string, string> = {}
  if (typeof req.query.status === "string" && req.query.status) {
    filters.status = req.query.status
  }
  if (typeof req.query.customer_id === "string" && req.query.customer_id) {
    filters.customer_id = req.query.customer_id
  }

  const [subscriptions, count] =
    await subscriptionService.listAndCountSubscriptions(filters, {
      take: limit,
      skip: offset,
      relations: ["items", "events"],
      order: { created_at: "DESC" },
    })

  res.json({ subscriptions, count, limit, offset })
}
