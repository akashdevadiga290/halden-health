import type {
  AuthenticatedMedusaRequest,
  MedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { adminUpdateQuizWorkflow } from "../../../../workflows/quiz"
import type { AdminUpdateQuizSchema } from "../validators"

/**
 * Updates a Quiz version's title, description, or active status.
 */
export async function POST(
  req: MedusaRequest<z.infer<typeof AdminUpdateQuizSchema>>,
  res: MedusaResponse
) {
  const actorId =
    (req as Partial<AuthenticatedMedusaRequest>).auth_context?.actor_id ?? null

  const { result } = await adminUpdateQuizWorkflow(req.scope).run({
    input: {
      id: req.params.id,
      ...req.validatedBody,
      admin_actor_id: actorId,
    },
  })

  res.json(result)
}
