import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import {
  deleteProductsFromMeilisearch,
  syncProductsInMeilisearch,
  syncScienceChangeInMeilisearch,
  type ScienceChangedEventPayload,
} from "../modules/meilisearch"

/**
 * Extracts IDs from Medusa event payloads (supports both single object `{ id }` and array batches).
 */
function extractEventIds(data: unknown): string[] {
  const list = Array.isArray(data) ? data : [data]
  return list
    .map((entry) => (entry as { id?: string } | undefined)?.id)
    .filter((id): id is string => Boolean(id))
}

/**
 * Resolves Product IDs touched by variant/option/tag/category domain events via query.graph.
 */
async function resolveTouchedProductIds(
  container: SubscriberArgs["container"],
  eventName: string,
  ids: string[]
): Promise<string[]> {
  if (ids.length === 0) {
    return []
  }

  const [entity] = eventName.split(".")
  if (entity === "product") {
    return ids
  }

  const query = container.resolve(ContainerRegistrationKeys.QUERY)

  if (entity === "product-variant") {
    const { data } = await query.graph({
      entity: "product_variant",
      fields: ["product_id"],
      filters: { id: ids },
      withDeleted: true,
    })
    return (data as Array<{ product_id?: string | null }>)
      .map((row) => row.product_id)
      .filter((id): id is string => Boolean(id))
  }

  if (entity === "product-option") {
    const { data } = await query.graph({
      entity: "product_option",
      fields: ["product_id"],
      filters: { id: ids },
      withDeleted: true,
    })
    return (data as Array<{ product_id?: string | null }>)
      .map((row) => row.product_id)
      .filter((id): id is string => Boolean(id))
  }

  if (entity === "product-tag" || entity === "product-category") {
    const graphEntity =
      entity === "product-tag" ? "product_tag" : "product_category"
    const { data } = await query.graph({
      entity: graphEntity,
      fields: ["products.id"],
      filters: { id: ids },
      withDeleted: true,
    })
    return (
      data as Array<{ products?: Array<{ id?: string | null } | null> | null }>
    )
      .flatMap((row) => row.products ?? [])
      .map((prod) => prod?.id)
      .filter((id): id is string => Boolean(id))
  }

  return []
}

/**
 * Keeps Meilisearch product, ingredient, and goal indexes in sync with Medusa product
 * catalog mutations and Halden Science workflow events.
 */
export default async function handleMeilisearchSync({
  event,
  container,
}: SubscriberArgs<Record<string, unknown>>) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)

  try {
    if (event.name === "science.changed") {
      await syncScienceChangeInMeilisearch(
        container,
        event.data as unknown as ScienceChangedEventPayload
      )
      return
    }

    const ids = extractEventIds(event.data)
    if (ids.length === 0) {
      return
    }

    if (event.name === "product.deleted") {
      await deleteProductsFromMeilisearch(ids)
      return
    }

    const touchedProductIds = await resolveTouchedProductIds(
      container,
      event.name,
      ids
    )
    if (touchedProductIds.length > 0) {
      await syncProductsInMeilisearch(container, touchedProductIds)
    }
  } catch (err) {
    logger.warn(
      `Meilisearch sync skipped for event "${event.name}": ${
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
    "product-option.created",
    "product-option.updated",
    "product-option.deleted",
    "product-tag.updated",
    "product-tag.deleted",
    "product-category.updated",
    "product-category.deleted",
    "science.changed",
  ],
}
