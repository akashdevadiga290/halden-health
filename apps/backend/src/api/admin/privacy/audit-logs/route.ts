import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { exportAuditLogsWorkflow } from "../../../../workflows/privacy"
import type { AdminAuditLogsQuerySchema } from "../validators"

/**
 * Lists paginated append-only Privacy AuditLog entries with actor, action, entity, and time filters.
 */
export async function GET(
  req: MedusaRequest<unknown, z.infer<typeof AdminAuditLogsQuerySchema>>,
  res: MedusaResponse
) {
  const query = (req.validatedQuery ?? req.query ?? {}) as Partial<
    z.infer<typeof AdminAuditLogsQuerySchema>
  >

  const { result } = await exportAuditLogsWorkflow(req.scope).run({
    input: {
      actor_id: query.actor_id,
      actor_type: query.actor_type,
      action: query.action,
      entity_type: query.entity_type,
      entity_id: query.entity_id,
      from: query.from,
      to: query.to,
      limit: query.limit,
      offset: query.offset,
      format: "json",
    },
  })

  res.json({
    audit_logs: result.audit_logs,
    count: result.count,
    limit: result.limit,
    offset: result.offset,
  })
}
