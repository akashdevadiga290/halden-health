import { model } from "@medusajs/framework/utils"
import Question from "./question"

/**
 * Versioned quiz definition holding the 6-step structure and active flag for Find my plan.
 */
const Quiz = model
  .define(
    { name: "quiz", tableName: "quiz_definition" },
    {
      id: model.id({ prefix: "quiz" }).primaryKey(),
      slug: model.text().searchable(),
      version: model.number().default(1),
      title: model.text(),
      description: model.text().nullable(),
      is_active: model.boolean().default(true),
      steps_config: model
        .json()
        .default([] as unknown as Record<string, unknown>),
      metadata: model.json().nullable(),
      questions: model.hasMany(() => Question, {
        mappedBy: "quiz",
      }),
    }
  )
  .indexes([
    {
      on: ["slug", "version"],
      unique: true,
    },
    {
      on: ["is_active"],
    },
  ])

export default Quiz
