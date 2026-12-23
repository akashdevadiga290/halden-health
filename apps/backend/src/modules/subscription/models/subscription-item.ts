import { model } from "@medusajs/framework/utils"
import Subscription from "./subscription"

/**
 * Line item inside a subscription storing product/variant identity, quantity, and pricing rule snapshot.
 */
const SubscriptionItem = model
  .define(
    { name: "subscription_item", tableName: "subscription_item" },
    {
      id: model.id({ prefix: "subi" }).primaryKey(),
      subscription: model.belongsTo(() => Subscription, {
        mappedBy: "items",
      }),
      product_id: model.text().nullable(),
      variant_id: model.text(),
      title: model.text(),
      sku: model.text().nullable(),
      quantity: model.number().default(1),
      price_rule: model.json().nullable(),
    }
  )
  .indexes([
    {
      on: ["variant_id"],
    },
    {
      on: ["sku"],
    },
  ])

export default SubscriptionItem
