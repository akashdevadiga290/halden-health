/// <reference types="jest" />
import { asValue } from "@medusajs/framework/awilix"
import {
  ContainerRegistrationKeys,
  createMedusaContainer,
  Modules,
} from "@medusajs/framework/utils"
import { applyCartPricingRulesWorkflow } from ".."
import { HALDEN_PRICING_PROVIDER_ID } from "../../../modules/pricing-rules"
import { SUBSCRIPTION_MODULE } from "../../../modules/subscription"

/**
 * Builds an in-memory Medusa container double for testing applyCartPricingRulesWorkflow
 * without hitting Postgres, verifying adjustment persistence and promo-code preservation.
 */
function createCartPricingTestContainer(opts: {
  cart: Record<string, unknown>
  existingSubscriptions?: Array<{ id: string }>
}) {
  const setLineAdjustmentsCalls: unknown[][] = []
  const setShippingAdjustmentsCalls: unknown[][] = []
  const updatedLineItems: unknown[] = []
  const updatedCarts: unknown[] = []

  const cartModule = {
    async setLineItemAdjustments(_cartId: string, adjustments: unknown[]) {
      setLineAdjustmentsCalls.push(adjustments)
      return adjustments
    },
    async setShippingMethodAdjustments(
      _cartId: string,
      adjustments: unknown[]
    ) {
      setShippingAdjustmentsCalls.push(adjustments)
      return adjustments
    },
    async updateLineItems(updates: unknown[]) {
      updatedLineItems.push(...updates)
      return updates
    },
    async updateCarts(_cartId: string, payload: unknown) {
      updatedCarts.push(payload)
      return payload
    },
  }

  const subscriptionService = {
    async listSubscriptions() {
      return opts.existingSubscriptions ?? []
    },
  }

  const query = {
    async graph(params: { entity: string }) {
      if (params.entity === "cart") {
        return { data: [opts.cart] }
      }
      return { data: [] }
    },
  }

  const container = createMedusaContainer()
  container.register({
    [Modules.CART]: asValue(cartModule),
    [SUBSCRIPTION_MODULE]: asValue(subscriptionService),
    [ContainerRegistrationKeys.QUERY]: asValue(query),
  })

  return {
    container,
    setLineAdjustmentsCalls,
    setShippingAdjustmentsCalls,
    updatedLineItems,
    updatedCarts,
  }
}

describe("applyCartPricingRulesWorkflow", () => {
  it("persists Halden line and shipping adjustments while preserving promo-code adjustments", async () => {
    const env = createCartPricingTestContainer({
      existingSubscriptions: [], // New subscriber -> 50% intro offer applies
      cart: {
        id: "cart_test_1",
        currency_code: "usd",
        customer_id: "cus_new_1",
        email: "new@example.com",
        metadata: { is_quiz_regimen: true },
        items: [
          {
            id: "li_1",
            product_id: "prod_1",
            variant_id: "var_1",
            title: "Magnesium Glycinate",
            quantity: 1,
            unit_price: 50,
            is_tax_inclusive: false,
            metadata: { purchase_type: "subscription" },
            adjustments: [
              {
                id: "adj_promo_keep",
                code: "VIP5",
                amount: 5,
                promotion_id: "promo_1",
                provider_id: "promotion",
              },
              {
                id: "adj_halden_old",
                code: "HALDEN_SUBSCRIBE_SAVE",
                amount: 7.5,
                provider_id: HALDEN_PRICING_PROVIDER_ID,
              },
            ],
          },
          {
            id: "li_2",
            product_id: "prod_2",
            variant_id: "var_2",
            title: "Creatine Monohydrate",
            quantity: 1,
            unit_price: 30,
            is_tax_inclusive: false,
            metadata: { purchase_type: "one_time" },
            adjustments: [],
          },
        ],
        shipping_methods: [
          {
            id: "sm_1",
            amount: 5,
            is_tax_inclusive: false,
            adjustments: [],
          },
        ],
      },
    })

    const { result } = await applyCartPricingRulesWorkflow(env.container).run({
      input: { cart_id: "cart_test_1" },
    })

    // Subscription line (50): -50% (25) -> 25 -> -15% (3.75) -> 21.25 -> -10% bundle (2.13) -> 19.12
    // One-time line (30): -10% bundle (3.00) -> 27.00
    // Net subtotal = 19.12 + 27.00 = 46.12 >= $40 -> Free shipping (-$5)
    expect(result.is_new_subscriber).toBe(true)
    expect(result.is_bundle).toBe(true)
    expect(result.net_subtotal).toBe(46.12)
    expect(result.free_shipping_eligible).toBe(true)

    const savedLineAdjs = env.setLineAdjustmentsCalls[0] as Array<
      Record<string, unknown>
    >
    expect(savedLineAdjs.some((a) => a.id === "adj_promo_keep")).toBe(true)
    expect(savedLineAdjs.some((a) => a.id === "adj_halden_old")).toBe(false)
    expect(
      savedLineAdjs
        .filter((a) => a.provider_id === HALDEN_PRICING_PROVIDER_ID)
        .map((a) => [a.item_id, a.code, a.amount])
    ).toEqual([
      ["li_1", "HALDEN_INTRO_OFFER", 25],
      ["li_1", "HALDEN_SUBSCRIBE_SAVE", 3.75],
      ["li_1", "HALDEN_BUNDLE", 2.13],
      ["li_2", "HALDEN_BUNDLE", 3],
    ])

    const savedShipAdjs = env.setShippingAdjustmentsCalls[0] as Array<
      Record<string, unknown>
    >
    expect(savedShipAdjs).toHaveLength(1)
    expect(savedShipAdjs[0]).toMatchObject({
      shipping_method_id: "sm_1",
      code: "HALDEN_FREE_SHIPPING",
      amount: 5,
      provider_id: HALDEN_PRICING_PROVIDER_ID,
    })
  })

  it("withholds intro offer when customer already has an existing subscription", async () => {
    const env = createCartPricingTestContainer({
      existingSubscriptions: [{ id: "sub_existing_1" }],
      cart: {
        id: "cart_test_2",
        currency_code: "usd",
        customer_id: "cus_existing_1",
        metadata: {},
        items: [
          {
            id: "li_1",
            product_id: "prod_1",
            variant_id: "var_1",
            title: "Magnesium Glycinate",
            quantity: 1,
            unit_price: 28,
            metadata: { purchase_type: "subscription" },
            adjustments: [],
          },
        ],
        shipping_methods: [],
      },
    })

    const { result } = await applyCartPricingRulesWorkflow(env.container).run({
      input: { cart_id: "cart_test_2" },
    })

    expect(result.is_new_subscriber).toBe(false)
    expect(result.lines[0].discounts.map((d) => d.rule)).toEqual([
      "subscribe_and_save",
    ])
    expect(result.lines[0].net_price).toBe(23.8)
  })
})
