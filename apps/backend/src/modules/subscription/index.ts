import { Module } from "@medusajs/framework/utils"
import SubscriptionModuleService from "./service"

export const SUBSCRIPTION_MODULE = "subscription"

/**
 * Medusa Subscription module definition for Halden Health recurring supplement deliveries.
 */
export default Module(SUBSCRIPTION_MODULE, {
  service: SubscriptionModuleService,
})
