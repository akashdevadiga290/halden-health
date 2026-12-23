import { model } from "@medusajs/framework/utils"
import Subscription from "./subscription"

/**
 * Immutable audit trail event emitted whenever a subscription is created, renewed,
 * skipped, paused, resumed, retried, updated, or cancelled.
 */
const SubscriptionEvent = model
  .define(
    { name: "subscription_event", tableName: "subscription_event" },
    {
      id: model.id({ prefix: "subev" }).primaryKey(),
      subscription: model.belongsTo(() => Subscription, {
        mappedBy: "events",
      }),
      event_type: model.text(),
      actor_type: model
        .enum(["customer", "system", "admin", "webhook"])
        .default("customer"),
      actor_id: model.text().nullable(),
      occurred_at: model.dateTime(),
      payload: model.json().nullable(),
    }
  )
  .indexes([
    {
      on: ["occurred_at"],
    },
  ])

export default SubscriptionEvent
