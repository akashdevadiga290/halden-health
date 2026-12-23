import type {
  MedusaContainer,
  RemoteQueryFunction,
} from "@medusajs/framework/types"
import {
  ContainerRegistrationKeys,
  MedusaError,
  Modules,
} from "@medusajs/framework/utils"
import {
  cancelOrderWorkflow,
  createOrderWorkflow,
} from "@medusajs/medusa/core-flows"
import {
  StepResponse,
  WorkflowResponse,
  createStep,
  createWorkflow,
} from "@medusajs/framework/workflows-sdk"
import { recordPrivacyAuditLog } from "../../modules/privacy"
import {
  PREPAID_3M_DISCOUNT_PCT,
  SUBSCRIBE_AND_SAVE_DISCOUNT_PCT,
} from "../../modules/pricing-rules/calculator"
import { SUBSCRIPTION_MODULE } from "../../modules/subscription"
import { resolveClockDate } from "../../modules/subscription/clock"
import {
  chargeOffSessionWithMedusaPayment,
  type OffSessionChargeInput,
  type OffSessionChargeResult,
} from "../../modules/subscription/providers"
import type SubscriptionModuleService from "../../modules/subscription/service"
import {
  assertSubscriptionActionAllowed,
  computeNextRenewalDate,
  PREPAID_PLAN_DAYS,
  PREPAID_PLAN_MONTHS,
  type SubscriptionStatus,
  validateNextRenewalDate,
  validateSubscriptionCadenceDays,
} from "../../modules/subscription/state-machine"
import type { SubscriptionCustomerContext } from "./lifecycle"
import { SUBSCRIPTION_RENEWAL_HOOKS, type SubscriptionRenewalHooks } from "./renew"

export type SwapSubscriptionItemInput = SubscriptionCustomerContext & {
  subscription_item_id?: string
  old_variant_id?: string
  new_variant_id: string
  new_product_id?: string | null
  title?: string
  sku?: string | null
  quantity?: number
  unit_price?: number
}

export type UpdateSubscriptionItemsInput = SubscriptionCustomerContext & {
  action: "add" | "remove" | "update_quantity"
  subscription_item_id?: string
  variant_id?: string
  product_id?: string | null
  title?: string
  sku?: string | null
  quantity?: number
  unit_price?: number
}

export type ChangeSubscriptionCadenceInput = SubscriptionCustomerContext & {
  cadence_days?: number
  next_renewal_at?: string | Date
  now?: string | Date
}

export type SwitchSubscriptionPrepaidInput = SubscriptionCustomerContext & {
  now?: string | Date
}

export type ReactivateSubscriptionInput = SubscriptionCustomerContext & {
  next_renewal_at?: string | Date
  now?: string | Date
}

type HydratedVariantCatalogInfo = {
  product_id: string | null
  variant_id: string
  title: string
  sku: string | null
  unit_price: number
}

/**
 * Loads a subscription with items and events and validates customer ownership.
 */
async function loadOwnedSubscriptionWithDetails(
  service: SubscriptionModuleService,
  input: SubscriptionCustomerContext
) {
  const subscription = await service.retrieveSubscription(
    input.subscription_id,
    { relations: ["items", "events"] }
  )

  if (input.customer_id && subscription.customer_id !== input.customer_id) {
    throw new MedusaError(
      MedusaError.Types.NOT_FOUND,
      `Subscription '${input.subscription_id}' was not found.`
    )
  }

  return subscription
}

/**
 * Resolves catalog title, SKU, and subscription unit price for a replacement or added variant.
 */
