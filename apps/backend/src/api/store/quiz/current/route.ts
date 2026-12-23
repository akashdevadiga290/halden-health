import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { getCurrentQuizWorkflow } from "../../../../workflows/quiz"
import type { StoreGetCurrentQuizQuerySchema } from "../validators"

/**
 * Returns the active versioned quiz and dynamically filtered questions for the 6-step flow
 * based on optional branching hints (age_range, sex, diet, and selected goals).
 */
export async function GET(
  req: MedusaRequest<unknown, z.infer<typeof StoreGetCurrentQuizQuerySchema>>,
  res: MedusaResponse
) {
  const query = (req.validatedQuery ?? {}) as z.infer<
    typeof StoreGetCurrentQuizQuerySchema
  >
  const partialAnswers: Record<string, unknown> = {}

  if (query.age_range) {
    partialAnswers.age_range = query.age_range
  }
  if (query.sex) {
    partialAnswers.sex = query.sex
  }
  if (query.diet) {
    partialAnswers.diet = query.diet
  }
  if (query.goals) {
    partialAnswers.ranked_goals = query.goals
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean)
  }

  const { result } = await getCurrentQuizWorkflow(req.scope).run({
    input: {
      partial_answers: partialAnswers,
    },
  })

  res.json(result)
}
