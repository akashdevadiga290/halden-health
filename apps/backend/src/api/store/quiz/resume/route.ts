import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { resumeQuizByTokenWorkflow } from "../../../../workflows/quiz"
import type { StoreResumeQuizQuerySchema } from "../validators"

/**
 * Resumes an in-progress encrypted quiz session from an expiring resume token link.
 */
export async function GET(
  req: MedusaRequest<unknown, z.infer<typeof StoreResumeQuizQuerySchema>>,
  res: MedusaResponse
) {
  const query = (req.validatedQuery ?? {}) as z.infer<
    typeof StoreResumeQuizQuerySchema
  >

  const { result } = await resumeQuizByTokenWorkflow(req.scope).run({
    input: {
      token: query.token,
      anonymous_id: query.anonymous_id ?? null,
    },
  })

  res.json(result)
}