async function resolveVariantCatalogInfo(
  container: MedusaContainer,
  params: {
    variant_id: string
    currency_code: string
    product_id?: string | null
    title?: string
    sku?: string | null
    unit_price?: number
  }
): Promise<HydratedVariantCatalogInfo> {
  if (
    params.title &&
    typeof params.unit_price === "number" &&
    Number.isFinite(params.unit_price)
  ) {
    return {
      product_id: params.product_id ?? null,
      variant_id: params.variant_id,
      title: params.title,
      sku: params.sku ?? null,
      unit_price: params.unit_price,
    }
  }

  const query = container.resolve<RemoteQueryFunction>(
    ContainerRegistrationKeys.QUERY,
    { allowUnregistered: true }
  )

  if (!query?.graph) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      `Variant '${params.variant_id}' requires title and unit_price when product graph is unavailable.`
    )
  }

  const { data } = await query.graph({
    entity: "product_variant",
    fields: [
      "id",
      "title",
      "sku",
      "product.id",
      "product.title",
      "prices.currency_code",
      "prices.amount",
      "prices.rules.*",
    ],
    filters: { id: params.variant_id },
  })

  const variant = data[0] as
    | {
        id: string
        title?: string | null
        sku?: string | null
        product?: { id?: string; title?: string | null } | null
        prices?: Array<{
          currency_code?: string
          amount?: number
          rules?: Record<string, unknown> | null
        }>
      }
    | undefined

  if (!variant) {
    throw new MedusaError(
      MedusaError.Types.NOT_FOUND,
      `Variant '${params.variant_id}' was not found.`
    )
  }

  const currency = params.currency_code.toLowerCase()
  const matchingPrices = (variant.prices ?? []).filter(
    (p) => (p.currency_code ?? "").toLowerCase() === currency
  )

  const subPrice = matchingPrices.find(
    (p) =>
      p.rules?.purchase_type === "subscription" ||
      (p.rules && Object.values(p.rules).includes("subscription"))
  )
  const basePrice = matchingPrices[0]

  const resolvedUnitPrice =
    typeof params.unit_price === "number"
      ? params.unit_price
      : subPrice && typeof subPrice.amount === "number"
        ? subPrice.amount
        : basePrice && typeof basePrice.amount === "number"
          ? Math.round(
              basePrice.amount *
                (1 - SUBSCRIBE_AND_SAVE_DISCOUNT_PCT / 100) *
                100
            ) / 100
          : null

  if (resolvedUnitPrice === null || !Number.isFinite(resolvedUnitPrice)) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      `Variant '${params.variant_id}' has no price configured for '${currency}'.`
    )
  }

  const productTitle = variant.product?.title
  const variantTitle = variant.title
  const combinedTitle =
    params.title ??
    (productTitle && variantTitle && variantTitle !== "Default variant"
      ? `${productTitle} - ${variantTitle}`
      : productTitle ?? variantTitle ?? variant.id)

  return {
    product_id: params.product_id ?? variant.product?.id ?? null,
    variant_id: variant.id,
    title: combinedTitle,
    sku: params.sku ?? variant.sku ?? null,
    unit_price: resolvedUnitPrice,
  }
}

/**
 * Step that swaps a subscription item's product/variant/format for the next delivery,
 * recording a SubscriptionEvent and Privacy AuditLog entry.
 */
