import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { verifyReviewEligibilityWorkflow } from "../../../../workflows/review"

/**
 * Resolves a tokenized review-request email link into eligible order products
 * (with already-reviewed state) and a short-lived review session token.
 * @oas [get] /store/review-requests/{token}
 * operationId: GetStoreReviewRequestByToken
 * summary: Load eligible order items for a tokenized review request link
 * tags:
 *   - Store Reviews
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const { result } = await verifyReviewEligibilityWorkflow(req.scope).run({
    input: {
      token: req.params.token,
      source: "email",
    },
  })

  res.json({
    session_token: result.session_token,
    display_name_preview: result.display_name_preview,
    order: {
      display_id: result.order.display_id,
      created_at: result.order.created_at,
    },
    items: result.items,
    all_reviewed: result.all_reviewed,
  })
}
