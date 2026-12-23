import { model } from "@medusajs/framework/utils"

/**
 * Fictional third-party batch Certificate of Analysis (purity, heavy metals, microbes, potency).
 */
const Certificate = model
  .define(
    { name: "certificate", tableName: "science_certificate" },
    {
      id: model.id({ prefix: "cert" }).primaryKey(),
      batch_code: model.text().searchable(),
      product_id: model.text(),
      tested_at: model.dateTime(),
      test_results: model.json(),
      is_demo_data: model.boolean().default(true),
    }
  )
  .indexes([
    {
      on: ["batch_code"],
      unique: true,
    },
    {
      on: ["product_id"],
    },
  ])

export default Certificate
