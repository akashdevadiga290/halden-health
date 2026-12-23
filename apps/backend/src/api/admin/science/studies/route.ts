import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { SCIENCE_MODULE } from "../../../../modules/science"
import type ScienceModuleService from "../../../../modules/science/service"
import { createStudyWorkflow } from "../../../../workflows/science"
import type { CreateStudySchema } from "../validators"

/**
 * Lists paginated mock clinical studies (optionally filtered by ingredient_id, goal_id, or q).
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const science: ScienceModuleService = req.scope.resolve(SCIENCE_MODULE)
  const limit = Math.min(Number(req.query.limit ?? 50) || 50, 50)
  const offset = Math.max(Number(req.query.offset ?? 0) || 0, 0)

  const filters: Record<string, string> = {}
  if (typeof req.query.q === "string" && req.query.q.trim()) {
    filters.q = req.query.q.trim()
  }
  if (typeof req.query.ingredient_id === "string" && req.query.ingredient_id) {
    filters.ingredient_id = req.query.ingredient_id
  }
  if (typeof req.query.goal_id === "string" && req.query.goal_id) {
    filters.goal_id = req.query.goal_id
  }

  const [studies, count] = await science.listAndCountStudies(filters, {
    take: limit,
    skip: offset,
    relations: ["ingredient", "goal"],
    order: { year: "DESC" },
  })

  res.json({ studies, count, limit, offset })
}

/**
 * Creates a new mock clinical study via workflow.
 */
export async function POST(
  req: MedusaRequest<z.infer<typeof CreateStudySchema>>,
  res: MedusaResponse
) {
  const { result: study } = await createStudyWorkflow(req.scope).run({
    input: req.validatedBody,
  })
  res.status(201).json({ study })
}
