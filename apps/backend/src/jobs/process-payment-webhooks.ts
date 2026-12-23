import type { MedusaContainer } from "@medusajs/framework/types"
import { processPendingPaymentWebhooks } from "../modules/integration/payment-webhooks"

/**
 * Scheduled background job sweeping any pending stored payment webhook events
 * so Stripe, PayPal, and Razorpay events execute reliably and idempotently.
 */
export default async function processPaymentWebhooksJob(
  container: MedusaContainer
) {
  return processPendingPaymentWebhooks(container)
}

export const config = {
  name: "process-payment-webhooks",
  schedule: "* * * * *",
}
