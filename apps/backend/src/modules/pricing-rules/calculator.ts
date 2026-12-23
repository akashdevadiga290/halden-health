export type PricingRuleId =
  | "intro_offer"
  | "subscribe_and_save"
  | "bundle"
  | "prepaid_3m"
  | "free_shipping"

export type PricingRuleCode =
  | "HALDEN_INTRO_OFFER"
  | "HALDEN_SUBSCRIBE_SAVE"
  | "HALDEN_BUNDLE"
  | "HALDEN_PREPAID_3M"
  | "HALDEN_FREE_SHIPPING"

export const HALDEN_PRICING_PROVIDER_ID = "halden_pricing_rules"

export const HALDEN_PRICING_RULE_ORDER: readonly PricingRuleId[] = [
  "intro_offer",
  "subscribe_and_save",
  "bundle",
  "prepaid_3m",
  "free_shipping",
] as const

export const INTRO_OFFER_DISCOUNT_PCT = 50
export const SUBSCRIBE_AND_SAVE_DISCOUNT_PCT = 15
export const BUNDLE_DISCOUNT_PCT = 10
export const BUNDLE_MIN_DISTINCT_PRODUCTS = 3
export const PREPAID_3M_DISCOUNT_PCT = 10

export const FREE_SHIPPING_THRESHOLD_BY_CURRENCY: Record<string, number> = {
  usd: 40,
  gbp: 32,
  inr: 3400,
}

export type CartPricingLineInput = {
  id: string
  product_id?: string | null
  variant_id?: string | null
  title?: string | null
  quantity: number
  unit_price: number
  is_tax_inclusive?: boolean
  metadata?: Record<string, unknown> | null
}

export type CartShippingMethodInput = {
  id: string
  amount: number
  is_tax_inclusive?: boolean
}

export type CartPricingEvaluationInput = {
  currency_code: string
  is_new_subscriber: boolean
  cart_metadata?: Record<string, unknown> | null
  items: CartPricingLineInput[]
  shipping_methods?: CartShippingMethodInput[]
}

export type AppliedLineDiscount = {
  rule: Exclude<PricingRuleId, "free_shipping">
  code: Exclude<PricingRuleCode, "HALDEN_FREE_SHIPPING">
  label: string
  rate_pct: number
  amount: number
}

export type LinePricingBreakdown = {
  item_id: string
  product_id: string | null
  variant_id: string | null
  title: string
  quantity: number
  purchase_type: "subscription" | "one_time"
  billing_plan: "monthly" | "prepaid_3m"
  base_unit_price: number
  base_price: number
  discounts: AppliedLineDiscount[]
  total_discount: number
  net_unit_price: number
  net_price: number
  recurring_monthly_price: number | null
  prepaid_months: number | null
  prepaid_cycle_total: number | null
  is_tax_inclusive: boolean
}

export type AppliedShippingDiscount = {
  shipping_method_id: string
  rule: "free_shipping"
  code: "HALDEN_FREE_SHIPPING"
  label: string
  amount: number
}

export type CartPricingEvaluationResult = {
  rule_order: readonly PricingRuleId[]
  currency_code: string
  is_new_subscriber: boolean
  is_quiz_regimen: boolean
  distinct_product_count: number
  is_bundle: boolean
  free_shipping_threshold: number
  free_shipping_eligible: boolean
  amount_to_free_shipping: number
  base_subtotal: number
  discount_total: number
  net_subtotal: number
  shipping_subtotal: number
  shipping_discount_total: number
  shipping_net_total: number
  lines: LinePricingBreakdown[]
  shipping_discounts: AppliedShippingDiscount[]
}

/**
 * Rounds a currency figure cleanly to 2 decimal places avoiding binary float drift.
 */
export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

/**
 * Returns the free-shipping order threshold in the cart's currency ($40 USD equivalent).
 */
export function resolveFreeShippingThreshold(currencyCode: string): number {
  const code = currencyCode.trim().toLowerCase()
  return FREE_SHIPPING_THRESHOLD_BY_CURRENCY[code] ?? 40
}

/**
 * Determines whether a cart line is a recurring subscription line based on its metadata.
 */
export function isSubscriptionCartItem(
  metadata?: Record<string, unknown> | null
): boolean {
  if (!metadata) {
    return false
  }
  return (
    metadata.purchase_type === "subscription" ||
    metadata.is_subscription === true
  )
}

/**
 * Determines whether a cart subscription line uses the 3-month prepaid billing plan.
 */
export function isPrepaidThreeMonthLine(
  itemMetadata?: Record<string, unknown> | null,
  cartMetadata?: Record<string, unknown> | null
): boolean {
  const itemPlan = itemMetadata?.billing_plan
  const cartPlan = cartMetadata?.billing_plan
  const itemMonths = Number(itemMetadata?.prepaid_months)
  const cartMonths = Number(cartMetadata?.prepaid_months)

  return (
    itemPlan === "prepaid_3m" ||
    itemMonths === 3 ||
    cartPlan === "prepaid_3m" ||
    cartMonths === 3
  )
}

