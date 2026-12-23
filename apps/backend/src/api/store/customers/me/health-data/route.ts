import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { deleteCustomerHealthDataWorkflow } from "../../../../../workflows/privacy"
import type { StoreDeleteHealthDataQuerySchema } from "../validators"

/**
 * Deletes the authenticated customer's quiz responses and health profile, anonymises
 * customer and consent records, detaches Stripe & PayPal payment methods, removes the
 * person in PostHog, and preserves accounting Order records.
 */
export async function DELETE(
  req: AuthenticatedMedusaRequest<
    unknown,
    z.infer<typeof StoreDeleteHealthDataQuerySchema>
  >,
  res: MedusaResponse
) {
  const query = (req.validatedQuery ?? {}) as Partial<
    z.infer<typeof StoreDeleteHealthDataQuerySchema>
  >
  const headerAnon = req.headers["x-anonymous-id"]
  const anonymousId =
    query.anonymous_id ??
    (typeof headerAnon === "string" && headerAnon.trim()
      ? headerAnon.trim()
      : null)

  const { result } = await deleteCustomerHealthDataWorkflow(req.scope).run({
    input: {
      customer_id: req.auth_context.actor_id,
      anonymous_id: anonymousId,
    },
  })

  res.json(result)
}
