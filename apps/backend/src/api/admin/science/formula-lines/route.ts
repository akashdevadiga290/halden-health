import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { SCIENCE_MODULE } from "../../../../modules/science"
import {
  computeDoseComparison,
  type default as ScienceModuleService,
} from "../../../../modules/science/service"
import { createFormulaLineWorkflow } from "../../../../workflows/science"
import type { CreateFormulaLineSchema } from "../validators"

/**
 * Lists paginated Science formula lines (optionally filtered by product_id) with dose comparisons.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const science: ScienceModuleService = req.scope.resolve(SCIENCE_MODULE)
  const limit = Math.min(Number(req.query.limit ?? 50) || 50, 50)
  const offset = Math.max(Number(req.query.offset ?? 0) || 0, 0)
  const productId =
    typeof req.query.product_id === "string" ? req.query.product_id : undefined

  const [rows, count] = await science.listAndCountFormulaLines(
    productId ? { product_id: productId } : {},
    {
      take: limit,
      skip: offset,
      relations: ["ingredient"],
      order: { display_order: "ASC" },
    }
  )

  const formula_lines = rows.map((line) => ({
    ...line,
    ...computeDoseComparison(line.amount_per_serving, line.study_dose),
  }))

  res.json({ formula_lines, count, limit, offset })
}

/**
 * Creates a FormulaLine and links it to its Product via workflow.
 */
export async function POST(
  req: MedusaRequest<z.infer<typeof CreateFormulaLineSchema>>,
  res: MedusaResponse
) {
  const { result: formula_line } = await createFormulaLineWorkflow(
    req.scope
  ).run({
    input: req.validatedBody,
  })
  res.status(201).json({ formula_line })
}
