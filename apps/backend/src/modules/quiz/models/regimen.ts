import { model } from "@medusajs/framework/utils"
import QuizResponse from "./quiz-response"

/**
 * Personalized 2-4 product regimen produced from a quiz response after running Safety rules first,
 * with daily timing schedule, safety removals, and optional customer edits/account saving.
 */
const Regimen = model
  .define(
    { name: "regimen", tableName: "quiz_regimen" },
    {
      id: model.id({ prefix: "regm" }).primaryKey(),
      response: model.belongsTo(() => QuizResponse, {
        mappedBy: "regimens",
      }),
      customer_id: model.text().nullable(),
      anonymous_id: model.text().nullable(),
      name: model.text().nullable(),
      headline_summary: model.text(),
      items: model
        .json()
        .default([] as unknown as Record<string, unknown>),
      daily_schedule: model
        .json()
        .default({} as unknown as Record<string, unknown>),
      removed_for_safety: model
        .json()
        .default([] as unknown as Record<string, unknown>),
      safety_notices: model
        .json()
        .default([] as unknown as Record<string, unknown>),
      under_18_blocked: model.boolean().default(false),
      edited_by_customer: model.boolean().default(false),
      is_saved: model.boolean().default(false),
      saved_at: model.dateTime().nullable(),
      metadata: model.json().nullable(),
    }
  )
  .indexes([
    {
      on: ["customer_id"],
    },
    {
      on: ["anonymous_id"],
    },
    {
      on: ["customer_id", "is_saved"],
    },
  ])

export default Regimen
