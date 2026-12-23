import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { exportAuditLogsWorkflow } from "../../../../../workflows/privacy"
import type { StoreCustomerAuditLogsQuerySchema } from "../validators"

/**
 * Returns or downloads append-only Privacy AuditLog entries scoped to the authenticated customer.
 */
export async function GET(
  req: AuthenticatedMedusaRequest<
    unknown,
    z.infer<typeof StoreCustomerAuditLogsQuerySchema>
  >,
  res: MedusaResponse
) {
  const query = (req.validatedQuery ?? {}) as Partial<
    z.infer<typeof StoreCustomerAuditLogsQuerySchema>
  >

  const { result } = await exportAuditLogsWorkflow(req.scope).run({
    input: {
      actor_id: req.auth_context.actor_id,
      action: query.action,
      from: query.from,
      to: query.to,
      limit: query.limit,
      offset: query.offset,
      format: query.format ?? "json",
    },
  })

  if (query.download || query.format === "csv") {
    res.setHeader("Content-Type", result.export.content_type)
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${result.export.filename}"`
    )
    res.send(result.export.body)
    return
  }

  res.json({
    audit_logs: result.audit_logs,
    count: result.count,
    limit: result.limit,
    offset: result.offset,
  })
}
