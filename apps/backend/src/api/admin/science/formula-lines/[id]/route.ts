import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import {
  deleteFormulaLineWorkflow,
  updateFormulaLineWorkflow,
} from "../../../../../workflows/science"
import type { UpdateFormulaLineSchema } from "../../validators"

/**
 * Updates an existing FormulaLine via workflow.
 */
export async function POST(
  req: MedusaRequest<z.infer<typeof UpdateFormulaLineSchema>>,
  res: MedusaResponse
) {
  const { result: formula_line } = await updateFormulaLineWorkflow(
    req.scope
  ).run({
    input: { id: req.params.id, ...req.validatedBody },
  })
  res.json({ formula_line })
}

/**
 * Deletes a FormulaLine and unlinks it from its Product via workflow.
 */
export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const { result } = await deleteFormulaLineWorkflow(req.scope).run({
    input: { id: req.params.id },
  })
  res.json(result)
}
