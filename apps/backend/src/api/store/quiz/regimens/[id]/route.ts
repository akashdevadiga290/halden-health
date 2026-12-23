import type {
  AuthenticatedMedusaRequest,
  MedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import {
  editQuizRegimenWorkflow,
  getQuizRegimenByIdWorkflow,
} from "../../../../../workflows/quiz"
import type {
  StoreEditQuizRegimenSchema,
  StoreGetQuizRegimenQuerySchema,
} from "../../validators"

/**
 * Resolves customer and anonymous caller context from request headers/auth.
 */
function extractRegimenActor(
  req: MedusaRequest,
  fallbackAnonymousId?: string | null
) {
  const authContext = (req as Partial<AuthenticatedMedusaRequest>).auth_context
  const customerId =
    authContext?.actor_type === "customer" ? authContext.actor_id : null
  const headerAnon = req.headers["x-anonymous-id"]
  const anonymousId =
    fallbackAnonymousId ??
    (typeof headerAnon === "string" && headerAnon.trim()
      ? headerAnon.trim()
      : null)

  return { customerId, anonymousId }
}

/**
 * Retrieves an individual Regimen with daily schedule, reasons, and safety removals.
 */
export async function GET(
  req: MedusaRequest<unknown, z.infer<typeof StoreGetQuizRegimenQuerySchema>>,
  res: MedusaResponse
) {
  const query = (req.validatedQuery ?? {}) as z.infer<
    typeof StoreGetQuizRegimenQuerySchema
  >
  const { customerId, anonymousId } = extractRegimenActor(
    req,
    query.anonymous_id
  )

  const { result } = await getQuizRegimenByIdWorkflow(req.scope).run({
    input: {
      regimen_id: req.params.id,
      customer_id: customerId,
      anonymous_id: anonymousId,
      resume_token: query.token ?? null,
    },
  })

  res.json(result)
}

/**
 * Updates a Regimen before cart addition (add/remove items, resize pack, adjust timing/name),
 * re-running Safety interaction rules so unsafe products cannot be added.
 */
export async function PATCH(
  req: MedusaRequest<z.infer<typeof StoreEditQuizRegimenSchema>>,
  res: MedusaResponse
) {
  const body = req.validatedBody
  const { customerId, anonymousId } = extractRegimenActor(
    req,
    body.anonymous_id
  )

  const { result } = await editQuizRegimenWorkflow(req.scope).run({
    input: {
      regimen_id: req.params.id,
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
