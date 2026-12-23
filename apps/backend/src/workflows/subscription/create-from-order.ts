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
import { SUBSCRIPTION_MODULE } from "../../modules/subscription"
import { extractSavedPaymentDetails } from "../../modules/subscription/providers"
import type SubscriptionModuleService from "../../modules/subscription/service"
import {
  computeNextRenewalDate,
  normalizeSubscriptionProviderId,
} from "../../modules/subscription/state-machine"

export type CreateSubscriptionFromOrderInput = {
  order_id: string
  payment_provider?: string
  saved_payment_method_token?: string | null
  account_holder_id?: string | null
  cadence_days?: number
}

type OrderItemSnapshot = {
  id: string
  product_id?: string | null
  variant_id?: string | null
  variant_sku?: string | null
  title: string
  quantity: number
  unit_price: number
  metadata?: Record<string, unknown> | null
}

type OrderSnapshot = {
  id: string
  customer_id?: string | null
  region_id?: string | null
  sales_channel_id?: string | null
  currency_code: string
  metadata?: Record<string, unknown> | null
  shipping_address?: Record<string, unknown> | null
  shipping_methods?: Array<{ shipping_option_id?: string | null } | null> | null
  items?: Array<OrderItemSnapshot | null> | null
  payment_collections?: Array<{
    payments?: Array<{
      id?: string
      provider_id?: string
      data?: Record<string, unknown> | null
    } | null> | null
    payment_sessions?: Array<{
      id?: string
      provider_id?: string
      data?: Record<string, unknown> | null
    } | null> | null
  } | null> | null
}

/**
 * Resolves whether an order line item represents a recurring subscription item.
 */
function isSubscriptionOrderItem(item: OrderItemSnapshot): boolean {
  const meta = item.metadata ?? {}
  if (meta.purchase_type === "subscription" || meta.is_subscription === true) {
    return true
  }
  return false
}

/**
 * Extracts the integer cadence in days (30, 60, or 90) from order line metadata or workflow defaults.
 */
function resolveItemCadenceDays(
  item: OrderItemSnapshot,
  fallbackCadence = 30
): number {
  const raw = item.metadata?.cadence_days
  const parsed = typeof raw === "number" ? raw : Number(raw)
  if (Number.isInteger(parsed) && parsed > 0) {
    return parsed
  }
  return fallbackCadence
}

/**
 * Step that inspects a placed Medusa Order, filters subscription items, extracts saved payment
 * credentials, creates grouped Subscriptions + Items + initial Event, and links Customer & Order.
 */