/**
 * Determines whether the cart qualifies as a quiz regimen bundle from item or cart metadata.
 */
export function hasQuizRegimenContext(
  items: CartPricingLineInput[],
  cartMetadata?: Record<string, unknown> | null
): boolean {
  if (
    Boolean(cartMetadata?.regimen_id) ||
    cartMetadata?.is_quiz_regimen === true
  ) {
    return true
  }
  return items.some(
    (item) =>
      Boolean(item.metadata?.regimen_id) ||
      item.metadata?.is_quiz_regimen === true ||
      item.metadata?.is_regimen === true
  )
}

/**
 * Counts distinct products in the cart using product_id first, then variant_id, then line id.
 */
export function countDistinctProducts(items: CartPricingLineInput[]): number {
  const seen = new Set<string>()
  for (const item of items) {
    const key = item.product_id || item.variant_id || item.id
    if (key) {
      seen.add(key)
    }
  }
  return seen.size
}

/**
 * Evaluates all 5 Halden cart pricing rules in fixed order:
 * 1. First month 50% off for new subscribers (subscription lines)
 * 2. 15% subscribe-and-save (subscription lines)
 * 3. 10% bundle discount (3+ distinct products or quiz regimen)
 * 4. 10% 3-month prepaid lower monthly rate (prepaid subscription lines)
 * 5. Free shipping over $40 USD equivalent (applied to shipping methods after line discounts)
 */
