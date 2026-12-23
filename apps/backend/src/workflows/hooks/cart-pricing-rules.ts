import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import {
  createCartWorkflow,
  refreshCartItemsWorkflow,
  refreshPaymentCollectionForCartWorkflow,
} from "@medusajs/medusa/core-flows"
import { applyCartPricingRulesWorkflow } from "../pricing-rules"

/**
 * Applies Halden cart pricing rules right after a cart is created when initial items are included.
 */
createCartWorkflow.hooks.cartCreated(async ({ cart }, { container }) => {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data: carts } = await query.graph({
    entity: "cart",
    fields: ["id", "items.id"],
    filters: { id: cart.id },
  })
  const loaded = carts[0] as { id: string; items?: unknown[] } | undefined
  if (!loaded?.items?.length) {
    return
  }

  await applyCartPricingRulesWorkflow(container).run({
    input: { cart_id: cart.id },
  })

  await refreshPaymentCollectionForCartWorkflow(container).run({
    input: { cart: { id: cart.id } },
  })
})

/**
 * Re-evaluates Halden cart pricing rules on every cart refresh (item add/update/delete,
 * shipping method change, customer update, or promo update) before payment collection sync.
 */
refreshCartItemsWorkflow.hooks.beforeRefreshingPaymentCollection(
  async ({ input }, { container }) => {
    await applyCartPricingRulesWorkflow(container).run({
      input: { cart_id: input.cart_id },
    })
  }
)
