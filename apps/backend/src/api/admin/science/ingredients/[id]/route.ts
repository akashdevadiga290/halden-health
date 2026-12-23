import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { SCIENCE_MODULE } from "../../../../../modules/science"
import type ScienceModuleService from "../../../../../modules/science/service"
import {
  deleteIngredientWorkflow,
  updateIngredientWorkflow,
} from "../../../../../workflows/science"
import type { UpdateIngredientSchema } from "../../validators"

/**
 * Retrieves a single Science ingredient by ID.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const science: ScienceModuleService = req.scope.resolve(SCIENCE_MODULE)
  const ingredient = await science.retrieveIngredient(req.params.id)
  res.json({ ingredient })
}

/**
 * Updates an existing Science ingredient via workflow.
 */
export async function POST(
  req: MedusaRequest<z.infer<typeof UpdateIngredientSchema>>,
  res: MedusaResponse
) {
  const { result: ingredient } = await updateIngredientWorkflow(req.scope).run({
    input: { id: req.params.id, ...req.validatedBody },
  })
  res.json({ ingredient })
}

/**
 * Deletes a Science ingredient via workflow.
 */
export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const { result } = await deleteIngredientWorkflow(req.scope).run({
    input: { id: req.params.id },
  })
  res.json(result)
}