const createSubscriptionsFromOrderStep = createStep(
  "create-subscriptions-from-order",
  async (input: CreateSubscriptionFromOrderInput, { container }) => {
    const query = container.resolve(ContainerRegistrationKeys.QUERY)
    const link = container.resolve(ContainerRegistrationKeys.LINK)
    const subscriptionService =
      container.resolve<SubscriptionModuleService>(SUBSCRIPTION_MODULE)

    const { data: orders } = await query.graph({
      entity: "order",
      fields: [
        "id",
        "customer_id",
        "region_id",
        "sales_channel_id",
        "currency_code",
        "metadata",
        "shipping_address.*",
        "shipping_methods.shipping_option_id",
        "items.id",
        "items.product_id",
        "items.variant_id",
        "items.variant_sku",
        "items.title",
        "items.quantity",
        "items.unit_price",
        "items.metadata",
        "payment_collections.id",
        "payment_collections.payments.id",
        "payment_collections.payments.provider_id",
        "payment_collections.payments.data",
        "payment_collections.payment_sessions.id",
        "payment_collections.payment_sessions.provider_id",
        "payment_collections.payment_sessions.data",
      ],
      filters: { id: input.order_id },
    })

    const order = orders[0] as OrderSnapshot | undefined
    if (!order) {
      throw new MedusaError(
        MedusaError.Types.NOT_FOUND,
        `Order '${input.order_id}' was not found.`
      )
    }

    // Never spawn new subscriptions from a recurring renewal order
    if (order.metadata?.is_subscription_renewal === true) {
      return new StepResponse([] as unknown[], [])
    }

    // Idempotency: if this order already created subscriptions, return them without duplicating
    const existingForOrder = await subscriptionService.listSubscriptions(
      { origin_order_id: order.id },
      { relations: ["items", "events"] }
    )
    if (existingForOrder.length > 0) {
      return new StepResponse(existingForOrder, [])
    }

    const subscriptionLines = (order.items ?? []).filter(
      (item): item is OrderItemSnapshot =>
        Boolean(item) && isSubscriptionOrderItem(item as OrderItemSnapshot)
    )

    if (subscriptionLines.length === 0) {
      return new StepResponse([] as unknown[], [])
    }

    if (!order.customer_id) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        `Order '${order.id}' has subscription items but no customer_id.`
      )
    }

    if (!order.region_id) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        `Order '${order.id}' has subscription items but no region_id.`
      )
    }

    const { data: customers } = await query.graph({
      entity: "customer",
      fields: [
        "id",
        "account_holders.id",
        "account_holders.provider_id",
        "account_holders.external_id",
        "account_holders.data",
      ],
      filters: { id: order.customer_id },
    })

    const accountHolders =
      (
        customers[0] as
          | {
              account_holders?: Array<{
                id?: string
                provider_id?: string
                external_id?: string
                data?: Record<string, unknown> | null
              } | null>
            }
          | undefined
      )?.account_holders ?? []

    const extracted = extractSavedPaymentDetails(
      order.payment_collections,
      accountHolders
    )

    const paymentProvider = input.payment_provider
      ? normalizeSubscriptionProviderId(input.payment_provider)
      : extracted.payment_provider
    let savedMethodToken =
      input.saved_payment_method_token !== undefined
        ? input.saved_payment_method_token
        : extracted.saved_payment_method_token
    const accountHolderId =
      input.account_holder_id !== undefined
        ? input.account_holder_id
        : extracted.account_holder_id

    // Fallback to querying provider saved payment methods via Medusa Payment module when holder exists
    if (!savedMethodToken && accountHolderId && paymentProvider !== "pp_system_default") {
      try {
        const paymentModule = container.resolve(Modules.PAYMENT)
        const matchingHolder = accountHolders.find(
          (holder) => holder?.id === accountHolderId
        )
        if (matchingHolder?.data) {
          const methods = await paymentModule.listPaymentMethods({
            provider_id: paymentProvider,
            context: {
              account_holder: { data: matchingHolder.data },
            },
          })
          if (methods[0]?.id) {
            savedMethodToken = methods[0].id
          }
        }
      } catch {
        // Provider may not expose listPaymentMethods without live credentials
      }
    }

    const linesByCadence = new Map<number, OrderItemSnapshot[]>()
    for (const line of subscriptionLines) {
      const cadence = resolveItemCadenceDays(line, input.cadence_days ?? 30)
      const bucket = linesByCadence.get(cadence) ?? []
      bucket.push(line)
      linesByCadence.set(cadence, bucket)
    }

    const now = new Date()
    const shippingOptionId =
      (order.shipping_methods ?? []).find(Boolean)?.shipping_option_id ?? null

    const createdSubscriptionIds: string[] = []
    const createdSubscriptions: unknown[] = []
    const linksToCreate: Record<string, Record<string, string>>[] = []

    for (const [cadenceDays, items] of linesByCadence.entries()) {
      const nextRenewalAt = computeNextRenewalDate(now, cadenceDays)
      const prepaidMonthsRaw = items[0]?.metadata?.prepaid_months
      const prepaidMonths = Number(prepaidMonthsRaw)
      let prepaidUntil: Date | null = null
      if (Number.isInteger(prepaidMonths) && prepaidMonths > 1) {
        prepaidUntil = new Date(now.getTime())
        prepaidUntil.setUTCMonth(prepaidUntil.getUTCMonth() + prepaidMonths)
      }

      const sub = await subscriptionService.createSubscriptions({
        customer_id: order.customer_id,
        region_id: order.region_id,
        sales_channel_id: order.sales_channel_id ?? null,
        currency_code: order.currency_code.toLowerCase(),
        status: "active",
        cadence_days: cadenceDays,
        next_renewal_at: nextRenewalAt,
        payment_provider: paymentProvider,
        saved_payment_method_token: savedMethodToken,
        account_holder_id: accountHolderId,
        prepaid_until: prepaidUntil,
        shipping_address:
          (order.shipping_address as Record<string, unknown> | null) ?? null,
        shipping_option_id: shippingOptionId,
        retry_count: 0,
        origin_order_id: order.id,
        last_order_id: order.id,
        metadata: {
          source: "order.placed",
        },
      })

      await subscriptionService.createSubscriptionItems(
        items.map((line) => ({
          subscription_id: sub.id,
          product_id: line.product_id ?? null,
          variant_id: line.variant_id ?? "",
          title: line.title,
          sku: line.variant_sku ?? null,
          quantity: line.quantity,
          price_rule: {
            purchase_type: "subscription",
            discount_pct: 15,
            unit_price: Number(line.unit_price),
            currency_code: order.currency_code.toLowerCase(),
            ...(line.metadata ? { item_metadata: line.metadata } : {}),
          },
        }))
      )

      await subscriptionService.createSubscriptionEvents({
        subscription_id: sub.id,
        event_type: "created",
        actor_type: "system",
        actor_id: order.customer_id,
        occurred_at: now,
        payload: {
          origin_order_id: order.id,
          cadence_days: cadenceDays,
          payment_provider: paymentProvider,
          has_saved_payment_method: Boolean(savedMethodToken),
          item_count: items.length,
        },
      })

      linksToCreate.push(
        {
          [Modules.CUSTOMER]: { customer_id: order.customer_id },
          [SUBSCRIPTION_MODULE]: { subscription_id: sub.id },
        },
        {
          [SUBSCRIPTION_MODULE]: { subscription_id: sub.id },
          [Modules.ORDER]: { order_id: order.id },
        }
      )

      createdSubscriptionIds.push(sub.id)
      const hydrated = await subscriptionService.retrieveSubscription(sub.id, {
        relations: ["items", "events"],
      })
      createdSubscriptions.push(hydrated)
    }

    if (linksToCreate.length > 0) {
      await link.create(linksToCreate)
    }

    return new StepResponse(createdSubscriptions, {
      subscription_ids: createdSubscriptionIds,
      customer_id: order.customer_id,
      order_id: order.id,
    })
  },
  async (
    comp:
      | { subscription_ids: string[]; customer_id: string; order_id: string }
      | never[]
      | undefined,
    { container }
  ) => {
    if (!comp || Array.isArray(comp) || !comp.subscription_ids.length) {
      return
    }
    const link = container.resolve(ContainerRegistrationKeys.LINK)
    const subscriptionService =
      container.resolve<SubscriptionModuleService>(SUBSCRIPTION_MODULE)

    const dismissals: Record<string, Record<string, string>>[] = []
    for (const subId of comp.subscription_ids) {
      dismissals.push(
        {
          [Modules.CUSTOMER]: { customer_id: comp.customer_id },
          [SUBSCRIPTION_MODULE]: { subscription_id: subId },
        },
        {
          [SUBSCRIPTION_MODULE]: { subscription_id: subId },
          [Modules.ORDER]: { order_id: comp.order_id },
        }
      )
    }
    await link.dismiss(dismissals)
    await subscriptionService.deleteSubscriptions(comp.subscription_ids)
  }
)

/**
 * Workflow executed when an order containing subscription line items is placed.
 * Creates Subscription records (grouped by cadence), snapshots items & payment method tokens,
 * records initial events, and links Customer and Order records.
 */
export const createSubscriptionFromOrderWorkflow = createWorkflow(
  "create-subscription-from-order",
  function (input: CreateSubscriptionFromOrderInput) {
    const subscriptions = createSubscriptionsFromOrderStep(input)
    return new WorkflowResponse(subscriptions)
  }
)
