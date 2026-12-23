import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { SCIENCE_MODULE } from "../../../../../modules/science"
import type ScienceModuleService from "../../../../../modules/science/service"
import {
  deleteGoalWorkflow,
  updateGoalWorkflow,
} from "../../../../../workflows/science"
import type { UpdateGoalSchema } from "../../validators"

/**
 * Retrieves a single Science health goal by ID.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const science: ScienceModuleService = req.scope.resolve(SCIENCE_MODULE)
  const goal = await science.retrieveGoal(req.params.id)
  res.json({ goal })
}

/**
 * Updates an existing Science health goal via workflow.
 */
export async function POST(
  req: MedusaRequest<z.infer<typeof UpdateGoalSchema>>,
  res: MedusaResponse
) {
  const { result: goal } = await updateGoalWorkflow(req.scope).run({
    input: { id: req.params.id, ...req.validatedBody },
  })
  res.json({ goal })
}

/**
 * Deletes a Science health goal via workflow.
 */
export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const { result } = await deleteGoalWorkflow(req.scope).run({
    input: { id: req.params.id },
  })
  res.json(result)
}
