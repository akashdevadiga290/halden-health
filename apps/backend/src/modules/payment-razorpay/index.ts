import { ModuleProvider, Modules } from "@medusajs/framework/utils"
import RazorpayPaymentProviderService from "./service"

/**
 * Medusa Payment ModuleProvider for Razorpay Orders & Checkout (`pp_razorpay_razorpay`)
 * in the India demo region (INR: UPI, cards, net banking).
 */
export default ModuleProvider(Modules.PAYMENT, {
  services: [RazorpayPaymentProviderService],
})

export { RazorpayPaymentProviderService }
