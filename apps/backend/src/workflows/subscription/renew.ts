import type { MedusaContainer } from "@medusajs/framework/types"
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
import { SUBSCRIPTION_MODULE } from "../../modules/subscription"
import { resolveClockDate } from "../../modules/subscription/clock"
import {
  type EmailSenderFn,
  type PaymentFailureEmailResult,
  sendSubscriptionPaymentFailedEmail,
} from "../../modules/subscription/notifications"
import {
  type OffSessionChargeInput,
  type OffSessionChargeResult,
  chargeOffSessionWithMedusaPayment,
} from "../../modules/subscription/providers"
import type SubscriptionModuleService from "../../modules/subscription/service"
import {
  assertSubscriptionActionAllowed,
  computeNextRenewalDate,
  computeRetryScheduleAfterFailure,
  type SubscriptionStatus,
} from "../../modules/subscription/state-machine"

export const SUBSCRIPTION_RENEWAL_HOOKS = "subscriptionRenewalHooks"

export type SubscriptionRenewalHooks = {
  charger?: (input: OffSessionChargeInput) => Promise<OffSessionChargeResult>
  email_sender?: EmailSenderFn
  order_creator?: (input: Record<string, unknown>) => Promise<{ id: string }>
  order_canceller?: (orderId: string) => Promise<void>
}

export type RenewSubscriptionInput = {
  subscription_id: string
  actor_type?: "system" | "admin" | "customer" | "webhook"
  actor_id?: string | null
  force_now?: boolean
  now?: Date | string | number
  idempotent_skip_if_not_due?: boolean
}

/**
 * Resolves optional container-injected renewal hooks used by deterministic unit tests.
 */
function resolveRenewalHooks(
  container: MedusaContainer
): SubscriptionRenewalHooks | null {
  try {
    return (
      (container.resolve(SUBSCRIPTION_RENEWAL_HOOKS, {
        allowUnregistered: true,
      }) as SubscriptionRenewalHooks | null) ?? null
    )
  } catch {
    return null
  }
}

export type RenewSubscriptionOutput = {
  subscription_id: string
  renewed: boolean
  already_processed?: boolean
  status: SubscriptionStatus
  order_id: string | null
  payment_id: string | null
  provider_id: string
  next_renewal_at: Date | null
  error: string | null
  email_result?: PaymentFailureEmailResult | null
}

/**
 * Computes unit price in major currency units from the subscription item's stored pricing rule.
 */
function resolveSubscriptionItemUnitPrice(item: {
  price_rule?: Record<string, unknown> | null
}): number {
  const raw = item.price_rule?.unit_price
  const parsed = typeof raw === "number" ? raw : Number(raw)
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Subscription item is missing a valid unit_price in price_rule."
    )
  }
  return parsed
}

/**
 * Executes a critical section under Medusa's Locking Module when available,
 * preventing concurrent hourly job runners from double-billing the same subscription.
 */
async function withSubscriptionLock<T>(
  container: MedusaContainer,
  lockKey: string,
  task: () => Promise<T>
): Promise<T> {
  try {
    const locking = container.resolve(Modules.LOCKING, {
      allowUnregistered: true,
    }) as {
      execute?: <R>(
        keys: string | string[],
        job: () => Promise<R>,
        args?: { timeout?: number }
      ) => Promise<R>
    } | null

    if (locking?.execute) {
      return await locking.execute(lockKey, task, { timeout: 10 })
    }
  } catch {
    // Fall back to direct execution in lightweight unit test containers
  }

  return await task()
}

/**
 * Emits `subscription.renewal_failed` over EventBus when available without blocking retries.
 */
async function emitRenewalFailedEvent(
  container: MedusaContainer,
  payload: Record<string, unknown>
): Promise<void> {
  try {
    const eventBus = container.resolve(Modules.EVENT_BUS, {
      allowUnregistered: true,
    }) as {
      emit?: (msg: { name: string; data: Record<string, unknown> }) => Promise<void>
    } | null
    if (eventBus?.emit) {
      await eventBus.emit({ name: "subscription.renewal_failed", data: payload })
    }
  } catch {
    // Non-fatal
  }
}

/**
 * Executes a single idempotent subscription renewal attempt under per-subscription lock.
 */
