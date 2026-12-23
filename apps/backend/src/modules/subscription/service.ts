import { MedusaService } from "@medusajs/framework/utils"
import Subscription from "./models/subscription"
import SubscriptionEvent from "./models/subscription-event"
import SubscriptionItem from "./models/subscription-item"

/**
 * Medusa service providing CRUD and lifecycle queries for Subscription,
 * SubscriptionItem, and SubscriptionEvent entities.
 */
class SubscriptionModuleService extends MedusaService({
  Subscription,
  SubscriptionItem,
  SubscriptionEvent,
}) {}

export default SubscriptionModuleService
