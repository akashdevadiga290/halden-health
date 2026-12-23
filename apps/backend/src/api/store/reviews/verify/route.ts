import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { verifyReviewEligibilityWorkflow } from "../../../../workflows/review"
import {
  StoreVerifyReviewSchema,
  type StoreVerifyReviewBody,
} from "../validators"

/**
 * Extracts best client IP address for per-IP rate limiting.
 */
function resolveRequestIp(req: MedusaRequest): string {
  const fwd = req.headers["x-forwarded-for"]
  if (typeof fwd === "string" && fwd.trim()) {
    return fwd.split(",")[0].trim()
  }
  return req.ip || "unknown"
}

/**
 * Verifies order existence, email match, product containment, shipment state, and duplicate-review
 * checks (rules 1-5), returning a 30-minute signed review session token.
 * @oas [post] /store/reviews/verify
 * operationId: PostStoreReviewsVerify
 * summary: Verify buyer eligibility to write a product review
 * tags:
 *   - Store Reviews
 */
export async function POST(
  req: MedusaRequest<StoreVerifyReviewBody>,
  res: MedusaResponse
) {
  const body =
    req.validatedBody ?? StoreVerifyReviewSchema.parse(req.body ?? {})

  const { result } = await verifyReviewEligibilityWorkflow(req.scope).run({
    input: {
      order_id: body.order_id,
      email: body.email,
      product_id: body.product_id,
      source: "pdp",
      ip: resolveRequestIp(req),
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
  })
}
