import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import {
  deleteReviewWorkflow,
  updateReviewStatusWorkflow,
} from "../../../../workflows/review"
import {
  AdminUpdateReviewSchema,
  type AdminUpdateReviewBody,
} from "../validators"

/**
 * Updates review status (`published` | `draft`), tags, staff reply, or deletes one attached photo.
 */
export async function POST(
  req: MedusaRequest<AdminUpdateReviewBody>,
  res: MedusaResponse
) {
  const body =
    req.validatedBody ?? AdminUpdateReviewSchema.parse(req.body ?? {})

  const { result } = await updateReviewStatusWorkflow(req.scope).run({
    input: {
      id: req.params.id,
      status: body.status,
      tags: body.tags,
      reply: body.reply,
      remove_image_id: body.remove_image_id,
    },
  })

  res.json({ review: result })
}

/**
 * Soft-deletes a review (restorable for 30 days) and invalidates product review stats cache.
 */
export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const { result } = await deleteReviewWorkflow(req.scope).run({
    input: { id: req.params.id },
  })

  res.json(result)
}
