import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { exportCustomerDataWorkflow } from "../../../../../workflows/privacy"
import type { StoreCustomerDataExportQuerySchema } from "../validators"

/**
 * Exports all customer profile, consent, decrypted quiz responses, regimens,
 * subscriptions, order accounting summaries, and audit logs as portable JSON.
 */
export async function GET(
  req: AuthenticatedMedusaRequest<
    unknown,
    z.infer<typeof StoreCustomerDataExportQuerySchema>
  >,
  res: MedusaResponse
) {
  const query = (req.validatedQuery ?? {}) as Partial<
    z.infer<typeof StoreCustomerDataExportQuerySchema>
  >

  const { result } = await exportCustomerDataWorkflow(req.scope).run({
    input: {
      customer_id: req.auth_context.actor_id,
    },
  })

  if (query.download) {
    res.setHeader("Content-Type", "application/json; charset=utf-8")
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="halden-health-data-export.json"'
    )
    res.send(JSON.stringify(result, null, 2))
    return
  }

  res.json(result)
}
