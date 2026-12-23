import { ModuleProvider, Modules } from "@medusajs/framework/utils"
import StripeTaxProviderService from "./service"

/**
 * Medusa Tax ModuleProvider exposing Stripe Tax calculation (`tp_stripe-tax_stripe-tax`).
 */
export default ModuleProvider(Modules.TAX, {
  services: [StripeTaxProviderService],
})

export { StripeTaxProviderService }
