import type {
  AuthenticatedMedusaRequest,
  MedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { QUIZ_MODULE } from "../../../../modules/quiz"
import type QuizModuleService from "../../../../modules/quiz/service"
import { adminUpsertRecommendationRuleWorkflow } from "../../../../workflows/quiz"
import type {
  AdminListRulesQuerySchema,
  AdminUpsertRecommendationRuleSchema,
} from "../validators"

/**
 * Lists paginated RecommendationRules in Admin with optional condition_type and search filtering.
 */
export async function GET(
  req: MedusaRequest<unknown, z.infer<typeof AdminListRulesQuerySchema>>,
  res: MedusaResponse
) {
  const quizService = req.scope.resolve<QuizModuleService>(QUIZ_MODULE)
  const query = (req.validatedQuery ?? req.query ?? {}) as Partial<
    z.infer<typeof AdminListRulesQuerySchema>
  >

  const limit = Math.min(Number(query.limit ?? 50) || 50, 100)
  const offset = Math.max(Number(query.offset ?? 0) || 0, 0)
  const conditionType =
    typeof query.condition_type === "string" && query.condition_type.trim()
      ? query.condition_type.trim()
      : undefined
  const search =
    typeof query.q === "string" && query.q.trim()
      ? query.q.trim().toLowerCase()
      : ""

  const allRules = await quizService.listRecommendationRules(
    conditionType ? { condition_type: conditionType } : {},
    { take: 1000, order: { code: "ASC" } }
  )

  const filtered = search
    ? allRules.filter(
        (r) =>
          r.code.toLowerCase().includes(search) ||
          r.condition_key.toLowerCase().includes(search) ||
          r.condition_value.toLowerCase().includes(search) ||
          r.product_sku.toLowerCase().includes(search) ||
          r.plain_reason_template.toLowerCase().includes(search)
      )
    : allRules

  const pageItems = filtered.slice(offset, offset + limit)

  res.json({
    rules: pageItems,
    count: filtered.length,
    limit,
    offset,
  })
}

/**
 * Creates a new RecommendationRule mapping quiz answers to a Halden Health SKU and reason.
 */
export async function POST(
  req: MedusaRequest<z.infer<typeof AdminUpsertRecommendationRuleSchema>>,
  res: MedusaResponse
) {
  const actorId =
    (req as Partial<AuthenticatedMedusaRequest>).auth_context?.actor_id ?? null

  const { result } = await adminUpsertRecommendationRuleWorkflow(req.scope).run({
    input: {
      ...req.validatedBody,
      admin_actor_id: actorId,
    },
  })

  res.status(201).json(result)
}
