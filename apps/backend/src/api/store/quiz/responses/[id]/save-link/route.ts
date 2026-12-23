import type {
  AuthenticatedMedusaRequest,
  MedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { sendQuizSaveLinkWorkflow } from "../../../../../../workflows/quiz"
import type { StoreQuizSaveLinkSchema } from "../../../validators"

/**
 * Issues an expiring hashed save-and-resume token for an existing quiz response and sends
 * the resume link via Resend without logging any quiz answer contents.
 */
export async function POST(
  req: MedusaRequest<z.infer<typeof StoreQuizSaveLinkSchema>>,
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

  const { result } = await sendQuizSaveLinkWorkflow(req.scope).run({
    input: {
      response_id: req.params.id,
      email: body.email,
      customer_id: customerId,
      anonymous_id: anonymousId,
    },
  })

  res.json(result)
}
