import { model } from "@medusajs/framework/utils"

/**
 * Explicit customer or anonymous consent record captured before sensitive health
 * questionnaire responses are persisted.
 */
const ConsentRecord = model
  .define(
    { name: "consent_record", tableName: "privacy_consent_record" },
    {
      id: model.id({ prefix: "cons" }).primaryKey(),
      customer_id: model.text().nullable(),
      anonymous_id: model.text().nullable(),
      purpose: model.text(),
      version: model.text(),
      given_at: model.dateTime(),
      withdrawn_at: model.dateTime().nullable(),
      ip_hash: model.text().nullable(),
      user_agent: model.text().nullable(),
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
      on: ["purpose"],
    },
    {
      on: ["customer_id", "purpose"],
    },
  ])

export default ConsentRecord
