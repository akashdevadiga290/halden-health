import type {
  AuthenticatedMedusaRequest,
  MedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { submitQuizResponseWorkflow } from "../../../../workflows/quiz"
import type { StoreSubmitQuizResponseSchema } from "../validators"

/**
 * Extracts optional caller IP and anonymous_id headers without logging sensitive answers.
 */
function resolveRequestActorContext(req: MedusaRequest) {
  const authContext = (req as Partial<AuthenticatedMedusaRequest>).auth_context
  const customerId =
    authContext?.actor_type === "customer" ? authContext.actor_id : null
  const headerAnon = req.headers["x-anonymous-id"]
  const anonymousIdFromHeader =
    typeof headerAnon === "string" && headerAnon.trim()
      ? headerAnon.trim()
      : null
  const forwarded = req.headers["x-forwarded-for"]
  const ip =
    typeof forwarded === "string"
      ? forwarded.split(",")[0]?.trim() ?? null
      : req.ip ?? null
  const userAgent =
    typeof req.headers["user-agent"] === "string"
      ? req.headers["user-agent"]
      : null

  return { customerId, anonymousIdFromHeader, ip, userAgent }
}

/**
 * Records explicit consent before storing field-encrypted quiz answers, enforces under-18 stoppage
 * and clinical Safety rules first, and builds a 2-4 product regimen on completion.
 */
export async function POST(
  req: MedusaRequest<z.infer<typeof StoreSubmitQuizResponseSchema>>,
  res: MedusaResponse
) {
  const body = req.validatedBody
  const { customerId, anonymousIdFromHeader, ip, userAgent } =
    resolveRequestActorContext(req)

  const { result } = await submitQuizResponseWorkflow(req.scope).run({
    input: {
      response_id: body.response_id ?? null,
      quiz_id: body.quiz_id ?? null,
      customer_id: customerId,
      anonymous_id: body.anonymous_id ?? anonymousIdFromHeader,
      consent_id: body.consent_id ?? null,
      consent: body.consent ?? null,
      ip,
      user_agent: userAgent,
      current_step: body.current_step,
      answers: body.answers ?? {},
      complete: body.complete,
      save_and_resume: body.save_and_resume,
      resume_email: body.resume_email ?? null,
    },
  })

  res.status(body.response_id ? 200 : 201).json(result)
}