export function evaluateCartPricingRules(
  input: CartPricingEvaluationInput
): CartPricingEvaluationResult {
  const currencyCode = (input.currency_code || "usd").trim().toLowerCase()
  const items = input.items ?? []
  const shippingMethods = input.shipping_methods ?? []

  const distinctProductCount = countDistinctProducts(items)
  const isQuizRegimen = hasQuizRegimenContext(items, input.cart_metadata)
  const isBundle =
    distinctProductCount >= BUNDLE_MIN_DISTINCT_PRODUCTS || isQuizRegimen

  const lines: LinePricingBreakdown[] = items.map((item) => {
    const quantity = Math.max(1, Number(item.quantity) || 1)
    const baseUnitPrice = roundMoney(Math.max(0, Number(item.unit_price) || 0))
    const basePrice = roundMoney(baseUnitPrice * quantity)

    const isSubscription = isSubscriptionCartItem(item.metadata)
    const isPrepaid3m =
      isSubscription && isPrepaidThreeMonthLine(item.metadata, input.cart_metadata)

    const discounts: AppliedLineDiscount[] = []
    let remaining = basePrice
    let recurringBase = basePrice

    // Rule 1: First month 50% off for new subscribers on subscription lines
    if (isSubscription && input.is_new_subscriber && remaining > 0) {
      const introAmount = roundMoney(remaining * (INTRO_OFFER_DISCOUNT_PCT / 100))
      if (introAmount > 0) {
        discounts.push({
          rule: "intro_offer",
          code: "HALDEN_INTRO_OFFER",
          label: "First month 50% off (new subscriber)",
          rate_pct: INTRO_OFFER_DISCOUNT_PCT,
          amount: introAmount,
        })
        remaining = roundMoney(Math.max(0, remaining - introAmount))
      }
    }

    // Rule 2: 15% subscribe-and-save on subscription lines
    if (isSubscription && remaining > 0) {
      const subAmount = roundMoney(
        remaining * (SUBSCRIBE_AND_SAVE_DISCOUNT_PCT / 100)
      )
      if (subAmount > 0) {
        discounts.push({
          rule: "subscribe_and_save",
          code: "HALDEN_SUBSCRIBE_SAVE",
          label: "15% subscribe-and-save",
          rate_pct: SUBSCRIBE_AND_SAVE_DISCOUNT_PCT,
          amount: subAmount,
        })
        remaining = roundMoney(Math.max(0, remaining - subAmount))
      }
      const recurringSubDiscount = roundMoney(
        recurringBase * (SUBSCRIBE_AND_SAVE_DISCOUNT_PCT / 100)
      )
      recurringBase = roundMoney(Math.max(0, recurringBase - recurringSubDiscount))
    }

    // Rule 3: 10% bundle discount for 3+ distinct products or a quiz regimen
    if (isBundle && remaining > 0) {
      const bundleAmount = roundMoney(remaining * (BUNDLE_DISCOUNT_PCT / 100))
      if (bundleAmount > 0) {
        discounts.push({
          rule: "bundle",
          code: "HALDEN_BUNDLE",
          label: isQuizRegimen
            ? "10% regimen bundle discount"
            : "10% 3+ product bundle discount",
          rate_pct: BUNDLE_DISCOUNT_PCT,
          amount: bundleAmount,
        })
        remaining = roundMoney(Math.max(0, remaining - bundleAmount))
      }
      const recurringBundleDiscount = roundMoney(
        recurringBase * (BUNDLE_DISCOUNT_PCT / 100)
      )
      recurringBase = roundMoney(
        Math.max(0, recurringBase - recurringBundleDiscount)
      )
    }

    // Rule 4: 3-month prepaid plan lower monthly price (additional 10% off monthly rate)
    if (isPrepaid3m && remaining > 0) {
      const prepaidAmount = roundMoney(
        remaining * (PREPAID_3M_DISCOUNT_PCT / 100)
      )
      if (prepaidAmount > 0) {
        discounts.push({
          rule: "prepaid_3m",
          code: "HALDEN_PREPAID_3M",
          label: "10% 3-month prepaid savings",
          rate_pct: PREPAID_3M_DISCOUNT_PCT,
          amount: prepaidAmount,
        })
        remaining = roundMoney(Math.max(0, remaining - prepaidAmount))
      }
      const recurringPrepaidDiscount = roundMoney(
        recurringBase * (PREPAID_3M_DISCOUNT_PCT / 100)
      )
      recurringBase = roundMoney(
        Math.max(0, recurringBase - recurringPrepaidDiscount)
      )
    }

    const totalDiscount = roundMoney(
      discounts.reduce((sum, entry) => sum + entry.amount, 0)
    )
    const netPrice = roundMoney(Math.max(0, basePrice - totalDiscount))
    const netUnitPrice = roundMoney(netPrice / quantity)
    const recurringMonthlyPrice = isSubscription ? recurringBase : null
    const prepaidCycleTotal =
      isPrepaid3m && recurringMonthlyPrice !== null
        ? roundMoney(netPrice + recurringMonthlyPrice * 2)
        : null

    return {
      item_id: item.id,
      product_id: item.product_id ?? null,
      variant_id: item.variant_id ?? null,
      title: item.title ?? "",
      quantity,
      purchase_type: isSubscription ? "subscription" : "one_time",
      billing_plan: isPrepaid3m ? "prepaid_3m" : "monthly",
      base_unit_price: baseUnitPrice,
      base_price: basePrice,
      discounts,
      total_discount: totalDiscount,
      net_unit_price: netUnitPrice,
      net_price: netPrice,
      recurring_monthly_price: recurringMonthlyPrice,
      prepaid_months: isPrepaid3m ? 3 : null,
      prepaid_cycle_total: prepaidCycleTotal,
      is_tax_inclusive: Boolean(item.is_tax_inclusive),
    }
  })

  const baseSubtotal = roundMoney(
    lines.reduce((sum, line) => sum + line.base_price, 0)
  )
  const discountTotal = roundMoney(
    lines.reduce((sum, line) => sum + line.total_discount, 0)
  )
  const netSubtotal = roundMoney(
    lines.reduce((sum, line) => sum + line.net_price, 0)
  )

  // Rule 5: Free shipping over $40 USD equivalent (evaluated on net merchandise subtotal)
  const freeShippingThreshold = resolveFreeShippingThreshold(currencyCode)
  const freeShippingEligible = netSubtotal >= freeShippingThreshold
  const amountToFreeShipping = roundMoney(
    Math.max(0, freeShippingThreshold - netSubtotal)
  )

  const shippingSubtotal = roundMoney(
    shippingMethods.reduce(
      (sum, method) => sum + Math.max(0, Number(method.amount) || 0),
      0
    )
  )

  const shippingDiscounts: AppliedShippingDiscount[] = freeShippingEligible
    ? shippingMethods
        .filter((method) => Number(method.amount) > 0)
        .map((method) => ({
          shipping_method_id: method.id,
          rule: "free_shipping",
          code: "HALDEN_FREE_SHIPPING",
          label: `Free shipping over ${freeShippingThreshold} ${currencyCode.toUpperCase()}`,
          amount: roundMoney(Number(method.amount)),
        }))
    : []

  const shippingDiscountTotal = roundMoney(
    shippingDiscounts.reduce((sum, entry) => sum + entry.amount, 0)
  )
  const shippingNetTotal = roundMoney(
    Math.max(0, shippingSubtotal - shippingDiscountTotal)
  )

  return {
    rule_order: HALDEN_PRICING_RULE_ORDER,
    currency_code: currencyCode,
    is_new_subscriber: input.is_new_subscriber,
    is_quiz_regimen: isQuizRegimen,
    distinct_product_count: distinctProductCount,
    is_bundle: isBundle,
    free_shipping_threshold: freeShippingThreshold,
    free_shipping_eligible: freeShippingEligible,
    amount_to_free_shipping: amountToFreeShipping,
    base_subtotal: baseSubtotal,
    discount_total: discountTotal,
    net_subtotal: netSubtotal,
    shipping_subtotal: shippingSubtotal,
    shipping_discount_total: shippingDiscountTotal,
    shipping_net_total: shippingNetTotal,
    lines,
    shipping_discounts: shippingDiscounts,
  }
}
