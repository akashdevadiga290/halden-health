import type {
  AuthenticatedMedusaRequest,
  MedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import {
  adminDeleteInteractionRuleWorkflow,
  adminUpdateInteractionRuleWorkflow,
} from "../../../../../workflows/safety"
import type { AdminUpsertSafetyRuleSchema } from "../../validators"

/**
 * Updates an existing Safety InteractionRule via workflow.
 */
export async function POST(
  req: MedusaRequest<z.infer<typeof AdminUpsertSafetyRuleSchema>>,
  res: MedusaResponse
) {
  const actorId =
    (req as unknown as Partial<AuthenticatedMedusaRequest>).auth_context
      ?.actor_id ?? null

  const { result } = await adminUpdateInteractionRuleWorkflow(req.scope).run({
    input: {
      id: req.params.id,
      ...req.validatedBody,
      admin_actor_id: actorId,
    },
  })

  res.json(result)
}

/**
 * Deletes a Safety InteractionRule by ID via workflow.
 */
export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const actorId =
    (req as unknown as Partial<AuthenticatedMedusaRequest>).auth_context
      ?.actor_id ?? null

  const { result } = await adminDeleteInteractionRuleWorkflow(req.scope).run({
    input: {
      id: req.params.id,
      admin_actor_id: actorId,
    },
  })

  res.json(result)
}