async function executeRenewalAttempt(
  input: RenewSubscriptionInput,
  container: MedusaContainer
): Promise<RenewSubscriptionOutput> {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const link = container.resolve(ContainerRegistrationKeys.LINK)
  const subscriptionService =
    container.resolve<SubscriptionModuleService>(SUBSCRIPTION_MODULE)
  const hooks = resolveRenewalHooks(container)

  return await withSubscriptionLock(
    container,
    `subscription:renew:${input.subscription_id}`,
    async () => {
      const subscription = await subscriptionService.retrieveSubscription(
        input.subscription_id,
        { relations: ["items"] }
      )

      const currentStatus = subscription.status as SubscriptionStatus
      const now = resolveClockDate(input.now)
      const dueDate = new Date(subscription.next_renewal_at)
      const cycleKey = `${subscription.id}:${dueDate.toISOString()}`
      const existingMetadata =
        (subscription.metadata as Record<string, unknown> | null) ?? {}

      // Idempotency guard: never charge twice for the same due cycle
      if (existingMetadata.last_renewed_cycle_key === cycleKey) {
        return {
          subscription_id: subscription.id,
          renewed: false,
          already_processed: true,
          status: currentStatus,
          order_id: subscription.last_order_id ?? null,
          payment_id: null,
          provider_id: subscription.payment_provider,
          next_renewal_at: dueDate,
          error: null,
          email_result: null,
        }
      }

      if (
        input.idempotent_skip_if_not_due &&
        (currentStatus === "paused" || currentStatus === "cancelled")
      ) {
        return {
          subscription_id: subscription.id,
          renewed: false,
          already_processed: true,
          status: currentStatus,
          order_id: subscription.last_order_id ?? null,
          payment_id: null,
          provider_id: subscription.payment_provider,
          next_renewal_at: dueDate,
          error: null,
          email_result: null,
        }
      }

      assertSubscriptionActionAllowed(currentStatus, "renew")

      if (!input.force_now && dueDate.getTime() > now.getTime()) {
        if (input.idempotent_skip_if_not_due) {
          return {
            subscription_id: subscription.id,
            renewed: false,
            already_processed: true,
            status: currentStatus,
            order_id: subscription.last_order_id ?? null,
            payment_id: null,
            provider_id: subscription.payment_provider,
            next_renewal_at: dueDate,
            error: null,
            email_result: null,
          }
        }

        throw new MedusaError(
          MedusaError.Types.NOT_ALLOWED,
          `Subscription '${subscription.id}' is not due until ${dueDate.toISOString()}.`
        )
      }

      const subItems = subscription.items ?? []
      if (subItems.length === 0) {
        throw new MedusaError(
          MedusaError.Types.INVALID_DATA,
          `Subscription '${subscription.id}' has no items to renew.`
        )
      }

      // Hydrate customer email & account holder data for order + off-session charge
      const { data: customers } = await query.graph({
        entity: "customer",
        fields: [
          "id",
          "email",
          "addresses.*",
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
            addresses?: Array<Record<string, unknown> | null>
            account_holders?: Array<{
              id?: string
              provider_id?: string
              data?: Record<string, unknown> | null
            } | null>
          }
        | undefined

      const customerEmail = customer?.email ?? undefined
      const snapshotAddress =
        (subscription.shipping_address as Record<string, unknown> | null) ??
        (customer?.addresses ?? []).find(Boolean) ??
        undefined

      const cleanShippingAddress = snapshotAddress
        ? {
            first_name: String(snapshotAddress.first_name ?? "Halden"),
            last_name: String(snapshotAddress.last_name ?? "Subscriber"),
            address_1: String(snapshotAddress.address_1 ?? "14 Bioactive Way"),
            city: String(snapshotAddress.city ?? "London"),
            country_code: String(snapshotAddress.country_code ?? "gb"),
            postal_code: String(snapshotAddress.postal_code ?? "EC1A 1BB"),
            ...(snapshotAddress.province
              ? { province: String(snapshotAddress.province) }
              : {}),
            ...(snapshotAddress.phone
              ? { phone: String(snapshotAddress.phone) }
              : {}),
          }
        : undefined

      const rawSaveDiscount = existingMetadata.save_offer_discount as
        | { rate_pct?: number; remaining_boxes?: number }
        | undefined
      const activeSaveDiscountPct =
        rawSaveDiscount &&
        typeof rawSaveDiscount.remaining_boxes === "number" &&
        rawSaveDiscount.remaining_boxes > 0 &&
        typeof rawSaveDiscount.rate_pct === "number" &&
        rawSaveDiscount.rate_pct > 0
          ? rawSaveDiscount.rate_pct
          : 0

      const orderItems = subItems.map((item) => {
        const baseUnitPrice = resolveSubscriptionItemUnitPrice(item)
        const discountedUnitPrice =
          activeSaveDiscountPct > 0
            ? Math.round(
                baseUnitPrice * (1 - activeSaveDiscountPct / 100) * 100
              ) / 100
            : baseUnitPrice
        return {
          variant_id: item.variant_id,
          title: item.title,
          quantity: item.quantity,
          unit_price: discountedUnitPrice,
          metadata: {
            subscription_id: subscription.id,
            subscription_item_id: item.id,
            purchase_type: "subscription",
            ...(activeSaveDiscountPct > 0
              ? { save_offer_discount_pct: activeSaveDiscountPct }
              : {}),
          },
        }
      })

      const renewalSubtotal =
        Math.round(
          orderItems.reduce(
            (sum, item) => sum + item.unit_price * item.quantity,
            0
          ) * 100
        ) / 100

      const orderPayload = {
        region_id: subscription.region_id,
        customer_id: subscription.customer_id,
        ...(subscription.sales_channel_id
          ? { sales_channel_id: subscription.sales_channel_id }
          : {}),
        currency_code: subscription.currency_code,
        ...(customerEmail ? { email: customerEmail } : {}),
        ...(cleanShippingAddress
          ? { shipping_address: cleanShippingAddress }
          : {}),
        items: orderItems,
        status: "pending" as const,
        metadata: {
          is_subscription_renewal: true,
          subscription_id: subscription.id,
          cycle_key: cycleKey,
        },
      }

      const renewalOrder = hooks?.order_creator
        ? await hooks.order_creator(orderPayload)
        : (
            await createOrderWorkflow(container).run({
              input: orderPayload,
            })
          ).result

      const isPrepaidCovered =
        Boolean(subscription.prepaid_until) &&
        new Date(subscription.prepaid_until as unknown as string).getTime() >
          now.getTime()

      const matchingAccountHolder = (customer?.account_holders ?? []).find(
        (holder) => holder?.id === subscription.account_holder_id
      )

      let chargeResult: OffSessionChargeResult | null = null

      if (!isPrepaidCovered && renewalSubtotal > 0) {
        const chargeInput: OffSessionChargeInput = {
          subscription_id: subscription.id,
          order_id: renewalOrder.id,
          customer_id: subscription.customer_id,
          currency_code: subscription.currency_code,
          amount: renewalSubtotal,
          payment_provider: subscription.payment_provider,
          saved_payment_method_token:
            subscription.saved_payment_method_token ?? null,
          account_holder_id: subscription.account_holder_id ?? null,
          account_holder_data: matchingAccountHolder?.data ?? null,
        }

        try {
          chargeResult = hooks?.charger
            ? await hooks.charger(chargeInput)
            : await chargeOffSessionWithMedusaPayment(container, chargeInput)
        } catch (err) {
          const message =
            err instanceof Error ? err.message : "Off-session payment failed"

          if (hooks?.order_canceller) {
            await hooks.order_canceller(renewalOrder.id)
          } else {
            await cancelOrderWorkflow(container).run({
              input: { order_id: renewalOrder.id },
            })
          }

          const retryPlan = computeRetryScheduleAfterFailure(
            subscription.retry_count ?? 0,
            now
          )

          await subscriptionService.updateSubscriptions({
            id: subscription.id,
            status: retryPlan.nextStatus,
            retry_count: retryPlan.nextRetryCount,
            last_retry_at: now,
            ...(retryPlan.nextRetryAt
              ? { next_renewal_at: retryPlan.nextRetryAt }
              : {}),
            ...(retryPlan.nextStatus === "cancelled"
              ? { cancel_reason: "payment_failed_max_retries" }
              : {}),
          })

          await subscriptionService.createSubscriptionEvents({
            subscription_id: subscription.id,
            event_type:
              retryPlan.nextStatus === "cancelled"
                ? "cancelled"
                : "renewal_failed",
            actor_type: input.actor_type ?? "system",
            actor_id: input.actor_id ?? null,
            occurred_at: now,
            payload: {
              failed_order_id: renewalOrder.id,
              provider: subscription.payment_provider,
              retry_count: retryPlan.nextRetryCount,
              next_retry_at: retryPlan.nextRetryAt?.toISOString() ?? null,
              reason: message,
              cycle_key: cycleKey,
            },
          })

          const emailPayload = {
            subscription_id: subscription.id,
            customer_id: subscription.customer_id,
            customer_email: customerEmail,
            status: retryPlan.nextStatus,
            retry_count: retryPlan.nextRetryCount,
            next_retry_at: retryPlan.nextRetryAt,
            amount: renewalSubtotal,
            currency_code: subscription.currency_code,
            reason: message,
          }

          const emailResult = hooks?.email_sender
            ? await hooks.email_sender(emailPayload)
            : await sendSubscriptionPaymentFailedEmail(container, emailPayload)

          await emitRenewalFailedEvent(container, {
            subscription_id: subscription.id,
            customer_id: subscription.customer_id,
            status: retryPlan.nextStatus,
            retry_count: retryPlan.nextRetryCount,
            next_retry_at: retryPlan.nextRetryAt?.toISOString() ?? null,
            reason: message,
          })

          await recordPrivacyAuditLog(container, {
            actor_type: input.actor_type ?? "system",
            actor_id: input.actor_id ?? null,
            action:
              retryPlan.nextStatus === "cancelled"
                ? "subscription.cancelled_max_retries"
                : "subscription.renewal_failed",
            entity_type: "subscription",
            entity_id: subscription.id,
            before_state: { status: currentStatus },
            after_state: {
              status: retryPlan.nextStatus,
              retry_count: retryPlan.nextRetryCount,
              next_retry_at: retryPlan.nextRetryAt?.toISOString() ?? null,
            },
            occurred_at: now,
          })

          return {
            subscription_id: subscription.id,
            renewed: false,
            already_processed: false,
            status: retryPlan.nextStatus,
            order_id: null,
            payment_id: null,
            provider_id: subscription.payment_provider,
            next_renewal_at: retryPlan.nextRetryAt,
            error: message,
            email_result: emailResult,
          }
        }
      }

      const baseAnchor =
        currentStatus === "past_due" || dueDate.getTime() > now.getTime()
          ? now
          : dueDate
      const nextRenewalAt = computeNextRenewalDate(
        baseAnchor,
        subscription.cadence_days
      )

      const nextSaveOfferDiscount =
        activeSaveDiscountPct > 0 && rawSaveDiscount
          ? {
              ...rawSaveDiscount,
              remaining_boxes: Math.max(
                0,
                (rawSaveDiscount.remaining_boxes ?? 1) - 1
              ),
            }
          : existingMetadata.save_offer_discount

      await subscriptionService.updateSubscriptions({
        id: subscription.id,
        status: "active",
        next_renewal_at: nextRenewalAt,
        skipped_until: null,
        retry_count: 0,
        last_retry_at: null,
        last_order_id: renewalOrder.id,
        metadata: {
          ...existingMetadata,
          last_renewed_cycle_key: cycleKey,
          ...(nextSaveOfferDiscount !== undefined
            ? { save_offer_discount: nextSaveOfferDiscount }
            : {}),
        },
      })

      await link.create({
        [SUBSCRIPTION_MODULE]: { subscription_id: subscription.id },
        [Modules.ORDER]: { order_id: renewalOrder.id },
      })

      await subscriptionService.createSubscriptionEvents({
        subscription_id: subscription.id,
        event_type: "renewed",
        actor_type: input.actor_type ?? "system",
        actor_id: input.actor_id ?? null,
        occurred_at: now,
        payload: {
          order_id: renewalOrder.id,
          payment_id: chargeResult?.payment_id ?? null,
          provider: subscription.payment_provider,
          amount: isPrepaidCovered ? 0 : renewalSubtotal,
          currency_code: subscription.currency_code,
          prepaid_covered: isPrepaidCovered,
          save_offer_discount_pct: activeSaveDiscountPct || null,
          next_renewal_at: nextRenewalAt.toISOString(),
          cycle_key: cycleKey,
        },
      })

      await recordPrivacyAuditLog(container, {
        actor_type: input.actor_type ?? "system",
        actor_id: input.actor_id ?? null,
        action: "subscription.renewed",
        entity_type: "subscription",
        entity_id: subscription.id,
        before_state: {
          status: currentStatus,
          next_renewal_at: dueDate.toISOString(),
        },
        after_state: {
          status: "active",
          order_id: renewalOrder.id,
          next_renewal_at: nextRenewalAt.toISOString(),
        },
        occurred_at: now,
      })

      return {
        subscription_id: subscription.id,
        renewed: true,
        already_processed: false,
        status: "active",
        order_id: renewalOrder.id,
        payment_id: chargeResult?.payment_id ?? null,
        provider_id: subscription.payment_provider,
        next_renewal_at: nextRenewalAt,
        error: null,
        email_result: null,
      }
    }
  )
}

/**
 * Step that creates a renewal Order in Medusa, charges the subscription's saved payment method
 * through its own provider (Stripe, PayPal, or System Default), updates next_renewal_at,
 * transitions failed renewals through day 1/3/7 retries to cancelled, and sends Resend
 * update-payment emails on every failure.
 */
const processSubscriptionRenewalStep = createStep(
  "process-subscription-renewal",
  async (
    input: RenewSubscriptionInput,
    { container }
  ): Promise<StepResponse<RenewSubscriptionOutput>> => {
    const output = await executeRenewalAttempt(input, container)
    return new StepResponse(output)
  }
)

/**
 * Workflow that renews an active, skipped, or past-due subscription by creating a Medusa order,
 * charging the saved payment method through the subscription's provider, and recording the outcome.
 */
export const renewSubscriptionWorkflow = createWorkflow(
  "renew-subscription",
  function (input: RenewSubscriptionInput) {
    const result = processSubscriptionRenewalStep(input)
    return new WorkflowResponse(result)
  }
)
