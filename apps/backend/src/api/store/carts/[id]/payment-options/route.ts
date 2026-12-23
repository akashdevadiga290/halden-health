import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { getCartPaymentOptionsWorkflow } from "../../../../../workflows/payment-options"

/**
 * Returns region-mapped payment methods for a cart, filtering out non-renewal-capable
 * methods (Klarna, Pay Later, UPI, Net Banking) when the cart contains subscription lines.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const { result } = await getCartPaymentOptionsWorkflow(req.scope).run({
    input: { cart_id: req.params.id },
  })

  res.setHeader("Cache-Control", "no-store, max-age=0")
  res.json(result)
}
