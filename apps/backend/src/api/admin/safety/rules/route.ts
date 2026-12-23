import type {
  AuthenticatedMedusaRequest,
  MedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { SAFETY_MODULE } from "../../../../modules/safety"
import type SafetyModuleService from "../../../../modules/safety/service"
import { adminCreateInteractionRuleWorkflow } from "../../../../workflows/safety"
import type {
  AdminListSafetyRulesQuerySchema,
  AdminUpsertSafetyRuleSchema,
} from "../validators"

/**
 * Lists paginated Safety InteractionRules for the Admin Science / Safety editor.
 */
export async function GET(
  req: MedusaRequest<unknown, z.infer<typeof AdminListSafetyRulesQuerySchema>>,
  res: MedusaResponse
) {
  const safety = req.scope.resolve<SafetyModuleService>(SAFETY_MODULE)
  const query = (req.validatedQuery ?? req.query ?? {}) as Partial<
    z.infer<typeof AdminListSafetyRulesQuerySchema>
  >

  const limit = Math.min(Number(query.limit ?? 50) || 50, 100)
  const offset = Math.max(Number(query.offset ?? 0) || 0, 0)
  const q = typeof query.q === "string" ? query.q.trim().toLowerCase() : ""
  const severity = query.severity

  const allRules = await safety.listInteractionRules(
    severity ? { severity } : {},
    { take: 1000, order: { code: "ASC" } }
  )

  const filtered = q
    ? allRules.filter(
        (r) =>
          r.code.toLowerCase().includes(q) ||
          r.ingredient_slug.toLowerCase().includes(q) ||
          r.trigger_code.toLowerCase().includes(q) ||
          r.headline.toLowerCase().includes(q)
      )
    : allRules

  res.json({
    rules: filtered.slice(offset, offset + limit),
    count: filtered.length,
    limit,
    offset,
  })
}

/**
 * Creates a new Safety InteractionRule via workflow.
 */
export async function POST(
  req: MedusaRequest<z.infer<typeof AdminUpsertSafetyRuleSchema>>,
  res: MedusaResponse
) {
  const actorId =
    (req as unknown as Partial<AuthenticatedMedusaRequest>).auth_context
      ?.actor_id ?? null

  const { result } = await adminCreateInteractionRuleWorkflow(req.scope).run({
    input: {
      ...req.validatedBody,
      admin_actor_id: actorId,
    },
  })

  res.status(201).json(result)
}
