import { model } from "@medusajs/framework/utils"
import Goal from "./goal"
import Ingredient from "./ingredient"

/**
 * Fictional mock clinical study card associated with an ingredient and health goal.
 */
const Study = model.define(
  { name: "study", tableName: "science_study" },
  {
    id: model.id({ prefix: "stdy" }).primaryKey(),
    ingredient: model.belongsTo(() => Ingredient, {
      mappedBy: "studies",
    }),
    goal: model.belongsTo(() => Goal, {
      mappedBy: "studies",
    }),
    title: model.text().searchable(),
    journal: model.text(),
    year: model.number(),
    participants: model.number(),
    weeks: model.number(),
    outcome: model.text(),
    grade: model.enum(["A", "B", "C"]),
    is_demo_data: model.boolean().default(true),
  }
)

export default Study
