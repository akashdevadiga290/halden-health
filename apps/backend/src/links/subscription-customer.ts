import { defineLink } from "@medusajs/framework/utils"
import CustomerModule from "@medusajs/medusa/customer"
import SubscriptionModule from "../modules/subscription"

/**
 * Links Medusa customers to their recurring supplement subscriptions.
 */
export default defineLink(
  CustomerModule.linkable.customer,
  {
    linkable: SubscriptionModule.linkable.subscription,
    isList: true,
  }
)
