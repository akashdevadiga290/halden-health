import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { changeCustomerPasswordWorkflow } from "../../../../../workflows/auth/change-password"
import type { StoreChangeCustomerPasswordSchema } from "../validators"

/**
 * Updates the signed-in customer's email/password credentials after verifying their current password.
 */
export async function POST(
  req: AuthenticatedMedusaRequest<
    z.infer<typeof StoreChangeCustomerPasswordSchema>
  >,
  res: MedusaResponse
) {
  const { result } = await changeCustomerPasswordWorkflow(req.scope).run({
    input: {
      customer_id: req.auth_context.actor_id,
      current_password: req.validatedBody.current_password,
      new_password: req.validatedBody.new_password,
    },
  })

  res.json(result)
}
