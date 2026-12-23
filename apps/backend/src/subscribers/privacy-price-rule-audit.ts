import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import {
  ContainerRegistrationKeys,
  PriceListWorkflowEvents,
  ProductVariantWorkflowEvents,
  PromotionWorkflowEvents,
} from "@medusajs/framework/utils"
import { PRIVACY_MODULE, recordPrivacyAuditLog } from "../modules/privacy"

/**
 * Resolves concise entity classification and ID from a pricing or rule event payload.
 */
function resolveEntityRef(
  eventName: string,
  data: Record<string, unknown> | undefined
): { entity_type: string; entity_id: string } {
  const rawId =
    (typeof data?.id === "string" && data.id) ||
    (Array.isArray(data?.ids) && typeof data.ids[0] === "string"
      ? data.ids[0]
      : null) ||
    "batch"

  if (eventName.startsWith("price-list")) {
    return { entity_type: "price_list", entity_id: rawId }
  }
  if (eventName.startsWith("product-variant")) {
    return { entity_type: "product_variant", entity_id: rawId }
  }
  if (eventName.startsWith("promotion")) {
    return { entity_type: "promotion_rule", entity_id: rawId }
  }
  return { entity_type: "science_or_rule", entity_id: rawId }
}

/**
 * Appends an immutable AuditLog entry whenever price lists, variant prices, promotions,
 * or science/rule records change.
 */
export default async function handlePrivacyPriceAndRuleAudit({
  event,
  container,
}: SubscriberArgs<Record<string, unknown>>) {
  if (!container.hasRegistration(PRIVACY_MODULE)) {
    return
  }

  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const { entity_type, entity_id } = resolveEntityRef(event.name, event.data)

  try {
    await recordPrivacyAuditLog(container, {
      actor_type: "admin",
      actor_id:
        typeof event.data?.actor_id === "string" ? event.data.actor_id : null,
      action: event.name,
      entity_type,
      entity_id,
      after_state: event.data ?? null,
    })
  } catch (err) {
    logger.warn(
      `Failed writing price/rule AuditLog for ${event.name}: ${
        err instanceof Error ? err.message : String(err)
      }`
    )
  }
}

export const config: SubscriberConfig = {
  event: [
    PriceListWorkflowEvents.CREATED,
    PriceListWorkflowEvents.UPDATED,
    PriceListWorkflowEvents.DELETED,
    PriceListWorkflowEvents.PRICES_ADDED,
    PriceListWorkflowEvents.PRICES_UPDATED,
    PriceListWorkflowEvents.PRICES_REMOVED,
    ProductVariantWorkflowEvents.UPDATED,
    PromotionWorkflowEvents.CREATED,
    PromotionWorkflowEvents.UPDATED,
    PromotionWorkflowEvents.DELETED,
    PromotionWorkflowEvents.RULES_UPDATED,
    "science.changed",
  ],
}
