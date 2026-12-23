import { model } from "@medusajs/framework/utils"
import Ingredient from "./ingredient"

/**
 * Product formula line linking a product to an ingredient, dose per serving, and study-dose benchmark.
 */
const FormulaLine = model
  .define(
    { name: "formula_line", tableName: "science_formula_line" },
    {
      id: model.id({ prefix: "fline" }).primaryKey(),
      product_id: model.text(),
      ingredient: model.belongsTo(() => Ingredient, {
        mappedBy: "formula_lines",
      }),
      amount_per_serving: model.float(),
      unit: model.text(),
      form_used: model.text().nullable(),
      study_dose: model.float().nullable(),
      is_lead: model.boolean().default(false),
      display_order: model.number().default(0),
    }
  )
  .indexes([
    {
      on: ["product_id"],
    },
  ])

export default FormulaLine
