import { defineLink } from "@medusajs/framework/utils"
import OrderModule from "@medusajs/medusa/order"
import SubscriptionModule from "../modules/subscription"

/**
 * Many-to-many link associating Medusa orders (origin and renewals) with Subscriptions.
 */
export default defineLink(
  {
    linkable: SubscriptionModule.linkable.subscription,
    isList: true,
  },
  {
    linkable: OrderModule.linkable.order,
    isList: true,
  }
)
