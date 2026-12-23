import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import type { RemoteQueryFunction } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import {
  dispatchHaldenEmail,
  resolveStorefrontBaseUrl,
} from "../modules/integration/email-dispatcher"

type OrderSummaryRow = {
  id: string
  display_id?: number | string | null
  email?: string | null
  currency_code?: string | null
  total?: number | string | null
  items?: Array<{
    title?: string
    variant_sku?: string | null
    quantity?: number
  }>
}

/**
 * Listens for placed orders and sends the branded Halden Health order confirmation
 * email through Medusa's Notification Module (Resend + local Mailpit fallback).
 */
export default async function handleOrderPlacedNotification({
  event,
  container,
}: SubscriberArgs<{ id: string }>) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)

  try {
    const query = container.resolve<RemoteQueryFunction>(
      ContainerRegistrationKeys.QUERY
    )
    const { data } = await query.graph({
      entity: "order",
      fields: [
        "id",
        "display_id",
        "email",
        "currency_code",
        "total",
        "items.title",
        "items.variant_sku",
        "items.quantity",
      ],
      filters: { id: event.data.id },
    })

    const order = data[0] as OrderSummaryRow | undefined
    if (!order?.email) {
      logger.info(
        `[OrderEmail] Skipping order confirmation for ${event.data.id}: no customer email.`
      )
      return
    }

    const storefrontUrl = resolveStorefrontBaseUrl()
    const items = (order.items ?? []).map((item) => ({
      title: item.title ?? "Halden Supplement",
      sku: item.variant_sku ?? null,
      quantity: Math.max(1, Number(item.quantity ?? 1)),
    }))

    await dispatchHaldenEmail(container, {
      to: order.email,
      template: "order-placed",
      operation: "order.confirmation_email",
      entity_type: "order",
      entity_id: order.id,
      idempotency_key: `order-placed:${order.id}`,
      data: {
        order_id: order.id,
        display_id: order.display_id ?? order.id,
        currency_code: order.currency_code ?? "usd",
        total: Number(order.total ?? 0),
        items,
        order_url: `${storefrontUrl}/account/orders/${encodeURIComponent(
          order.id
        )}`,
      },
    })
  } catch (err) {
    logger.warn(
      `[OrderEmail] Failed dispatching order confirmation (${event.data.id}): ${
        err instanceof Error ? err.message : String(err)
      }`
    )
  }
}

export const config: SubscriberConfig = {
  event: "order.placed",
}
