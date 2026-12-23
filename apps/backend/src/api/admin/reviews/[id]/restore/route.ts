import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { restoreReviewWorkflow } from "../../../../../workflows/review"

/**
 * Restores a soft-deleted review within the 30-day undo window.
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const { result } = await restoreReviewWorkflow(req.scope).run({
    input: { id: req.params.id },
  })

  res.json({ review: result })
}
