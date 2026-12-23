import { model } from "@medusajs/framework/utils"

/**
 * Weighted recommendation rule mapping quiz answer conditions to a Halden Health SKU and plain reason.
 */
const RecommendationRule = model
  .define(
    { name: "recommendation_rule", tableName: "quiz_recommendation_rule" },
    {
      id: model.id({ prefix: "recr" }).primaryKey(),
      code: model.text().searchable(),
      condition_type: model.text(),
      condition_key: model.text().searchable(),
      condition_value: model.text().searchable(),
      product_sku: model.text().searchable(),
      weight: model.float().default(1),
      plain_reason_template: model.text(),
      is_active: model.boolean().default(true),
      metadata: model.json().nullable(),
    }
  )
  .indexes([
    {
      on: ["code"],
      unique: true,
    },
    {
      on: ["condition_type", "condition_key"],
    },
    {
      on: ["product_sku"],
    },
  ])

export default RecommendationRule
