import type {
  AuthenticatedMedusaRequest,
  MedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { QUIZ_MODULE } from "../../../../modules/quiz"
import type QuizModuleService from "../../../../modules/quiz/service"
import { adminUpsertQuestionWorkflow } from "../../../../workflows/quiz"
import type { AdminUpsertQuestionSchema } from "../validators"

/**
 * Lists questions and options for a given quiz_id (or all quizzes) ordered by step and display_order.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const quizService = req.scope.resolve<QuizModuleService>(QUIZ_MODULE)
  const quizId =
    typeof req.query.quiz_id === "string" ? req.query.quiz_id.trim() : undefined

  const questions = await quizService.listQuestions(
    quizId ? { quiz_id: quizId } : {},
    { relations: ["options"], take: 200 }
  )

  const sorted = [...questions]
    .sort((a, b) => a.step_number - b.step_number || a.display_order - b.display_order)
    .map((q) => ({
      ...q,
      options: [...((q.options as Array<{ display_order?: number }>) ?? [])].sort(
        (a, b) => (a.display_order ?? 0) - (b.display_order ?? 0)
      ),
    }))

  res.json({ questions: sorted, count: sorted.length })
}

/**
 * Creates a new Quiz Question along with its selectable Options and branching rules.
 */
export async function POST(
  req: MedusaRequest<z.infer<typeof AdminUpsertQuestionSchema>>,
  res: MedusaResponse
) {
  const actorId =
    (req as Partial<AuthenticatedMedusaRequest>).auth_context?.actor_id ?? null

  const { result } = await adminUpsertQuestionWorkflow(req.scope).run({
    input: {
      ...req.validatedBody,
      admin_actor_id: actorId,
    },
  })

  res.status(201).json(result)
}
