import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import {
  deleteCertificateWorkflow,
  updateCertificateWorkflow,
} from "../../../../../workflows/science"
import type { UpdateCertificateSchema } from "../../validators"

/**
 * Updates an existing batch Certificate via workflow.
 */
export async function POST(
  req: MedusaRequest<z.infer<typeof UpdateCertificateSchema>>,
  res: MedusaResponse
) {
  const { result: certificate } = await updateCertificateWorkflow(
    req.scope
  ).run({
    input: { id: req.params.id, ...req.validatedBody },
  })
  res.json({ certificate })
}

/**
 * Deletes a batch Certificate and unlinks it from its Product via workflow.
 */
export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const { result } = await deleteCertificateWorkflow(req.scope).run({
    input: { id: req.params.id },
  })
  res.json(result)
}
