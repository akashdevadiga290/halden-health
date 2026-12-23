import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import {
  deleteProductsFromSanity,
  syncProductsToSanity,
} from "../modules/integration/sanity-sync"

/**
 * Extracts entity IDs from single or batched Medusa event payloads.
 */
function extractIds(data: unknown): string[] {
  const list = Array.isArray(data) ? data : [data]
  return list
    .map((entry) => (entry as { id?: string } | undefined)?.id)
    .filter((id): id is string => Boolean(id))
}

/**
 * One-way Medusa-to-Sanity product sync subscriber: upserts Sanity `product` docs
 * (title, handle, thumbnail, variants) on create/update and removes them on delete,
 * retrying transient failures with exponential backoff and logging errors.
 */
export default async function handleSanityProductSync({
  event,
  container,
}: SubscriberArgs<Record<string, unknown>>) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)

  try {
    const ids = extractIds(event.data)
    if (ids.length === 0) {
      return
    }

    if (event.name === "product.deleted") {
      const summary = await deleteProductsFromSanity(container, ids)
      if (summary.failed > 0) {
        logger.error(
          `Sanity delete failed for ${summary.failed} product(s): ${summary.errors
            .map((e) => `${e.entity_id}: ${e.error}`)
            .join("; ")}`
        )
      }
      return
    }

    let productIds = ids
    if (event.name.startsWith("product-variant.")) {
      const query = container.resolve(ContainerRegistrationKeys.QUERY)
      const { data } = await query.graph({
        entity: "product_variant",
        fields: ["product_id"],
        filters: { id: ids },
        withDeleted: true,
      })
      productIds = Array.from(
        new Set(
          (data as Array<{ product_id?: string | null }>)
            .map((row) => row.product_id)
            .filter((id): id is string => Boolean(id))
        )
      )
    }

    if (productIds.length === 0) {
      return
    }

    const summary = await syncProductsToSanity(container, productIds)
    if (summary.failed > 0) {
      logger.error(
        `Sanity sync failed for ${summary.failed} product(s): ${summary.errors
          .map((e) => `${e.entity_id}: ${e.error}`)
          .join("; ")}`
      )
    }
  } catch (err) {
    logger.error(
      `Sanity product sync error on event "${event.name}": ${
        err instanceof Error ? err.message : String(err)
      }`
    )
  }
}

export const config: SubscriberConfig = {
  event: [
    "product.created",
    "product.updated",
    "product.deleted",
    "product-variant.created",
    "product-variant.updated",
    "product-variant.deleted",
  ],
}
