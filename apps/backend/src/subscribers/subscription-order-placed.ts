import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { createSubscriptionFromOrderWorkflow } from "../workflows/subscription"

/**
 * Listens for placed orders and spawns Subscriptions for any subscription line items
 * while saving the payment provider and reusable payment method token.
 */
export default async function handleSubscriptionOrderPlaced({
  event,
  container,
}: SubscriberArgs<{ id: string }>) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)

  try {
    const { result } = await createSubscriptionFromOrderWorkflow(container).run({
      input: { order_id: event.data.id },
    })
    const created = Array.isArray(result) ? result : []
    if (created.length > 0) {
      logger.info(
        `Created ${created.length} subscription(s) from order ${event.data.id}.`
      )
    }
  } catch (err) {
    logger.error(
      `Failed to process order.placed for subscriptions (${event.data.id}): ${
        err instanceof Error ? err.message : String(err)
      }`
    )
  }
}

export const config: SubscriberConfig = {
  event: "order.placed",
}
