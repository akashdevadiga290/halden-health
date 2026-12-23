import type {
  AuthenticatedMedusaRequest,
  MedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { addRegimenToCartWorkflow } from "../../../../../workflows/quiz"
import type { StoreAddRegimenToCartSchema } from "./validators"

/**
 * Adds a customer's Safety-verified Regimen to the cart as grouped subscription lines
 * sharing cadence and regimen metadata, applying bundle + subscription pricing rules.
 */
export async function POST(
  req: MedusaRequest<z.infer<typeof StoreAddRegimenToCartSchema>>,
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

  const { result } = await addRegimenToCartWorkflow(req.scope).run({
    input: {
      cart_id: req.params.id,
      regimen_id: body.regimen_id ?? null,
      response_id: body.response_id ?? null,
      customer_id: customerId,
      anonymous_id: anonymousId,
      resume_token: body.token ?? null,
      billing_plan: body.billing_plan,
      cadence_days: body.cadence_days as 30 | 60 | 90,
      force_is_new_subscriber: body.force_is_new_subscriber,
      items_override: body.items_override,
    },
  })

  res.status(200).json(result)
}
