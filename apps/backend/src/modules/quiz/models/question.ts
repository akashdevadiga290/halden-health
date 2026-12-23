import { model } from "@medusajs/framework/utils"
import Option from "./option"
import Quiz from "./quiz"

/**
 * Single quiz question belonging to a versioned Quiz, with step placement and optional branching rules.
 */
const Question = model
  .define(
    { name: "question", tableName: "quiz_question" },
    {
      id: model.id({ prefix: "qst" }).primaryKey(),
      quiz: model.belongsTo(() => Quiz, {
        mappedBy: "questions",
      }),
      key: model.text().searchable(),
      step_number: model.number(),
      step_key: model.text(),
      step_label: model.text(),
      prompt: model.text(),
      help_text: model.text().nullable(),
      question_type: model
        .enum([
          "single_choice",
          "multi_choice",
          "ranked_goals",
          "boolean",
          "text",
          "number",
        ])
        .default("single_choice"),
      display_order: model.number().default(0),
      is_required: model.boolean().default(true),
      branching_rule: model.json().nullable(),
      metadata: model.json().nullable(),
      options: model.hasMany(() => Option, {
        mappedBy: "question",
      }),
    }
  )
  .indexes([
    {
      on: ["quiz_id", "key"],
      unique: true,
    },
    {
      on: ["step_number", "display_order"],
    },
  ])

export default Question
