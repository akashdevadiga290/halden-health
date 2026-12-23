import { ModuleProvider, Modules } from "@medusajs/framework/utils"
import ShippoFulfillmentProviderService from "./service"

/**
 * Medusa Fulfillment ModuleProvider integrating Shippo live shipping rates,
 * label creation, and flat-rate timeout fallback (`shippo_shippo`).
 */
export default ModuleProvider(Modules.FULFILLMENT, {
  services: [ShippoFulfillmentProviderService],
})

export { ShippoFulfillmentProviderService }
