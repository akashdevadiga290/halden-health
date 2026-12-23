import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { retrySanityLogWorkflow } from "../../../../../../../workflows/sanity-sync"

/**
 * Retries a previously failed Sanity integration sync log entry via workflow.
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const { result } = await retrySanityLogWorkflow(req.scope).run({
    input: { log_id: req.params.id },
  })

  res.json({ result })
}
