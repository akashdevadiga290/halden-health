import {
  ContainerRegistrationKeys,
  MedusaError,
  Modules,
} from "@medusajs/framework/utils"
import {
  StepResponse,
  WorkflowResponse,
  createStep,
  createWorkflow,
} from "@medusajs/framework/workflows-sdk"
import {
  evaluateCartPricingRules,
  HALDEN_PRICING_PROVIDER_ID,
  type CartPricingEvaluationResult,
} from "../../modules/pricing-rules"
import { SUBSCRIPTION_MODULE } from "../../modules/subscription"
import type SubscriptionModuleService from "../../modules/subscription/service"

export type ApplyCartPricingLineUpdate = {
  item_id: string
  purchase_type?: "subscription" | "one_time"
  billing_plan?: "monthly" | "prepaid_3m"
  cadence_days?: number
}

export type ApplyCartPricingRulesInput = {
  cart_id: string
  force_is_new_subscriber?: boolean
  billing_plan?: "monthly" | "prepaid_3m"
  is_quiz_regimen?: boolean
  line_updates?: ApplyCartPricingLineUpdate[]
}

type CartAdjustmentRecord = {
  id: string
  code?: string | null
  amount: number
  is_tax_inclusive?: boolean
  promotion_id?: string | null
  provider_id?: string | null
  description?: string | null
}

type CartGraphSnapshot = {
  id: string
  currency_code: string
  customer_id?: string | null
  email?: string | null
  metadata?: Record<string, unknown> | null
  items?: Array<{
    id: string
    product_id?: string | null
    variant_id?: string | null
    title?: string | null
    quantity: number
    unit_price: number
    is_tax_inclusive?: boolean
    metadata?: Record<string, unknown> | null
    adjustments?: Array<CartAdjustmentRecord | null> | null
  } | null> | null
  shipping_methods?: Array<{
    id: string
    amount: number
    is_tax_inclusive?: boolean
    adjustments?: Array<CartAdjustmentRecord | null> | null
  } | null> | null
}

/**
 * Determines whether a cart belongs to a new subscriber (no existing subscriptions)
 * using explicit override, customer_id lookup, or registered email fallback.
 */
async function resolveIsNewSubscriber(
  container: Parameters<typeof applyCartPricingRulesStep>[0] extends never
    ? never
    : { resolve: (key: string) => unknown },
  cart: CartGraphSnapshot,
  override?: boolean
): Promise<boolean> {
  if (typeof override === "boolean") {
    return override
  }

  const cartMeta = cart.metadata ?? {}
  if (typeof cartMeta.force_is_new_subscriber === "boolean") {
    return cartMeta.force_is_new_subscriber
  }

  const subscriptionService = container.resolve(
    SUBSCRIPTION_MODULE
  ) as SubscriptionModuleService

  if (cart.customer_id) {
    const existing = await subscriptionService.listSubscriptions(
      { customer_id: cart.customer_id },
      { select: ["id"], take: 1 }
    )
    return existing.length === 0
  }

  if (cart.email) {
    const query = container.resolve(ContainerRegistrationKeys.QUERY) as {
      graph: (params: Record<string, unknown>) => Promise<{ data: Array<{ id: string }> }>
    }
    const { data: matchingCustomers } = await query.graph({
      entity: "customer",
      fields: ["id"],
      filters: { email: cart.email.toLowerCase(), has_account: true },
    })
    if (matchingCustomers[0]?.id) {
      const existing = await subscriptionService.listSubscriptions(
        { customer_id: matchingCustomers[0].id },
        { select: ["id"], take: 1 }
      )
      return existing.length === 0
    }
  }

  return true
}

/**
 * Step that evaluates Halden's 5 cart pricing rules in fixed order, persists
 * LineItemAdjustment and ShippingMethodAdjustment rows (preserving promo-code adjustments),
 * and writes structured per-line and cart-level breakdowns into metadata.
 */
