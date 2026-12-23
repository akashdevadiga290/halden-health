import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { createReviewWorkflow } from "../../../workflows/review"
import { resolveUploadedReviewFiles } from "./upload-registry"
import {
  StoreCreateReviewSchema,
  toPublicReviewPayload,
  type StoreCreateReviewBody,
} from "./validators"

/**
 * Publishes a verified buyer review (PDP or email source), associating any EXIF-stripped
 * photos uploaded during the active review session.
 * @oas [post] /store/reviews
 * operationId: PostStoreReviews
 * summary: Create a verified product review
 * tags:
 *   - Store Reviews
 */
export async function POST(
  req: MedusaRequest<StoreCreateReviewBody>,
  res: MedusaResponse
) {
  const body =
    req.validatedBody ?? StoreCreateReviewSchema.parse(req.body ?? {})

  const resolvedFromIds =
    body.image_ids.length > 0
      ? await resolveUploadedReviewFiles(req.scope, body.image_ids)
      : []

  const images =
    body.images && body.images.length > 0 ? body.images : resolvedFromIds

  const { result } = await createReviewWorkflow(req.scope).run({
    input: {
      session_token: body.session_token,
      product_id: body.product_id,
      rating: body.rating,
      title: body.title,
      body: body.body,
      tags: body.tags,
      images,
    },
  })

  res.status(201).json({
    review: toPublicReviewPayload(result),
  })
}
