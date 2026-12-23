import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import {
  deleteReviewWorkflow,
  restoreReviewWorkflow,
  updateReviewStatusWorkflow,
} from "../../../../workflows/review"
import {
  AdminBulkReviewActionSchema,
  type AdminBulkReviewActionBody,
} from "../validators"

/**
 * Performs bulk moderation (`publish`, `draft`, `delete`, or `restore`) across selected review IDs.
 */
export async function POST(
  req: MedusaRequest<AdminBulkReviewActionBody>,
  res: MedusaResponse
) {
  const body =
    req.validatedBody ?? AdminBulkReviewActionSchema.parse(req.body ?? {})

  const results: Array<{ id: string; ok: boolean; error?: string }> = []

  for (const id of body.ids) {
    try {
      if (body.action === "delete") {
        await deleteReviewWorkflow(req.scope).run({ input: { id } })
      } else if (body.action === "restore") {
        await restoreReviewWorkflow(req.scope).run({ input: { id } })
      } else {
        await updateReviewStatusWorkflow(req.scope).run({
          input: {
            id,
            status: body.action === "publish" ? "published" : "draft",
          },
        })
      }
      results.push({ id, ok: true })
    } catch (err) {
      results.push({
        id,
        ok: false,
        error: err instanceof Error ? err.message : "Action failed.",
      })
    }
  }

  res.json({
    action: body.action,
    processed: results.filter((r) => r.ok).length,
    results,
  })
}