const applyCartPricingRulesStep = createStep(
  "apply-cart-pricing-rules",
  async (
    input: ApplyCartPricingRulesInput,
    { container }
  ): Promise<StepResponse<CartPricingEvaluationResult>> => {
    const query = container.resolve(ContainerRegistrationKeys.QUERY)
    const cartModule = container.resolve(Modules.CART)

    const { data: carts } = await query.graph({
      entity: "cart",
      fields: [
        "id",
        "currency_code",
        "customer_id",
        "email",
        "metadata",
        "items.id",
        "items.product_id",
        "items.variant_id",
        "items.title",
        "items.quantity",
        "items.unit_price",
        "items.is_tax_inclusive",
        "items.metadata",
        "items.adjustments.id",
        "items.adjustments.code",
        "items.adjustments.amount",
        "items.adjustments.is_tax_inclusive",
        "items.adjustments.promotion_id",
        "items.adjustments.provider_id",
        "items.adjustments.description",
        "shipping_methods.id",
        "shipping_methods.amount",
        "shipping_methods.is_tax_inclusive",
        "shipping_methods.adjustments.id",
        "shipping_methods.adjustments.code",
        "shipping_methods.adjustments.amount",
        "shipping_methods.adjustments.is_tax_inclusive",
        "shipping_methods.adjustments.promotion_id",
        "shipping_methods.adjustments.provider_id",
        "shipping_methods.adjustments.description",
      ],
      filters: { id: input.cart_id },
    })

    const cart = carts[0] as CartGraphSnapshot | undefined
    if (!cart) {
      throw new MedusaError(
        MedusaError.Types.NOT_FOUND,
        `Cart '${input.cart_id}' was not found.`
      )
    }

    const isNewSubscriber = await resolveIsNewSubscriber(
      container,
      cart,
      input.force_is_new_subscriber
    )

    const nextCartMeta: Record<string, unknown> = { ...(cart.metadata ?? {}) }
    if (input.billing_plan !== undefined) {
      nextCartMeta.billing_plan = input.billing_plan
      nextCartMeta.prepaid_months = input.billing_plan === "prepaid_3m" ? 3 : 1
    }
    if (input.is_quiz_regimen !== undefined) {
      nextCartMeta.is_quiz_regimen = input.is_quiz_regimen
    }
    if (input.force_is_new_subscriber !== undefined) {
      nextCartMeta.force_is_new_subscriber = input.force_is_new_subscriber
    }

    const lineUpdatesById = new Map(
      (input.line_updates ?? []).map((upd) => [upd.item_id, upd])
    )

    const cleanItems = (cart.items ?? [])
      .filter((item): item is NonNullable<typeof item> => Boolean(item))
      .map((item) => {
        const upd = lineUpdatesById.get(item.id)
        if (!upd) {
          return item
        }
        const meta: Record<string, unknown> = { ...(item.metadata ?? {}) }
        if (upd.purchase_type !== undefined) {
          meta.purchase_type = upd.purchase_type
          meta.is_subscription = upd.purchase_type === "subscription"
        }
        if (upd.billing_plan !== undefined) {
          meta.billing_plan = upd.billing_plan
          meta.prepaid_months = upd.billing_plan === "prepaid_3m" ? 3 : 1
        }
        if (upd.cadence_days !== undefined) {
          meta.cadence_days = upd.cadence_days
        }
        return {
          ...item,
          metadata: meta,
        }
      })

    const cleanShippingMethods = (cart.shipping_methods ?? []).filter(
      (sm): sm is NonNullable<typeof sm> => Boolean(sm)
    )

    const evaluation = evaluateCartPricingRules({
      currency_code: cart.currency_code,
      is_new_subscriber: isNewSubscriber,
      cart_metadata: nextCartMeta,
      items: cleanItems.map((item) => ({
        id: item.id,
        product_id: item.product_id ?? null,
        variant_id: item.variant_id ?? null,
        title: item.title ?? "",
        quantity: item.quantity,
        unit_price: Number(item.unit_price),
        is_tax_inclusive: Boolean(item.is_tax_inclusive),
        metadata: item.metadata ?? null,
      })),
      shipping_methods: cleanShippingMethods.map((sm) => ({
        id: sm.id,
        amount: Number(sm.amount),
        is_tax_inclusive: Boolean(sm.is_tax_inclusive),
      })),
    })

    // Preserve any non-Halden promotion adjustments already applied on line items
    const preservedLineAdjustments = cleanItems.flatMap((item) =>
      (item.adjustments ?? [])
        .filter(
          (adj): adj is CartAdjustmentRecord =>
            Boolean(adj) && adj?.provider_id !== HALDEN_PRICING_PROVIDER_ID
        )
        .map((adj) => ({
          id: adj.id,
          item_id: item.id,
          code: adj.code ?? "PROMO",
          amount: Number(adj.amount),
          is_tax_inclusive: Boolean(adj.is_tax_inclusive),
          ...(adj.promotion_id ? { promotion_id: adj.promotion_id } : {}),
          ...(adj.provider_id ? { provider_id: adj.provider_id } : {}),
          ...(adj.description ? { description: adj.description } : {}),
        }))
    )

    const haldenLineAdjustments = evaluation.lines.flatMap((line) =>
      line.discounts.map((discount) => ({
        item_id: line.item_id,
        code: discount.code,
        description: discount.label,
        amount: discount.amount,
        is_tax_inclusive: line.is_tax_inclusive,
        provider_id: HALDEN_PRICING_PROVIDER_ID,
      }))
    )

    await cartModule.setLineItemAdjustments(cart.id, [
      ...preservedLineAdjustments,
      ...haldenLineAdjustments,
    ])

    // Preserve any non-Halden shipping adjustments and apply free-shipping adjustments when eligible
    const preservedShippingAdjustments = cleanShippingMethods.flatMap((sm) =>
      (sm.adjustments ?? [])
        .filter(
          (adj): adj is CartAdjustmentRecord =>
            Boolean(adj) && adj?.provider_id !== HALDEN_PRICING_PROVIDER_ID
        )
        .map((adj) => ({
          id: adj.id,
          shipping_method_id: sm.id,
          code: adj.code ?? "SHIPPING_PROMO",
          amount: Number(adj.amount),
          is_tax_inclusive: Boolean(adj.is_tax_inclusive),
          ...(adj.promotion_id ? { promotion_id: adj.promotion_id } : {}),
          ...(adj.provider_id ? { provider_id: adj.provider_id } : {}),
          ...(adj.description ? { description: adj.description } : {}),
        }))
    )

    const haldenShippingAdjustments = evaluation.shipping_discounts.map(
      (sd) => {
        const sm = cleanShippingMethods.find(
          (m) => m.id === sd.shipping_method_id
        )
        return {
          shipping_method_id: sd.shipping_method_id,
          code: sd.code,
          description: sd.label,
          amount: sd.amount,
          is_tax_inclusive: Boolean(sm?.is_tax_inclusive),
          provider_id: HALDEN_PRICING_PROVIDER_ID,
        }
      }
    )

    if (
      preservedShippingAdjustments.length > 0 ||
      haldenShippingAdjustments.length > 0 ||
      cleanShippingMethods.some((sm) =>
        (sm.adjustments ?? []).some(
          (adj) => adj?.provider_id === HALDEN_PRICING_PROVIDER_ID
        )
      )
    ) {
      await cartModule.setShippingMethodAdjustments(cart.id, [
        ...preservedShippingAdjustments,
        ...haldenShippingAdjustments,
      ])
    }

    // Store per-line pricing breakdowns in each line item's metadata
    if (cleanItems.length > 0) {
      await cartModule.updateLineItems(
        cleanItems.map((item) => {
          const lineBreakdown = evaluation.lines.find(
            (line) => line.item_id === item.id
          )
          return {
            id: item.id,
            metadata: {
              ...(item.metadata ?? {}),
              pricing_breakdown: lineBreakdown ?? null,
            },
          }
        })
      )
    }

    // Store overall pricing summary & line breakdowns in cart.metadata
    await cartModule.updateCarts(cart.id, {
      metadata: {
        ...nextCartMeta,
        pricing_summary: evaluation,
      },
    })

    return new StepResponse(evaluation)
  }
)

/**
 * Workflow that evaluates Halden's fixed-order pricing rules on a Medusa Cart and writes
 * adjustments plus per-line base/discount/net breakdowns.
 */
export const applyCartPricingRulesWorkflow = createWorkflow(
  "apply-cart-pricing-rules",
  function (input: ApplyCartPricingRulesInput) {
    const evaluation = applyCartPricingRulesStep(input)
    return new WorkflowResponse(evaluation)
  }
)
