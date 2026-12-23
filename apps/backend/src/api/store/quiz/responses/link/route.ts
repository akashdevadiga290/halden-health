import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { linkQuizResponsesToCustomerWorkflow } from "../../../../../workflows/quiz"
import type { StoreLinkQuizResponsesSchema } from "../../validators"

/**
 * Links an authenticated customer account with their earlier anonymous quiz responses,
 * generated regimens, and recorded consent records.
 */
export async function POST(
  req: AuthenticatedMedusaRequest<z.infer<typeof StoreLinkQuizResponsesSchema>>,
  res: MedusaResponse
) {
  const { result } = await linkQuizResponsesToCustomerWorkflow(req.scope).run({
    input: {
      customer_id: req.auth_context.actor_id,
      anonymous_id: req.validatedBody.anonymous_id,
    },
  })

  res.json(result)
}
