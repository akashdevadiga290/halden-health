import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { supportAccessQuizAnswersWorkflow } from "../../../../../../workflows/privacy"
import type { AdminSupportQuizAccessQuerySchema } from "../../../validators"

/**
 * Audited support/clinical read access to a customer's decrypted quiz answers,
 * requiring a reason and logging the access to the immutable Privacy AuditLog.
 */
export async function GET(
  req: AuthenticatedMedusaRequest<
    unknown,
    z.infer<typeof AdminSupportQuizAccessQuerySchema>
  >,
  res: MedusaResponse
) {
  const query = (req.validatedQuery ?? req.query ?? {}) as Partial<
    z.infer<typeof AdminSupportQuizAccessQuerySchema>
  >
  const actorId = req.auth_context?.actor_id ?? "admin_support"

  const { result } = await supportAccessQuizAnswersWorkflow(req.scope).run({
    input: {
      response_id: req.params.id,
      admin_actor_id: actorId,
      reason: query.reason ?? "",
    },
  })

  res.json(result)
}