const swapSubscriptionItemStep = createStep(
  "swap-subscription-item",
  async (input: SwapSubscriptionItemInput, { container }) => {
    const service = container.resolve<SubscriptionModuleService>(
      SUBSCRIPTION_MODULE
    )
    const subscription = await loadOwnedSubscriptionWithDetails(service, input)
    assertSubscriptionActionAllowed(
      subscription.status as SubscriptionStatus,
      "swap"
    )

    const items = subscription.items ?? []
    const targetItem =
      (input.subscription_item_id
        ? items.find((i) => i.id === input.subscription_item_id)
        : undefined) ??
      (input.old_variant_id
        ? items.find((i) => i.variant_id === input.old_variant_id)
        : items[0])

    if (!targetItem) {
      throw new MedusaError(
        MedusaError.Types.NOT_FOUND,
        "Target subscription item to swap was not found."
      )
    }

    const nextVariant = await resolveVariantCatalogInfo(container, {
      variant_id: input.new_variant_id,
      currency_code: subscription.currency_code,
      product_id: input.new_product_id,
      title: input.title,
      sku: input.sku,
      unit_price: input.unit_price,
    })

    const nextQuantity = Math.max(1, input.quantity ?? targetItem.quantity ?? 1)
    const now = new Date()
    const beforeSnapshot = {
      item_id: targetItem.id,
      product_id: targetItem.product_id ?? null,
      variant_id: targetItem.variant_id,
      title: targetItem.title,
      sku: targetItem.sku ?? null,
      quantity: targetItem.quantity,
      price_rule: targetItem.price_rule ?? null,
    }

    const updatedPriceRule = {
      ...(targetItem.price_rule ?? {}),
      unit_price: nextVariant.unit_price,
    }

    await service.updateSubscriptionItems({
      id: targetItem.id,
      product_id: nextVariant.product_id,
      variant_id: nextVariant.variant_id,
      title: nextVariant.title,
      sku: nextVariant.sku,
      quantity: nextQuantity,
      price_rule: updatedPriceRule,
    })

    const afterSnapshot = {
      item_id: targetItem.id,
      product_id: nextVariant.product_id,
      variant_id: nextVariant.variant_id,
      title: nextVariant.title,
      sku: nextVariant.sku,
      quantity: nextQuantity,
      price_rule: updatedPriceRule,
    }

    await service.createSubscriptionEvents({
      subscription_id: subscription.id,
      event_type: "item_swapped",
      actor_type: input.actor_type ?? "customer",
      actor_id: input.actor_id ?? input.customer_id ?? null,
      occurred_at: now,
      payload: {
        before: beforeSnapshot,
        after: afterSnapshot,
      },
    })

    await recordPrivacyAuditLog(container, {
      actor_type: input.actor_type ?? "customer",
      actor_id: input.actor_id ?? input.customer_id ?? null,
      action: "subscription.item_swapped",
      entity_type: "subscription",
      entity_id: subscription.id,
      before_state: beforeSnapshot,
      after_state: afterSnapshot,
      occurred_at: now,
    })

    const updated = await service.retrieveSubscription(subscription.id, {
      relations: ["items", "events"],
    })
    return new StepResponse(updated)
  }
)

/**
 * Workflow that swaps a product or format in the subscriber's upcoming box.
 */
export const swapSubscriptionItemWorkflow = createWorkflow(
  "swap-subscription-item",
  function (input: SwapSubscriptionItemInput) {
    const updated = swapSubscriptionItemStep(input)
    return new WorkflowResponse(updated)
  }
)

/**
 * Step that adds, removes, or updates item quantities on an active/paused/skipped
 * subscription and logs both a SubscriptionEvent and Privacy AuditLog entry.
 */
