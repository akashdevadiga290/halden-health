import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { REVIEW_MODULE } from "../../../../../modules/review"
import type ReviewModuleService from "../../../../../modules/review/service"
import { sendReviewRequestWorkflow } from "../../../../../workflows/review"

export type OrderReviewEmailStatus =
  | "not_sent"
  | "sent"
  | "reminder_sent"
  | "completed"

/**
 * Derives human-readable review request lifecycle state for an order.
 */
function resolveOrderReviewStatus(reqRow: {
  sent_at?: string | Date | null
  reminder_sent_at?: string | Date | null
  completed_at?: string | Date | null
} | undefined): OrderReviewEmailStatus {
  if (!reqRow) {
    return "not_sent"
  }
  if (reqRow.completed_at) {
    return "completed"
  }
  if (reqRow.reminder_sent_at) {
    return "reminder_sent"
  }
  if (reqRow.sent_at) {
    return "sent"
  }
  return "not_sent"
}

/**
 * Retrieves the review email request status and review count for an order in Medusa Admin.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const reviewService = req.scope.resolve<ReviewModuleService>(REVIEW_MODULE)
  const orderId = req.params.id

  const [requests, reviews] = await Promise.all([
    reviewService.listReviewRequests({ order_id: orderId }),
    reviewService.listReviews({ order_id: orderId }),
  ])

  const record = requests[0]
  res.json({
    order_id: orderId,
    status: resolveOrderReviewStatus(record),
    review_request: record
      ? {
          id: record.id,
          sent_at: record.sent_at,
          reminder_sent_at: record.reminder_sent_at,
          expires_at: record.expires_at,
          completed_at: record.completed_at,
        }
      : null,
    submitted_reviews_count: reviews.length,
  })
}

/**
 * Sends or resends the tokenized order review request email for an order from Medusa Admin.
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const body = (req.body ?? {}) as { reminder?: boolean }
  const { result } = await sendReviewRequestWorkflow(req.scope).run({
    input: {
      order_id: req.params.id,
      reminder: Boolean(body.reminder),
      force_resend: true,
    },
  })

  res.json(result)
}
