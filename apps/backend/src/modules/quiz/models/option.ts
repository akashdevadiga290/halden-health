import { model } from "@medusajs/framework/utils"
import Question from "./question"

/**
 * Selectable answer option for a quiz Question, with display ordering and optional branching metadata.
 */
const Option = model
  .define(
    { name: "option", tableName: "quiz_option" },
    {
      id: model.id({ prefix: "qopt" }).primaryKey(),
      question: model.belongsTo(() => Question, {
        mappedBy: "options",
      }),
      value: model.text(),
      label: model.text(),
      description: model.text().nullable(),
      display_order: model.number().default(0),
      branching_tag: model.text().nullable(),
      metadata: model.json().nullable(),
    }
  )
  .indexes([
    {
      on: ["question_id", "value"],
      unique: true,
    },
    {
      on: ["question_id", "display_order"],
    },
  ])

export default Option