const updateSubscriptionItemsStep = createStep(
  "update-subscription-items",
  async (input: UpdateSubscriptionItemsInput, { container }) => {
    const service = container.resolve<SubscriptionModuleService>(
      SUBSCRIPTION_MODULE
    )
    const subscription = await loadOwnedSubscriptionWithDetails(service, input)
    assertSubscriptionActionAllowed(
      subscription.status as SubscriptionStatus,
      "update_items"
    )

    const items = subscription.items ?? []
    const now = new Date()
    const actorType = input.actor_type ?? "customer"
    const actorId = input.actor_id ?? input.customer_id ?? null
    const beforeItems = items.map((i) => ({
      id: i.id,
      variant_id: i.variant_id,
      title: i.title,
      quantity: i.quantity,
    }))

    let eventType = "items_updated"
    let detailPayload: Record<string, unknown> = {}

    if (input.action === "add") {
      if (!input.variant_id) {
        throw new MedusaError(
          MedusaError.Types.INVALID_DATA,
          "variant_id is required when adding a subscription item."
        )
      }

      const existingSameVariant = items.find(
        (i) => i.variant_id === input.variant_id
      )
      const addQty = Math.max(1, input.quantity ?? 1)

      if (existingSameVariant) {
        const nextQty = (existingSameVariant.quantity ?? 1) + addQty
        await service.updateSubscriptionItems({
          id: existingSameVariant.id,
          quantity: nextQty,
        })
        detailPayload = {
          action: "add",
          item_id: existingSameVariant.id,
          variant_id: existingSameVariant.variant_id,
          quantity: nextQty,
        }
      } else {
        const catalog = await resolveVariantCatalogInfo(container, {
          variant_id: input.variant_id,
          currency_code: subscription.currency_code,
          product_id: input.product_id,
          title: input.title,
          sku: input.sku,
          unit_price: input.unit_price,
        })

        const [created] = await service.createSubscriptionItems([
          {
            subscription_id: subscription.id,
            product_id: catalog.product_id,
            variant_id: catalog.variant_id,
            title: catalog.title,
            sku: catalog.sku,
            quantity: addQty,
            price_rule: { unit_price: catalog.unit_price },
          },
        ])
        detailPayload = {
          action: "add",
          item_id: created.id,
          variant_id: catalog.variant_id,
          title: catalog.title,
          quantity: addQty,
          unit_price: catalog.unit_price,
        }
      }
      eventType = "item_added"
    } else if (input.action === "remove") {
      const target =
        (input.subscription_item_id
          ? items.find((i) => i.id === input.subscription_item_id)
          : undefined) ??
        (input.variant_id
          ? items.find((i) => i.variant_id === input.variant_id)
          : undefined)

      if (!target) {
        throw new MedusaError(
          MedusaError.Types.NOT_FOUND,
          "Subscription item to remove was not found."
        )
      }

      if (items.length <= 1) {
        throw new MedusaError(
          MedusaError.Types.INVALID_DATA,
          "Cannot remove the last remaining item from a subscription. Cancel instead."
        )
      }

      await service.deleteSubscriptionItems([target.id])
      eventType = "item_removed"
      detailPayload = {
        action: "remove",
        item_id: target.id,
        variant_id: target.variant_id,
        title: target.title,
      }
    } else {
      const target =
        (input.subscription_item_id
          ? items.find((i) => i.id === input.subscription_item_id)
          : undefined) ??
        (input.variant_id
          ? items.find((i) => i.variant_id === input.variant_id)
          : undefined)

      if (!target) {
        throw new MedusaError(
          MedusaError.Types.NOT_FOUND,
          "Subscription item to update was not found."
        )
      }

      const nextQty = Math.max(1, input.quantity ?? 1)
      await service.updateSubscriptionItems({
        id: target.id,
        quantity: nextQty,
      })
      detailPayload = {
        action: "update_quantity",
        item_id: target.id,
        variant_id: target.variant_id,
        previous_quantity: target.quantity,
        quantity: nextQty,
      }
    }

    const updated = await service.retrieveSubscription(subscription.id, {
      relations: ["items", "events"],
    })
    const afterItems = (updated.items ?? []).map((i) => ({
      id: i.id,
      variant_id: i.variant_id,
      title: i.title,
      quantity: i.quantity,
    }))

    await service.createSubscriptionEvents({
      subscription_id: subscription.id,
      event_type: eventType,
      actor_type: actorType,
      actor_id: actorId,
      occurred_at: now,
      payload: detailPayload,
    })

    await recordPrivacyAuditLog(container, {
      actor_type: actorType,
      actor_id: actorId,
      action: `subscription.${eventType}`,
      entity_type: "subscription",
      entity_id: subscription.id,
      before_state: { items: beforeItems },
      after_state: { items: afterItems },
      metadata: detailPayload,
      occurred_at: now,
    })

    const finalSub = await service.retrieveSubscription(subscription.id, {
      relations: ["items", "events"],
    })
    return new StepResponse(finalSub)
  }
)

/**
 * Workflow that adds, removes, or updates quantities of items for the next delivery.
 */
export const updateSubscriptionItemsWorkflow = createWorkflow(
  "update-subscription-items",
  function (input: UpdateSubscriptionItemsInput) {
    const updated = updateSubscriptionItemsStep(input)
    return new WorkflowResponse(updated)
  }
)

/**
 * Step that changes delivery cadence (30, 60, or 90 days) and/or the next renewal date,
 * persisting SubscriptionEvent and Privacy AuditLog records.
 */
