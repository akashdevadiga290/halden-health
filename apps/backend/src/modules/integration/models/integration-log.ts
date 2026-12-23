import { model } from "@medusajs/framework/utils"

/**
 * Persistent sync execution log for external integrations (Sanity, Resend, Shippo, etc.)
 * displayed in the Medusa Admin Integrations page for failure inspection and retries.
 */
const IntegrationLog = model
  .define(
    { name: "integration_log", tableName: "integration_log" },
    {
      id: model.id({ prefix: "ilog" }).primaryKey(),
      provider: model.text(),
      operation: model.text(),
      entity_type: model.text(),
      entity_id: model.text(),
      status: model.enum(["success", "failed", "skipped"]),
      attempts: model.number().default(1),
      error_message: model.text().nullable(),
      payload: model.json().nullable(),
      synced_at: model.dateTime(),
    }
  )
  .indexes([
    {
      on: ["provider", "status"],
    },
    {
      on: ["entity_type", "entity_id"],
    },
  ])

export default IntegrationLog
