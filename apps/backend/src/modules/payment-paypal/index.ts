import { ModuleProvider, Modules } from "@medusajs/framework/utils"
import PayPalPaymentProviderService from "./service"

/**
 * Medusa Payment ModuleProvider for PayPal Orders API v2, Pay Later,
 * Vaulting for subscription renewals, and partial/full Admin refunds (`pp_paypal_paypal`).
 */
export default ModuleProvider(Modules.PAYMENT, {
  services: [PayPalPaymentProviderService],
})

export { PayPalPaymentProviderService }
