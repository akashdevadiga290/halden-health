import { model } from "@medusajs/framework/utils"

/**
 * Immutable 12-month governance audit log tracking actor, action, entity,
 * before/after state snapshots, and timestamp across subscriptions, rules, and auth.
 */
const AuditLog = model
  .define(
    { name: "audit_log", tableName: "privacy_audit_log" },
    {
      id: model.id({ prefix: "alog" }).primaryKey(),
      actor_type: model
        .enum(["customer", "system", "admin", "webhook"])
        .default("customer"),
      actor_id: model.text().nullable(),
      action: model.text(),
      entity_type: model.text(),
      entity_id: model.text(),
      before_state: model.json().nullable(),
      after_state: model.json().nullable(),
      metadata: model.json().nullable(),
      occurred_at: model.dateTime(),
    }
  )
  .indexes([
    {
      on: ["entity_type", "entity_id"],
    },
    {
      on: ["actor_id"],
    },
    {
      on: ["occurred_at"],
    },
  ])

export default AuditLog
