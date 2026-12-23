import type {
  AuthenticatedMedusaRequest,
  MedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import {
  adminCreateQuizVersionWorkflow,
  adminGetQuizOverviewWorkflow,
} from "../../../workflows/quiz"
import type { AdminCreateQuizVersionSchema } from "./validators"

/**
 * Returns Quiz versions, ordered questions/options, and non-PII submission metrics
 * (never exposing customer encrypted quiz answers).
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const quizId =
    typeof req.query.quiz_id === "string" ? req.query.quiz_id.trim() : null

  const { result } = await adminGetQuizOverviewWorkflow(req.scope).run({
    input: { quiz_id: quizId },
  })

  res.json(result)
}

/**
 * Creates a new Quiz version, optionally cloning questions and options from an existing version.
 */
export async function POST(
  req: MedusaRequest<z.infer<typeof AdminCreateQuizVersionSchema>>,
  res: MedusaResponse
) {
  const actorId =
    (req as Partial<AuthenticatedMedusaRequest>).auth_context?.actor_id ?? null

  const { result } = await adminCreateQuizVersionWorkflow(req.scope).run({
    input: {
      ...req.validatedBody,
      admin_actor_id: actorId,
    },
  })

  res.status(201).json(result)
}
