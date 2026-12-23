import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import {
  deleteEvidenceGradeWorkflow,
  updateEvidenceGradeWorkflow,
} from "../../../../../workflows/science"
import type { UpdateEvidenceGradeSchema } from "../../validators"

/**
 * Updates an existing Science evidence grade via workflow.
 */
export async function POST(
  req: MedusaRequest<z.infer<typeof UpdateEvidenceGradeSchema>>,
  res: MedusaResponse
) {
  const { result: evidence_grade } = await updateEvidenceGradeWorkflow(
    req.scope
  ).run({
    input: { id: req.params.id, ...req.validatedBody },
  })
  res.json({ evidence_grade })
}

/**
 * Deletes a Science evidence grade via workflow.
 */
export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const { result } = await deleteEvidenceGradeWorkflow(req.scope).run({
    input: { id: req.params.id },
  })
  res.json(result)
}
