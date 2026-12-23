import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { SCIENCE_MODULE } from "../../../../modules/science"
import type ScienceModuleService from "../../../../modules/science/service"
import { createGoalWorkflow } from "../../../../workflows/science"
import type { CreateGoalSchema } from "../validators"

/**
 * Lists paginated Science health goals in the Admin API.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const science: ScienceModuleService = req.scope.resolve(SCIENCE_MODULE)
  const limit = Math.min(Number(req.query.limit ?? 50) || 50, 50)
  const offset = Math.max(Number(req.query.offset ?? 0) || 0, 0)
  const q = typeof req.query.q === "string" ? req.query.q.trim() : undefined

  const [goals, count] = await science.listAndCountGoals(
    q ? { q } : {},
    {
      take: limit,
      skip: offset,
      order: { name: "ASC" },
    }
  )

  res.json({ goals, count, limit, offset })
}

/**
 * Creates a new Science health goal via workflow.
 */
export async function POST(
  req: MedusaRequest<z.infer<typeof CreateGoalSchema>>,
  res: MedusaResponse
) {
  const { result: goal } = await createGoalWorkflow(req.scope).run({
    input: req.validatedBody,
  })
  res.status(201).json({ goal })
}
