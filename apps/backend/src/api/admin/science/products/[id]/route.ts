import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import type { z } from "@medusajs/framework/zod"
import { REVIEW_MODULE } from "../../../../../modules/review"
import type ReviewModuleService from "../../../../../modules/review/service"
import { SCIENCE_MODULE } from "../../../../../modules/science"
import {
  computeDoseComparison,
  type default as ScienceModuleService,
} from "../../../../../modules/science/service"
import { setProductGoalsWorkflow } from "../../../../../workflows/science"
import type { SetProductGoalsSchema } from "../../validators"

/**
 * Retrieves all Science records (linked goals, formula lines, certificates, reviews) for a Product.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const science: ScienceModuleService = req.scope.resolve(SCIENCE_MODULE)
  const reviewService: ReviewModuleService = req.scope.resolve(REVIEW_MODULE)
  const productId = req.params.id

  const [{ data: products }, rawLines, certificates, [reviews, reviewCount]] =
    await Promise.all([
      query.graph({
        entity: "product",
        fields: ["id", "title", "handle", "goals.id", "goals.name", "goals.slug"],
        filters: { id: productId },
      }),
      science.listFormulaLines(
        { product_id: productId },
        { relations: ["ingredient"], order: { display_order: "ASC" } }
      ),
      science.listCertificates(
        { product_id: productId },
        { order: { tested_at: "DESC" } }
      ),
      reviewService.listAndCountReviews(
        { product_id: productId },
        { take: 15, order: { reviewed_at: "DESC" } }
      ),
    ])

  const product = products[0] as
    | { goals?: ({ id: string; name: string; slug: string } | null)[] }
    | undefined

  const goals = (product?.goals ?? []).filter(Boolean)
  const formula_lines = rawLines.map((line) => ({
    ...line,
    ...computeDoseComparison(line.amount_per_serving, line.study_dose),
  }))

  res.json({
    product_id: productId,
    goals,
    formula_lines,
    certificates,
    reviews,
    review_count: reviewCount,
  })
}

/**
 * Replaces the Science Goals linked to a Medusa Product via workflow.
 */
export async function POST(
  req: MedusaRequest<z.infer<typeof SetProductGoalsSchema>>,
  res: MedusaResponse
) {
  const { result } = await setProductGoalsWorkflow(req.scope).run({
    input: {
      product_id: req.params.id,
      goal_ids: req.validatedBody.goal_ids,
    },
  })
  res.json(result)
}
