import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import {
  deleteStudyWorkflow,
  updateStudyWorkflow,
} from "../../../../../workflows/science"
import type { UpdateStudySchema } from "../../validators"

/**
 * Updates an existing mock clinical study via workflow.
 */
export async function POST(
  req: MedusaRequest<z.infer<typeof UpdateStudySchema>>,
  res: MedusaResponse
) {
  const { result: study } = await updateStudyWorkflow(req.scope).run({
    input: { id: req.params.id, ...req.validatedBody },
  })
  res.json({ study })
}

/**
 * Deletes a mock clinical study via workflow.
 */
export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const { result } = await deleteStudyWorkflow(req.scope).run({
    input: { id: req.params.id },
  })
  res.json(result)
}
