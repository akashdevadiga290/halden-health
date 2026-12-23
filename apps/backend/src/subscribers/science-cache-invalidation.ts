import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import {
  ContainerRegistrationKeys,
  InventoryLevelWorkflowEvents,
  PriceListWorkflowEvents,
  ProductVariantWorkflowEvents,
  ProductWorkflowEvents,
} from "@medusajs/framework/utils"
import {
  dispatchStorefrontRevalidation,
  resolveStorefrontRevalidationPayload,
} from "../modules/integration/revalidation"
import { invalidateScienceCache } from "../modules/science/cache"

/**
 * Clears cached Store Science/Formula/Goal/Quality Redis entries and notifies
 * the storefront revalidation endpoint whenever products, prices, stock, or Science change.
 */
export default async function handleScienceProductCacheInvalidation({
  event,
  container,
}: SubscriberArgs<Record<string, unknown>>) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)

  await invalidateScienceCache(container)

  const revalidationPayload = await resolveStorefrontRevalidationPayload(
    container,
    event.name,
    event.data
  )
  const dispatchResult = await dispatchStorefrontRevalidation(
    container,
    revalidationPayload
  )

  logger.debug?.(
    `Invalidated Science cache after "${event.name}" (tags=${revalidationPayload.tags.join(
      ","
    )}, sent=${dispatchResult.sent}).`
  )
}

export const config: SubscriberConfig = {
  event: [
    ProductWorkflowEvents.CREATED,
    ProductWorkflowEvents.UPDATED,
    ProductWorkflowEvents.DELETED,
    ProductVariantWorkflowEvents.CREATED,
    ProductVariantWorkflowEvents.UPDATED,
    ProductVariantWorkflowEvents.DELETED,
    PriceListWorkflowEvents.CREATED,
    PriceListWorkflowEvents.UPDATED,
    PriceListWorkflowEvents.DELETED,
    InventoryLevelWorkflowEvents.CREATED,
    InventoryLevelWorkflowEvents.UPDATED,
    InventoryLevelWorkflowEvents.DELETED,
    "science.changed",
  ],
}
