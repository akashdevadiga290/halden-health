import type {
  AuthenticatedMedusaRequest,
  MedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import {
  editQuizRegimenWorkflow,
  getQuizRegimenWorkflow,
} from "../../../../../../workflows/quiz"
import type {
  StoreEditQuizRegimenSchema,
  StoreGetQuizRegimenQuerySchema,
} from "../../../validators"

/**
 * Returns the personalized Safety-checked 2-4 product regimen for an authorized quiz response.
 */
export async function GET(
  req: MedusaRequest<unknown, z.infer<typeof StoreGetQuizRegimenQuerySchema>>,
  res: MedusaResponse
) {
  const query = (req.validatedQuery ?? {}) as z.infer<
    typeof StoreGetQuizRegimenQuerySchema
  >
  const authContext = (req as Partial<AuthenticatedMedusaRequest>).auth_context
  const customerId =
    authContext?.actor_type === "customer" ? authContext.actor_id : null
  const headerAnon = req.headers["x-anonymous-id"]
  const anonymousId =
    query.anonymous_id ??
    (typeof headerAnon === "string" && headerAnon.trim()
      ? headerAnon.trim()
      : null)

  const { result } = await getQuizRegimenWorkflow(req.scope).run({
    input: {
      response_id: req.params.id,
      customer_id: customerId,
      anonymous_id: anonymousId,
      resume_token: query.token ?? null,
    },
  })

  res.json(result)
}

/**
 * Edits the regimen associated with a quiz response before adding to cart,
 * re-running Safety interaction rules on the resulting product list.
 */
export async function PATCH(
  req: MedusaRequest<z.infer<typeof StoreEditQuizRegimenSchema>>,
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

  const { result } = await editQuizRegimenWorkflow(req.scope).run({
    input: {
      response_id: req.params.id,
      customer_id: customerId,
      anonymous_id: anonymousId,
      resume_token: body.token ?? null,
      name: body.name,
      remove_skus: body.remove_skus,
      remove_product_ids: body.remove_product_ids,
      add_skus: body.add_skus,
      add_product_ids: body.add_product_ids,
      item_updates: body.item_updates,
    },
  })

  res.json(result)
}
