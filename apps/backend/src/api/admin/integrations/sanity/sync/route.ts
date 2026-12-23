import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { syncSanityProductsWorkflow } from "../../../../../workflows/sanity-sync"
import type { SyncSanityProductsBody } from "../../validators"

/**
 * Triggers a manual Sanity backfill or targeted product sync via workflow.
 */
export async function POST(
  req: MedusaRequest<SyncSanityProductsBody>,
  res: MedusaResponse
) {
  const { result } = await syncSanityProductsWorkflow(req.scope).run({
    input: {
      product_ids: req.validatedBody?.product_ids,
    },
  })

  res.json({ result })
}
