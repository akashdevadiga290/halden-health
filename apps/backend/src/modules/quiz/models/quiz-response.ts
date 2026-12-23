import { model } from "@medusajs/framework/utils"
import Regimen from "./regimen"

/**
 * Sensitive quiz submission with field-level encrypted answers, explicit consent reference,
 * optional account/anonymous linkage, and expiring hashed resume token metadata.
 */
const QuizResponse = model
  .define(
    { name: "quiz_response", tableName: "quiz_response" },
    {
      id: model.id({ prefix: "qresp" }).primaryKey(),
      quiz_id: model.text(),
      quiz_version: model.number().default(1),
      customer_id: model.text().nullable(),
      anonymous_id: model.text().nullable(),
      consent_id: model.text(),
      status: model
        .enum(["in_progress", "completed", "stopped_under_18"])
        .default("in_progress"),
      current_step: model.number().default(1),
      encrypted_answers: model.json(),
      completed_at: model.dateTime().nullable(),
      resume_token_hash: model.text().nullable(),
      resume_token_expires_at: model.dateTime().nullable(),
      linked_at: model.dateTime().nullable(),
      regimens: model.hasMany(() => Regimen, {
        mappedBy: "response",
      }),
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
      on: ["resume_token_hash"],
    },
    {
      on: ["consent_id"],
    },
    {
      on: ["status"],
    },
  ])

export default QuizResponse