const changeSubscriptionCadenceStep = createStep(
  "change-subscription-cadence",
  async (input: ChangeSubscriptionCadenceInput, { container }) => {
    const service = container.resolve<SubscriptionModuleService>(
      SUBSCRIPTION_MODULE
    )
    const subscription = await loadOwnedSubscriptionWithDetails(service, input)
    assertSubscriptionActionAllowed(
      subscription.status as SubscriptionStatus,
      "change_cadence"
    )

    if (input.cadence_days === undefined && input.next_renewal_at === undefined) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Provide cadence_days (30, 60, or 90) and/or next_renewal_at."
      )
    }

    const now = resolveClockDate(input.now)
    const nextCadenceDays =
      input.cadence_days !== undefined
        ? validateSubscriptionCadenceDays(input.cadence_days)
        : subscription.cadence_days

    const nextRenewalAt =
      input.next_renewal_at !== undefined
        ? validateNextRenewalDate(new Date(input.next_renewal_at), now)
        : new Date(subscription.next_renewal_at)

    const beforeState = {
      cadence_days: subscription.cadence_days,
      next_renewal_at: new Date(subscription.next_renewal_at).toISOString(),
    }

    await service.updateSubscriptions({
      id: subscription.id,
      cadence_days: nextCadenceDays,
      next_renewal_at: nextRenewalAt,
    })

    const afterState = {
      cadence_days: nextCadenceDays,
      next_renewal_at: nextRenewalAt.toISOString(),
    }

    await service.createSubscriptionEvents({
      subscription_id: subscription.id,
      event_type: "cadence_changed",
      actor_type: input.actor_type ?? "customer",
      actor_id: input.actor_id ?? input.customer_id ?? null,
      occurred_at: now,
      payload: {
        before: beforeState,
        after: afterState,
      },
    })

    await recordPrivacyAuditLog(container, {
      actor_type: input.actor_type ?? "customer",
      actor_id: input.actor_id ?? input.customer_id ?? null,
      action: "subscription.cadence_changed",
      entity_type: "subscription",
      entity_id: subscription.id,
      before_state: beforeState,
      after_state: afterState,
      occurred_at: now,
    })

    const updated = await service.retrieveSubscription(subscription.id, {
      relations: ["items", "events"],
    })
    return new StepResponse(updated)
  }
)

/**
 * Workflow that updates a subscription's cadence (30, 60, or 90 days) and/or next renewal date.
 */
export const changeSubscriptionCadenceWorkflow = createWorkflow(
  "change-subscription-cadence",
  function (input: ChangeSubscriptionCadenceInput) {
    const updated = changeSubscriptionCadenceStep(input)
    return new WorkflowResponse(updated)
  }
)

/**
 * Step that switches a subscription to a 3-month prepaid plan, charging the discounted
 * 3-month total off-session immediately via the saved payment provider and extending
 * prepaid_until and next_renewal_at by 90 days.
 */
