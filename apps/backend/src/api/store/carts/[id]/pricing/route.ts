import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type { z } from "@medusajs/framework/zod"
import { refreshPaymentCollectionForCartWorkflow } from "@medusajs/medusa/core-flows"
import { applyCartPricingRulesWorkflow } from "../../../../../workflows/pricing-rules"
import type { UpdateCartPricingOptionsSchema } from "./validators"

/**
 * Evaluates and returns the cart's current fixed-order pricing rules breakdown
 * (base price, each applied discount, net price per line, and free-shipping status).
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const { result: pricing } = await applyCartPricingRulesWorkflow(req.scope).run(
    {
      input: { cart_id: req.params.id },
    }
  )

  res.json({
    cart_id: req.params.id,
    pricing,
  })
}

/**
 * Updates cart or line-item subscription/prepaid options via workflow, recalculates all
 * pricing rules, refreshes the cart payment collection, and returns the breakdown.
 */
export async function POST(
  req: MedusaRequest<z.infer<typeof UpdateCartPricingOptionsSchema>>,
  res: MedusaResponse
) {
  const cartId = req.params.id
  const body = req.validatedBody

  const { result: pricing } = await applyCartPricingRulesWorkflow(req.scope).run(
    {
      input: {
        cart_id: cartId,
        billing_plan: body.billing_plan,
        is_quiz_regimen: body.is_quiz_regimen,
        force_is_new_subscriber: body.force_is_new_subscriber,
        line_updates: body.line_updates,
      },
    }
  )

  await refreshPaymentCollectionForCartWorkflow(req.scope).run({
    input: { cart: { id: cartId } },
  })

  res.json({
    cart_id: cartId,
    pricing,
  })
}
