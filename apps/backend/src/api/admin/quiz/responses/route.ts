import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { QUIZ_MODULE } from "../../../../modules/quiz"
import type QuizModuleService from "../../../../modules/quiz/service"

/**
 * Lists non-PII quiz response metadata for the support_agent role (decrypted answers
 * require the audited /support-access endpoint with an explicit reason).
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const quizService = req.scope.resolve<QuizModuleService>(QUIZ_MODULE)
  const limit = Math.min(Number(req.query.limit ?? 50) || 50, 50)
  const offset = Math.max(Number(req.query.offset ?? 0) || 0, 0)
  const statusFilter =
    typeof req.query.status === "string" && req.query.status.trim()
      ? req.query.status.trim()
      : undefined
  const customerFilter =
    typeof req.query.customer_id === "string" && req.query.customer_id.trim()
      ? req.query.customer_id.trim()
      : undefined

  const filters: Record<string, string> = {}
  if (statusFilter) {
    filters.status = statusFilter
  }
  if (customerFilter) {
    filters.customer_id = customerFilter
  }

  const [responses, count] = await quizService.listAndCountQuizResponses(
    filters,
    {
      take: limit,
      skip: offset,
      order: { created_at: "DESC" },
    }
  )

  const sanitized = responses.map((resp) => ({
    id: resp.id,
    quiz_id: resp.quiz_id,
    quiz_version: resp.quiz_version,
    customer_id: resp.customer_id ?? null,
    anonymous_id: resp.anonymous_id ?? null,
    consent_id: resp.consent_id,
    status: resp.status,
    current_step: resp.current_step,
    completed_at: resp.completed_at ?? null,
    linked_at: resp.linked_at ?? null,
    created_at:
      (resp as unknown as { created_at?: string | Date }).created_at ?? null,
  }))

  res.json({ responses: sanitized, count, limit, offset })
}
