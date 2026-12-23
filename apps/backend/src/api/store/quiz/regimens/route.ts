import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { listCustomerSavedRegimensWorkflow } from "../../../../workflows/quiz"

/**
 * Lists all saved regimens belonging to the authenticated customer account.
 */
export async function GET(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) {
  const { result } = await listCustomerSavedRegimensWorkflow(req.scope).run({
    input: {
      customer_id: req.auth_context.actor_id,
    },
  })

  res.json(result)
}
