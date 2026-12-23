import { model } from "@medusajs/framework/utils"
import EvidenceGrade from "./evidence-grade"
import Study from "./study"

/**
 * Health goal data model (e.g. sleep, energy, focus) with plain-language explainer and lifestyle tips.
 */
const Goal = model
  .define(
    { name: "goal", tableName: "science_goal" },
    {
      id: model.id({ prefix: "goal" }).primaryKey(),
      slug: model.text().searchable(),
      name: model.text().searchable(),
      tagline: model.text().nullable(),
      explainer: model.text(),
      lifestyle_tips: model
        .json()
        .default([] as unknown as Record<string, unknown>),
      evidence_grades: model.hasMany(() => EvidenceGrade, {
        mappedBy: "goal",
      }),
      studies: model.hasMany(() => Study, {
        mappedBy: "goal",
      }),
    }
  )
  .indexes([
    {
      on: ["slug"],
      unique: true,
    },
  ])

export default Goal
