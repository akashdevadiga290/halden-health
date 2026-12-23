/// <reference types="jest" />
import {
  evaluateCartPricingRules,
  HALDEN_PRICING_RULE_ORDER,
} from "../calculator"

describe("Halden Health cart pricing rules engine", () => {
  it("applies rules in the fixed order with no discounts on plain one-time single-item carts", () => {
    const res = evaluateCartPricingRules({
      currency_code: "usd",
      is_new_subscriber: true,
      items: [
        {
          id: "li_1",
          product_id: "prod_slp01",
          variant_id: "var_slp01",
          title: "Magnesium Glycinate",
          quantity: 1,
          unit_price: 28,
          metadata: { purchase_type: "one_time" },
        },
      ],
      shipping_methods: [{ id: "sm_1", amount: 5 }],
    })

    expect(res.rule_order).toEqual(HALDEN_PRICING_RULE_ORDER)
    expect(res.lines[0].base_price).toBe(28)
    expect(res.lines[0].discounts).toEqual([])
    expect(res.lines[0].total_discount).toBe(0)
    expect(res.lines[0].net_price).toBe(28)
    expect(res.free_shipping_eligible).toBe(false)
    expect(res.amount_to_free_shipping).toBe(12)
    expect(res.shipping_discount_total).toBe(0)
    expect(res.shipping_net_total).toBe(5)
  })

  it("applies 15% subscribe-and-save for returning subscribers", () => {
    const res = evaluateCartPricingRules({
      currency_code: "usd",
      is_new_subscriber: false,
      items: [
        {
          id: "li_1",
          product_id: "prod_slp01",
          variant_id: "var_slp01",
          title: "Magnesium Glycinate",
          quantity: 1,
          unit_price: 28,
          metadata: { purchase_type: "subscription" },
        },
      ],
    })

    expect(res.lines[0].base_price).toBe(28)
    expect(res.lines[0].discounts).toHaveLength(1)
    expect(res.lines[0].discounts[0]).toMatchObject({
      rule: "subscribe_and_save",
      code: "HALDEN_SUBSCRIBE_SAVE",
      rate_pct: 15,
      amount: 4.2,
    })
    expect(res.lines[0].net_price).toBe(23.8)
    expect(res.lines[0].recurring_monthly_price).toBe(23.8)
  })

  it("applies 50% first-month intro offer before 15% subscribe-and-save for new subscribers", () => {
    const res = evaluateCartPricingRules({
      currency_code: "usd",
      is_new_subscriber: true,
      items: [
        {
          id: "li_1",
          product_id: "prod_slp01",
          variant_id: "var_slp01",
          title: "Magnesium Glycinate",
          quantity: 1,
          unit_price: 28,
          metadata: { purchase_type: "subscription" },
        },
      ],
    })

    expect(res.lines[0].discounts.map((d) => d.rule)).toEqual([
      "intro_offer",
      "subscribe_and_save",
    ])
    // 28.00 -> -50% (14.00) -> 14.00 -> -15% (2.10) -> 11.90
    expect(res.lines[0].discounts[0].amount).toBe(14)
    expect(res.lines[0].discounts[1].amount).toBe(2.1)
    expect(res.lines[0].total_discount).toBe(16.1)
    expect(res.lines[0].net_price).toBe(11.9)
    expect(res.lines[0].recurring_monthly_price).toBe(23.8)
  })

  it("applies 10% bundle discount for 3+ distinct products (and not quantity 3 of 1 product)", () => {
    const qty3SingleProduct = evaluateCartPricingRules({
      currency_code: "usd",
      is_new_subscriber: false,
      items: [
        {
          id: "li_1",
          product_id: "prod_1",
          variant_id: "var_1",
          quantity: 3,
          unit_price: 20,
          metadata: { purchase_type: "one_time" },
        },
      ],
    })
    expect(qty3SingleProduct.distinct_product_count).toBe(1)
    expect(qty3SingleProduct.is_bundle).toBe(false)
    expect(qty3SingleProduct.discount_total).toBe(0)

    const threeDistinct = evaluateCartPricingRules({
      currency_code: "usd",
      is_new_subscriber: false,
      items: [
        {
          id: "li_1",
          product_id: "prod_1",
          variant_id: "var_1",
          quantity: 1,
          unit_price: 28,
          metadata: { purchase_type: "subscription" },
        },
        {
          id: "li_2",
          product_id: "prod_2",
          variant_id: "var_2",
          quantity: 1,
          unit_price: 20,
          metadata: { purchase_type: "one_time" },
        },
        {
          id: "li_3",
          product_id: "prod_3",
          variant_id: "var_3",
          quantity: 1,
          unit_price: 26,
          metadata: { purchase_type: "subscription" },
        },
      ],
      shipping_methods: [{ id: "sm_1", amount: 5 }],
    })

    expect(threeDistinct.distinct_product_count).toBe(3)
    expect(threeDistinct.is_bundle).toBe(true)
    // Line 1: 28 -> -15% (4.20) = 23.80 -> -10% (2.38) = 21.42
    expect(threeDistinct.lines[0].net_price).toBe(21.42)
    // Line 2 (one-time): 20 -> -10% (2.00) = 18.00
    expect(threeDistinct.lines[1].net_price).toBe(18)
    // Line 3: 26 -> -15% (3.90) = 22.10 -> -10% (2.21) = 19.89
    expect(threeDistinct.lines[2].net_price).toBe(19.89)
    expect(threeDistinct.net_subtotal).toBe(59.31)
    expect(threeDistinct.free_shipping_eligible).toBe(true)
    expect(threeDistinct.shipping_discount_total).toBe(5)
    expect(threeDistinct.shipping_net_total).toBe(0)
  })

  it("triggers bundle discount for quiz regimens even with fewer than 3 products", () => {
    const res = evaluateCartPricingRules({
      currency_code: "usd",
      is_new_subscriber: false,
      cart_metadata: { is_quiz_regimen: true },
      items: [
        {
          id: "li_1",
          product_id: "prod_1",
          quantity: 1,
          unit_price: 30,
          metadata: { purchase_type: "subscription" },
        },
        {
          id: "li_2",
          product_id: "prod_2",
          quantity: 1,
          unit_price: 20,
          metadata: { purchase_type: "subscription" },
        },
      ],
    })

    expect(res.is_quiz_regimen).toBe(true)
    expect(res.is_bundle).toBe(true)
    // 30 -> -15% (4.50) = 25.50 -> -10% (2.55) = 22.95
    expect(res.lines[0].net_price).toBe(22.95)
    // 20 -> -15% (3.00) = 17.00 -> -10% (1.70) = 15.30
    expect(res.lines[1].net_price).toBe(15.3)
  })

  it("applies 3-month prepaid lower monthly rate and computes 3-month cycle total", () => {
    const res = evaluateCartPricingRules({
      currency_code: "usd",
      is_new_subscriber: false,
      items: [
        {
          id: "li_1",
          product_id: "prod_1",
          quantity: 1,
          unit_price: 28,
          metadata: { purchase_type: "subscription", billing_plan: "prepaid_3m" },
        },
      ],
    })

    expect(res.lines[0].billing_plan).toBe("prepaid_3m")
    expect(res.lines[0].prepaid_months).toBe(3)
    expect(res.lines[0].discounts.map((d) => d.rule)).toEqual([
      "subscribe_and_save",
      "prepaid_3m",
    ])
    // 28.00 -> -15% (4.20) = 23.80 -> -10% (2.38) = 21.42/mo; 3 months = 64.26
    expect(res.lines[0].net_price).toBe(21.42)
    expect(res.lines[0].recurring_monthly_price).toBe(21.42)
    expect(res.lines[0].prepaid_cycle_total).toBe(64.26)
  })

  it("stacks all 5 rules in exact fixed order (new subscriber + 3+ bundle + 3m prepaid + free shipping)", () => {
    const res = evaluateCartPricingRules({
      currency_code: "usd",
      is_new_subscriber: true,
      cart_metadata: { billing_plan: "prepaid_3m" },
      items: [
        {
          id: "li_1",
          product_id: "prod_1",
          quantity: 1,
          unit_price: 40,
          metadata: { purchase_type: "subscription" },
        },
        {
          id: "li_2",
          product_id: "prod_2",
          quantity: 1,
          unit_price: 40,
          metadata: { purchase_type: "subscription" },
        },
        {
          id: "li_3",
          product_id: "prod_3",
          quantity: 1,
          unit_price: 40,
          metadata: { purchase_type: "subscription" },
        },
      ],
      shipping_methods: [{ id: "sm_1", amount: 5 }],
    })

    // Per 40.00 line:
    // 1. intro_offer (50%): -20.00 -> 20.00
    // 2. subscribe_and_save (15%): -3.00 -> 17.00
    // 3. bundle (10%): -1.70 -> 15.30
    // 4. prepaid_3m (10%): -1.53 -> 13.77
    const line = res.lines[0]
    expect(line.base_price).toBe(40)
    expect(line.discounts.map((d) => [d.rule, d.amount])).toEqual([
      ["intro_offer", 20],
      ["subscribe_and_save", 3],
      ["bundle", 1.7],
      ["prepaid_3m", 1.53],
    ])
    expect(line.total_discount).toBe(26.23)
    expect(line.net_price).toBe(13.77)

    // Total net = 3 * 13.77 = 41.31 >= $40 -> free shipping applied!
    expect(res.net_subtotal).toBe(41.31)
    expect(res.free_shipping_eligible).toBe(true)
    expect(res.shipping_discount_total).toBe(5)
    expect(res.shipping_net_total).toBe(0)
  })

  it("evaluates free shipping over $40 on net subtotal after discounts and across currencies", () => {
    // $45 subscription with 15% off drops net subtotal to $38.25 (< $40) -> NOT free shipping
    const subBelowThreshold = evaluateCartPricingRules({
      currency_code: "usd",
      is_new_subscriber: false,
      items: [
        {
          id: "li_1",
          product_id: "prod_1",
          quantity: 1,
          unit_price: 45,
          metadata: { purchase_type: "subscription" },
        },
      ],
      shipping_methods: [{ id: "sm_1", amount: 5 }],
    })
    expect(subBelowThreshold.net_subtotal).toBe(38.25)
    expect(subBelowThreshold.free_shipping_eligible).toBe(false)
    expect(subBelowThreshold.amount_to_free_shipping).toBe(1.75)
    expect(subBelowThreshold.shipping_net_total).toBe(5)

    // GBP threshold is £32, INR threshold is ₹3400
    const gbpEligible = evaluateCartPricingRules({
      currency_code: "gbp",
      is_new_subscriber: false,
      items: [
        {
          id: "li_1",
          product_id: "prod_1",
          quantity: 1,
          unit_price: 32,
          metadata: { purchase_type: "one_time" },
        },
      ],
      shipping_methods: [{ id: "sm_1", amount: 4 }],
    })
    expect(gbpEligible.free_shipping_threshold).toBe(32)
    expect(gbpEligible.free_shipping_eligible).toBe(true)
    expect(gbpEligible.shipping_net_total).toBe(0)

    const inrEligible = evaluateCartPricingRules({
      currency_code: "inr",
      is_new_subscriber: false,
      items: [
        {
          id: "li_1",
          product_id: "prod_1",
          quantity: 1,
          unit_price: 3400,
          metadata: { purchase_type: "one_time" },
        },
      ],
      shipping_methods: [{ id: "sm_1", amount: 250 }],
    })
    expect(inrEligible.free_shipping_threshold).toBe(3400)
    expect(inrEligible.free_shipping_eligible).toBe(true)
    expect(inrEligible.shipping_net_total).toBe(0)
  })
})
