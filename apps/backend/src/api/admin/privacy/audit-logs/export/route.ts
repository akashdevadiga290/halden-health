import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { exportAuditLogsWorkflow } from "../../../../../workflows/privacy"
import type { AdminAuditLogsExportQuerySchema } from "../../validators"

/**
 * Exports append-only Privacy AuditLog entries as downloadable JSON or CSV.
 */
export async function GET(
  req: MedusaRequest<unknown, z.infer<typeof AdminAuditLogsExportQuerySchema>>,
  res: MedusaResponse
) {
  const query = (req.validatedQuery ?? req.query ?? {}) as Partial<
    z.infer<typeof AdminAuditLogsExportQuerySchema>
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
      limit: query.limit ?? 1000,
      offset: query.offset ?? 0,
      format: query.format ?? "json",
    },
  })

  res.setHeader("Content-Type", result.export.content_type)
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${result.export.filename}"`
  )
  res.send(result.export.body)
}
