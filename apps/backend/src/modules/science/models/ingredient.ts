import { model } from "@medusajs/framework/utils"
import EvidenceGrade from "./evidence-grade"
import FormulaLine from "./formula-line"
import Study from "./study"

/**
 * Active or supporting supplement ingredient with form rationale, source, upper limits, and allergens.
 */
const Ingredient = model
  .define(
    { name: "ingredient", tableName: "science_ingredient" },
    {
      id: model.id({ prefix: "ing" }).primaryKey(),
      slug: model.text().searchable(),
      name: model.text().searchable(),
      form: model.text(),
      why_form: model.text().nullable(),
      source: model.text(),
      description: model.text().nullable(),
      upper_limit: model.text().nullable(),
      safety_notes: model.text().nullable(),
      allergens: model
        .json()
        .default([] as unknown as Record<string, unknown>),
      formula_lines: model.hasMany(() => FormulaLine, {
        mappedBy: "ingredient",
      }),
      evidence_grades: model.hasMany(() => EvidenceGrade, {
        mappedBy: "ingredient",
      }),
      studies: model.hasMany(() => Study, {
        mappedBy: "ingredient",
      }),
    }
  )
  .indexes([
    {
      on: ["slug"],
      unique: true,
    },
  ])

export default Ingredient
