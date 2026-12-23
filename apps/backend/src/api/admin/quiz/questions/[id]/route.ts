import type {
  AuthenticatedMedusaRequest,
  MedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import {
  adminDeleteQuestionWorkflow,
  adminUpsertQuestionWorkflow,
} from "../../../../../workflows/quiz"
import type { AdminUpsertQuestionSchema } from "../../validators"

/**
 * Updates an existing Quiz Question and synchronizes its Options and branching rules.
 */
export async function POST(
  req: MedusaRequest<z.infer<typeof AdminUpsertQuestionSchema>>,
  res: MedusaResponse
) {
  const actorId =
    (req as Partial<AuthenticatedMedusaRequest>).auth_context?.actor_id ?? null

  const { result } = await adminUpsertQuestionWorkflow(req.scope).run({
    input: {
      id: req.params.id,
      ...req.validatedBody,
      admin_actor_id: actorId,
    },
  })

  res.json(result)
}

/**
 * Deletes a Quiz Question and all associated Option rows.
 */
export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const actorId =
    (req as Partial<AuthenticatedMedusaRequest>).auth_context?.actor_id ?? null

  const { result } = await adminDeleteQuestionWorkflow(req.scope).run({
    input: {
      id: req.params.id,
      admin_actor_id: actorId,
    },
  })

  res.json(result)
}
