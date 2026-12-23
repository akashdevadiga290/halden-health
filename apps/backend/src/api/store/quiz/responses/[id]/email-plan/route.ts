import type {
  AuthenticatedMedusaRequest,
  MedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { sendQuizPlanWorkflow } from "../../../../../../workflows/quiz"
import type { StoreQuizEmailPlanSchema } from "../../../validators"

/**
 * Emails a customer their personalized supplement regimen summary via Resend / Mailpit
 * without exposing raw quiz answers.
 */
export async function POST(
  req: MedusaRequest<z.infer<typeof StoreQuizEmailPlanSchema>>,
  res: MedusaResponse
) {
  const body = req.validatedBody
  const authContext = (req as Partial<AuthenticatedMedusaRequest>).auth_context
  const customerId =
    authContext?.actor_type === "customer" ? authContext.actor_id : null
  const headerAnon = req.headers["x-anonymous-id"]
  const anonymousId =
    body.anonymous_id ??
    (typeof headerAnon === "string" && headerAnon.trim()
      ? headerAnon.trim()
      : null)

  const { result } = await sendQuizPlanWorkflow(req.scope).run({
    input: {
      response_id: req.params.id,
      email: body.email,
      customer_id: customerId,
      anonymous_id: anonymousId,
    },
  })

  res.json(result)
}
