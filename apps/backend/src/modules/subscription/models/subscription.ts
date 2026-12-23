import { model } from "@medusajs/framework/utils"
import SubscriptionEvent from "./subscription-event"
import SubscriptionItem from "./subscription-item"

/**
 * Customer supplement subscription entity tracking status, cadence, next renewal date,
 * saved payment provider token, prepaid window, and renewal retry state.
 */
const Subscription = model
  .define(
    { name: "subscription", tableName: "subscription" },
    {
      id: model.id({ prefix: "sub" }).primaryKey(),
      customer_id: model.text(),
      region_id: model.text(),
      sales_channel_id: model.text().nullable(),
      currency_code: model.text(),
      status: model
        .enum(["active", "skipped", "paused", "past_due", "cancelled"])
        .default("active"),
      cadence_days: model.number().default(30),
      next_renewal_at: model.dateTime(),
      payment_provider: model.text(),
      saved_payment_method_token: model.text().nullable(),
      account_holder_id: model.text().nullable(),
      prepaid_until: model.dateTime().nullable(),
      pause_until: model.dateTime().nullable(),
      skipped_until: model.dateTime().nullable(),
      shipping_address: model.json().nullable(),
      shipping_option_id: model.text().nullable(),
      retry_count: model.number().default(0),
      last_retry_at: model.dateTime().nullable(),
      origin_order_id: model.text().nullable(),
      last_order_id: model.text().nullable(),
      cancel_reason: model.text().nullable(),
      metadata: model.json().nullable(),
      items: model.hasMany(() => SubscriptionItem, {
        mappedBy: "subscription",
      }),
      events: model.hasMany(() => SubscriptionEvent, {
        mappedBy: "subscription",
      }),
    }
  )
  .indexes([
    {
      on: ["customer_id"],
    },
    {
      on: ["status", "next_renewal_at"],
    },
    {
      on: ["origin_order_id"],
    },
  ])

export default Subscription
