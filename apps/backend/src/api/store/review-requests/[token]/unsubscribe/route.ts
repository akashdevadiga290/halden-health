import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { unsubscribeReviewRequestWorkflow } from "../../../../../workflows/review"

/**
 * Opts the customer owning a review-request token out of future review emails (`review_emails: false`).
 * @oas [post] /store/review-requests/{token}/unsubscribe
 * operationId: PostStoreReviewRequestUnsubscribe
 * summary: Opt out of future review request emails
 * tags:
 *   - Store Reviews
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const { result } = await unsubscribeReviewRequestWorkflow(req.scope).run({
    input: { token: req.params.token },
  })

  res.json(result)
}
