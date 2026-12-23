import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { saveRegimenToAccountWorkflow } from "../../../../../../workflows/quiz"
import type { StoreSaveRegimenSchema } from "../../../validators"

/**
 * Saves a generated or edited Regimen to the authenticated customer's account
 * and links any prior anonymous quiz response and consent records.
 */
export async function POST(
  req: AuthenticatedMedusaRequest<z.infer<typeof StoreSaveRegimenSchema>>,
  res: MedusaResponse
) {
  const body = req.validatedBody ?? {}
  const headerAnon = req.headers["x-anonymous-id"]
  const anonymousId =
    body.anonymous_id ??
    (typeof headerAnon === "string" && headerAnon.trim()
      ? headerAnon.trim()
      : null)

  const { result } = await saveRegimenToAccountWorkflow(req.scope).run({
    input: {
      regimen_id: req.params.id,
      customer_id: req.auth_context.actor_id,
      anonymous_id: anonymousId,
      name: body.name ?? null,
    },
  })

  res.json(result)
}
