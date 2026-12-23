import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { SCIENCE_MODULE } from "../../../../modules/science"
import type ScienceModuleService from "../../../../modules/science/service"
import { createCertificateWorkflow } from "../../../../workflows/science"
import type { CreateCertificateSchema } from "../validators"

/**
 * Lists paginated batch Certificates of Analysis (optionally filtered by product_id or q).
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const science: ScienceModuleService = req.scope.resolve(SCIENCE_MODULE)
  const limit = Math.min(Number(req.query.limit ?? 50) || 50, 50)
  const offset = Math.max(Number(req.query.offset ?? 0) || 0, 0)

  const filters: Record<string, string> = {}
  if (typeof req.query.q === "string" && req.query.q.trim()) {
    filters.q = req.query.q.trim()
  }
  if (typeof req.query.product_id === "string" && req.query.product_id) {
    filters.product_id = req.query.product_id
  }

  const [certificates, count] = await science.listAndCountCertificates(
    filters,
    {
      take: limit,
      skip: offset,
      order: { tested_at: "DESC" },
    }
  )

  res.json({ certificates, count, limit, offset })
}

/**
 * Creates a batch Certificate and links it to a Product via workflow.
 */
export async function POST(
  req: MedusaRequest<z.infer<typeof CreateCertificateSchema>>,
  res: MedusaResponse
) {
  const { result: certificate } = await createCertificateWorkflow(
    req.scope
  ).run({
    input: req.validatedBody,
  })
  res.status(201).json({ certificate })
}
