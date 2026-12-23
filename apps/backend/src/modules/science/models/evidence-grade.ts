import { model } from "@medusajs/framework/utils"
import Goal from "./goal"
import Ingredient from "./ingredient"

/**
 * Evidence grade (A, B, C, or UNGRADED) assigned per ingredient and health-goal pair.
 */
const EvidenceGrade = model
  .define(
    { name: "evidence_grade", tableName: "science_evidence_grade" },
    {
      id: model.id({ prefix: "egrad" }).primaryKey(),
      ingredient: model.belongsTo(() => Ingredient, {
        mappedBy: "evidence_grades",
      }),
      goal: model.belongsTo(() => Goal, {
        mappedBy: "evidence_grades",
      }),
      grade: model.enum(["A", "B", "C", "UNGRADED"]),
      summary: model.text(),
      typical_study_dose: model.float().nullable(),
      typical_study_unit: model.text().nullable(),
    }
  )
  .indexes([
    {
      on: ["ingredient_id", "goal_id"],
      unique: true,
    },
  ])

export default EvidenceGrade