const switchSubscriptionToPrepaidStep = createStep(
  "switch-subscription-to-prepaid",
  async (input: SwitchSubscriptionPrepaidInput, { container }) => {
    const query = container.resolve(ContainerRegistrationKeys.QUERY)
    const link = container.resolve(ContainerRegistrationKeys.LINK)
    const service = container.resolve<SubscriptionModuleService>(
      SUBSCRIPTION_MODULE
    )
    const hooks =
      (container.resolve(SUBSCRIPTION_RENEWAL_HOOKS, {
        allowUnregistered: true,
      }) as SubscriptionRenewalHooks | null) ?? null

    const subscription = await loadOwnedSubscriptionWithDetails(service, input)
    assertSubscriptionActionAllowed(
      subscription.status as SubscriptionStatus,
      "switch_prepaid"
    )

    const now = resolveClockDate(input.now)
    if (
      subscription.prepaid_until &&
      new Date(subscription.prepaid_until).getTime() > now.getTime()
    ) {
      throw new MedusaError(
        MedusaError.Types.NOT_ALLOWED,
        `Subscription is already on an active prepaid plan until ${new Date(
          subscription.prepaid_until
        ).toISOString()}.`
      )
    }

    const items = subscription.items ?? []
    if (items.length === 0) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Subscription has no items to bill for a 3-month prepaid plan."
      )
    }

    const factor = 1 - PREPAID_3M_DISCOUNT_PCT / 100
    const prepaidOrderItems = items.map((item) => {
      const rawUnit = item.price_rule?.unit_price
      const monthlyUnit =
        typeof rawUnit === "number" ? rawUnit : Number(rawUnit)
      if (!Number.isFinite(monthlyUnit) || monthlyUnit <= 0) {
        throw new MedusaError(
          MedusaError.Types.INVALID_DATA,
          `Subscription item '${item.id}' has no valid unit_price.`
        )
      }
      const discountedMonthlyUnit = Math.round(monthlyUnit * factor * 100) / 100
      return {
        variant_id: item.variant_id,
        title: `${item.title} (3-month prepaid)`,
        quantity: (item.quantity ?? 1) * PREPAID_PLAN_MONTHS,
        unit_price: discountedMonthlyUnit,
        metadata: {
          subscription_id: subscription.id,
          subscription_item_id: item.id,
          billing_plan: "prepaid_3m",
        },
      }
    })

    const prepaidTotal =
      Math.round(
        prepaidOrderItems.reduce(
          (sum, item) => sum + item.unit_price * item.quantity,
          0
        ) * 100
      ) / 100

    const { data: customers } = await query.graph({
      entity: "customer",
      fields: [
        "id",
        "email",
        "account_holders.id",
        "account_holders.provider_id",
        "account_holders.data",
      ],
      filters: { id: subscription.customer_id },
    })

    const customer = customers[0] as
      | {
          id: string
          email?: string | null
          account_holders?: Array<{
            id?: string
            data?: Record<string, unknown> | null
          } | null>
        }
      | undefined

    const matchingAccountHolder = (customer?.account_holders ?? []).find(
      (holder) => holder?.id === subscription.account_holder_id
    )

    const orderPayload = {
      region_id: subscription.region_id,
      customer_id: subscription.customer_id,
      ...(subscription.sales_channel_id
        ? { sales_channel_id: subscription.sales_channel_id }
        : {}),
      currency_code: subscription.currency_code,
      ...(customer?.email ? { email: customer.email } : {}),
      items: prepaidOrderItems,
      status: "pending" as const,
      metadata: {
        is_subscription_prepaid_switch: true,
        subscription_id: subscription.id,
        billing_plan: "prepaid_3m",
      },
    }

    const prepaidOrder = hooks?.order_creator
      ? await hooks.order_creator(orderPayload)
      : (
          await createOrderWorkflow(container).run({
            input: orderPayload,
          })
        ).result

    const chargeInput: OffSessionChargeInput = {
      subscription_id: subscription.id,
      order_id: prepaidOrder.id,
      customer_id: subscription.customer_id,
      currency_code: subscription.currency_code,
      amount: prepaidTotal,
      payment_provider: subscription.payment_provider,
      saved_payment_method_token: subscription.saved_payment_method_token ?? null,
      account_holder_id: subscription.account_holder_id ?? null,
      account_holder_data: matchingAccountHolder?.data ?? null,
    }

    let chargeResult: OffSessionChargeResult
    try {
      chargeResult = hooks?.charger
        ? await hooks.charger(chargeInput)
        : await chargeOffSessionWithMedusaPayment(container, chargeInput)
    } catch (err) {
      if (hooks?.order_canceller) {
        await hooks.order_canceller(prepaidOrder.id)
      } else {
        await cancelOrderWorkflow(container).run({
          input: { order_id: prepaidOrder.id },
        })
      }
      throw new MedusaError(
        MedusaError.Types.PAYMENT_AUTHORIZATION_ERROR,
        err instanceof Error
          ? err.message
          : "Prepaid off-session charge failed."
      )
    }

    const prepaidUntil = computeNextRenewalDate(now, PREPAID_PLAN_DAYS)
    const existingMeta =
      (subscription.metadata as Record<string, unknown> | null) ?? {}
    const beforeState = {
      status: subscription.status,
      prepaid_until: subscription.prepaid_until ?? null,
      next_renewal_at: new Date(subscription.next_renewal_at).toISOString(),
      billing_plan: existingMeta.billing_plan ?? "monthly",
    }

    await service.updateSubscriptions({
      id: subscription.id,
      status: "active",
      prepaid_until: prepaidUntil,
      next_renewal_at: prepaidUntil,
      skipped_until: null,
      last_order_id: prepaidOrder.id,
      metadata: {
        ...existingMeta,
        billing_plan: "prepaid_3m",
        prepaid_discount_pct: PREPAID_3M_DISCOUNT_PCT,
        prepaid_months: PREPAID_PLAN_MONTHS,
      },
    })

    await link.create({
      [SUBSCRIPTION_MODULE]: { subscription_id: subscription.id },
      [Modules.ORDER]: { order_id: prepaidOrder.id },
    })

    const afterState = {
      status: "active",
      prepaid_until: prepaidUntil.toISOString(),
      next_renewal_at: prepaidUntil.toISOString(),
      billing_plan: "prepaid_3m",
      prepaid_order_id: prepaidOrder.id,
      payment_id: chargeResult.payment_id,
      amount_charged: prepaidTotal,
    }

    await service.createSubscriptionEvents({
      subscription_id: subscription.id,
      event_type: "switched_to_prepaid",
      actor_type: input.actor_type ?? "customer",
      actor_id: input.actor_id ?? input.customer_id ?? null,
      occurred_at: now,
      payload: {
        ...afterState,
        discount_pct: PREPAID_3M_DISCOUNT_PCT,
        months: PREPAID_PLAN_MONTHS,
      },
    })

    await recordPrivacyAuditLog(container, {
      actor_type: input.actor_type ?? "customer",
      actor_id: input.actor_id ?? input.customer_id ?? null,
      action: "subscription.switched_to_prepaid",
      entity_type: "subscription",
      entity_id: subscription.id,
      before_state: beforeState,
      after_state: afterState,
      occurred_at: now,
    })

    const updated = await service.retrieveSubscription(subscription.id, {
      relations: ["items", "events"],
    })
    return new StepResponse(updated)
  }
)

