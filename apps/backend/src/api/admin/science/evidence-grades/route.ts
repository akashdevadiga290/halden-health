import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { SCIENCE_MODULE } from "../../../../modules/science"
import type ScienceModuleService from "../../../../modules/science/service"
import { createEvidenceGradeWorkflow } from "../../../../workflows/science"
import type { CreateEvidenceGradeSchema } from "../validators"

/**
 * Lists paginated Science evidence grades (optionally filtered by ingredient_id or goal_id).
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const science: ScienceModuleService = req.scope.resolve(SCIENCE_MODULE)
  const limit = Math.min(Number(req.query.limit ?? 50) || 50, 50)
  const offset = Math.max(Number(req.query.offset ?? 0) || 0, 0)

  const filters: Record<string, string> = {}
  if (typeof req.query.ingredient_id === "string" && req.query.ingredient_id) {
    filters.ingredient_id = req.query.ingredient_id
  }
  if (typeof req.query.goal_id === "string" && req.query.goal_id) {
    filters.goal_id = req.query.goal_id
  }

  const [evidence_grades, count] = await science.listAndCountEvidenceGrades(
    filters,
    {
      take: limit,
      skip: offset,
      relations: ["ingredient", "goal"],
      order: { grade: "ASC" },
    }
  )

  res.json({ evidence_grades, count, limit, offset })
}

/**
 * Creates a new Science evidence grade via workflow.
 */
export async function POST(
  req: MedusaRequest<z.infer<typeof CreateEvidenceGradeSchema>>,
  res: MedusaResponse
) {
  const { result: evidence_grade } = await createEvidenceGradeWorkflow(
    req.scope
  ).run({
    input: req.validatedBody,
  })
  res.status(201).json({ evidence_grade })
}
