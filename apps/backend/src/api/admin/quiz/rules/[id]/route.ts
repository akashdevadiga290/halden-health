import type {
  AuthenticatedMedusaRequest,
  MedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import {
  adminDeleteRecommendationRuleWorkflow,
  adminUpsertRecommendationRuleWorkflow,
} from "../../../../../workflows/quiz"
import type { AdminUpsertRecommendationRuleSchema } from "../../validators"

/**
 * Updates an existing RecommendationRule's condition, product SKU, weight, reason, or active status.
 */
export async function POST(
  req: MedusaRequest<z.infer<typeof AdminUpsertRecommendationRuleSchema>>,
  res: MedusaResponse
) {
  const actorId =
    (req as Partial<AuthenticatedMedusaRequest>).auth_context?.actor_id ?? null

  const { result } = await adminUpsertRecommendationRuleWorkflow(req.scope).run({
    input: {
      id: req.params.id,
      ...req.validatedBody,
      admin_actor_id: actorId,
    },
  })

  res.json(result)
}

/**
 * Deletes a RecommendationRule by ID.
 */
export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const actorId =
    (req as Partial<AuthenticatedMedusaRequest>).auth_context?.actor_id ?? null

  const { result } = await adminDeleteRecommendationRuleWorkflow(req.scope).run({
    input: {
      id: req.params.id,
      admin_actor_id: actorId,
    },
  })

  res.json(result)
}