/**
 * Workflow that converts an active or skipped subscription into a 3-month prepaid plan.
 */
export const switchSubscriptionToPrepaidWorkflow = createWorkflow(
  "switch-subscription-to-prepaid",
  function (input: SwitchSubscriptionPrepaidInput) {
    const updated = switchSubscriptionToPrepaidStep(input)
    return new WorkflowResponse(updated)
  }
)

/**
 * Step that reactivates a cancelled subscription back to active status and records both
 * a SubscriptionEvent and Privacy AuditLog entry.
 */
const reactivateSubscriptionStep = createStep(
  "reactivate-subscription",
  async (input: ReactivateSubscriptionInput, { container }) => {
    const service = container.resolve<SubscriptionModuleService>(
      SUBSCRIPTION_MODULE
    )
    const subscription = await loadOwnedSubscriptionWithDetails(service, input)
    assertSubscriptionActionAllowed(
      subscription.status as SubscriptionStatus,
      "reactivate"
    )

    const now = resolveClockDate(input.now)
    const nextRenewalAt = input.next_renewal_at
      ? validateNextRenewalDate(new Date(input.next_renewal_at), now)
      : computeNextRenewalDate(now, subscription.cadence_days)

    const beforeState = {
      status: subscription.status,
      cancel_reason: subscription.cancel_reason ?? null,
      next_renewal_at: new Date(subscription.next_renewal_at).toISOString(),
    }

    await service.updateSubscriptions({
      id: subscription.id,
      status: "active",
      cancel_reason: null,
      pause_until: null,
      skipped_until: null,
      retry_count: 0,
      last_retry_at: null,
      next_renewal_at: nextRenewalAt,
    })

    const afterState = {
      status: "active",
      cancel_reason: null,
      next_renewal_at: nextRenewalAt.toISOString(),
    }

    await service.createSubscriptionEvents({
      subscription_id: subscription.id,
      event_type: "reactivated",
      actor_type: input.actor_type ?? "customer",
      actor_id: input.actor_id ?? input.customer_id ?? null,
      occurred_at: now,
      payload: {
        previous_status: subscription.status,
        next_renewal_at: nextRenewalAt.toISOString(),
      },
    })

    await recordPrivacyAuditLog(container, {
      actor_type: input.actor_type ?? "customer",
      actor_id: input.actor_id ?? input.customer_id ?? null,
      action: "subscription.reactivated",
      entity_type: "subscription",
      entity_id: subscription.id,
      before_state: beforeState,
      after_state: afterState,
      occurred_at: now,
    })

    const updated = await service.retrieveSubscription(subscription.id, {
      relations: ["items", "events"],
    })
    return new StepResponse(updated)
  }
)

/**
 * Workflow that reactivates a cancelled subscription in one tap.
 */
export const reactivateSubscriptionWorkflow = createWorkflow(
  "reactivate-subscription",
  function (input: ReactivateSubscriptionInput) {
    const updated = reactivateSubscriptionStep(input)
    return new WorkflowResponse(updated)
  }
)
