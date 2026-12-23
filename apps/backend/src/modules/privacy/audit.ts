import type { MedusaContainer } from "@medusajs/framework/types"
import { PRIVACY_MODULE } from "./index"
import type PrivacyModuleService from "./service"

export type AuditActorType = "customer" | "system" | "admin" | "webhook"

export type RecordAuditLogInput = {
  actor_type?: AuditActorType
  actor_id?: string | null
  action: string
  entity_type: string
  entity_id: string
  before_state?: Record<string, unknown> | null
  after_state?: Record<string, unknown> | null
  metadata?: Record<string, unknown> | null
  occurred_at?: Date
}

export type AuditLogQueryFilters = {
  actor_id?: string
  actor_type?: AuditActorType
  action?: string
  entity_type?: string
  entity_id?: string
  from?: string | Date
  to?: string | Date
  limit?: number
  offset?: number
}

export type AuditLogRecordDTO = {
  id: string
  actor_type: AuditActorType | string
  actor_id: string | null
  action: string
  entity_type: string
  entity_id: string
  before_state: Record<string, unknown> | null
  after_state: Record<string, unknown> | null
  metadata: Record<string, unknown> | null
  occurred_at: string
}

/**
 * Escapes CSV values cleanly and mitigates spreadsheet formula injection.
 */
function escapeCsvCell(raw: unknown): string {
  const str =
    raw === null || raw === undefined
      ? ""
      : typeof raw === "string"
      ? raw
      : JSON.stringify(raw)
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`
  }
  return neutralized
}

/**
 * Writes an immutable append-only audit entry to PrivacyModuleService when registered.
 */
export async function recordPrivacyAuditLog(
  container: MedusaContainer,
  input: RecordAuditLogInput
): Promise<void> {
  const privacy = container.resolve<PrivacyModuleService>(PRIVACY_MODULE, {
    allowUnregistered: true,
  })
  if (!privacy) {
    return
  }

  await privacy.createAuditLogs({
    actor_type: input.actor_type ?? "customer",
    actor_id: input.actor_id ?? null,
    action: input.action,
    entity_type: input.entity_type,
    entity_id: input.entity_id,
    before_state: input.before_state ?? null,
    after_state: input.after_state ?? null,
    metadata: input.metadata ?? null,
    occurred_at: input.occurred_at ?? new Date(),
  })
}

/**
 * Queries append-only Privacy AuditLog records with optional actor, action, entity, and date bounds.
 */
export async function queryPrivacyAuditLogs(
  container: MedusaContainer,
  filters: AuditLogQueryFilters = {}
): Promise<{
  audit_logs: AuditLogRecordDTO[]
  count: number
  limit: number
  offset: number
}> {
  const privacy = container.resolve<PrivacyModuleService>(PRIVACY_MODULE)
  const where: Record<string, unknown> = {}

  if (filters.actor_id) {
    where.actor_id = filters.actor_id
  }
  if (filters.actor_type) {
    where.actor_type = filters.actor_type
  }
  if (filters.entity_type) {
    where.entity_type = filters.entity_type
  }
  if (filters.entity_id) {
    where.entity_id = filters.entity_id
  }

  const allMatching = await privacy.listAuditLogs(where, {
    take: 2000,
    order: { occurred_at: "DESC" },
  })

  const actionFilter = filters.action?.trim().toLowerCase() ?? ""
  const fromTime = filters.from ? new Date(filters.from).getTime() : null
  const toTime = filters.to ? new Date(filters.to).getTime() : null

  const filtered = allMatching.filter((row) => {
    if (actionFilter && !row.action.toLowerCase().includes(actionFilter)) {
      return false
    }
    const occurredMs = new Date(row.occurred_at).getTime()
    if (fromTime !== null && !Number.isNaN(fromTime) && occurredMs < fromTime) {
      return false
    }
    if (toTime !== null && !Number.isNaN(toTime) && occurredMs > toTime) {
      return false
    }
    return true
  })

  const limit = Math.min(Math.max(Number(filters.limit ?? 100) || 100, 1), 1000)
  const offset = Math.max(Number(filters.offset ?? 0) || 0, 0)
  const paged = filtered.slice(offset, offset + limit).map((row) => ({
    id: row.id,
    actor_type: row.actor_type,
    actor_id: row.actor_id ?? null,
    action: row.action,
    entity_type: row.entity_type,
    entity_id: row.entity_id,
    before_state: (row.before_state as Record<string, unknown> | null) ?? null,
    after_state: (row.after_state as Record<string, unknown> | null) ?? null,
    metadata: (row.metadata as Record<string, unknown> | null) ?? null,
    occurred_at: new Date(row.occurred_at).toISOString(),
  }))

  return {
    audit_logs: paged,
    count: filtered.length,
    limit,
    offset,
  }
}

/**
 * Formats AuditLog rows as JSON or CSV for portable compliance export.
 */
export function formatAuditLogsExport(
  logs: AuditLogRecordDTO[],
  format: "json" | "csv" = "json"
): {
  content_type: string
  filename: string
  body: string
} {
  if (format === "csv") {
    const header = [
      "id",
      "occurred_at",
      "actor_type",
      "actor_id",
      "action",
      "entity_type",
      "entity_id",
      "before_state",
      "after_state",
      "metadata",
    ].join(",")
    const rows = logs.map((log) =>
      [
        escapeCsvCell(log.id),
        escapeCsvCell(log.occurred_at),
        escapeCsvCell(log.actor_type),
        escapeCsvCell(log.actor_id),
        escapeCsvCell(log.action),
        escapeCsvCell(log.entity_type),
        escapeCsvCell(log.entity_id),
        escapeCsvCell(log.before_state),
        escapeCsvCell(log.after_state),
        escapeCsvCell(log.metadata),
      ].join(",")
    )
    return {
      content_type: "text/csv; charset=utf-8",
      filename: "privacy-audit-logs.csv",
      body: [header, ...rows].join("\n"),
    }
  }

  return {
    content_type: "application/json; charset=utf-8",
    filename: "privacy-audit-logs.json",
    body: JSON.stringify(
      {
        exported_at: new Date().toISOString(),
        count: logs.length,
        audit_logs: logs,
      },
      null,
      2
    ),
  }
}
