import { MedusaError } from "@medusajs/framework/utils"
import {
  StepResponse,
  WorkflowResponse,
  createStep,
  createWorkflow,
} from "@medusajs/framework/workflows-sdk"
import { recordPrivacyAuditLog } from "../../modules/privacy"
import { SUBSCRIPTION_MODULE } from "../../modules/subscription"
import type SubscriptionModuleService from "../../modules/subscription/service"
import {
  CANCEL_SAVE_OFFER_BOXES,
  CANCEL_SAVE_OFFER_DISCOUNT_PCT,
  assertSubscriptionActionAllowed,
  computeNextRenewalDate,
  normalizeSubscriptionProviderId,
  type SubscriptionStatus,
  validatePauseUntilDate,
} from "../../modules/subscription/state-machine"
import { resolveClockDate } from "../../modules/subscription/clock"
import { sendSubscriptionLifecycleEmail } from "../../modules/subscription/notifications"

export type SubscriptionCustomerContext = {
  subscription_id: string
  customer_id?: string
  actor_type?: "customer" | "system" | "admin" | "webhook"
  actor_id?: string | null
}

export type PauseSubscriptionInput = SubscriptionCustomerContext & {
  pause_until: string | Date
}

export type ResumeSubscriptionInput = SubscriptionCustomerContext & {
  next_renewal_at?: string | Date
  now?: string | Date
}

export type UpdateSubscriptionPaymentMethodInput = SubscriptionCustomerContext & {
  payment_provider: string
  saved_payment_method_token: string
  account_holder_id?: string | null
}

export type CancelSaveAction =
  | "offer"
  | "accept_pause"
  | "accept_discount"
  | "confirm"

export type CancelSubscriptionInput = SubscriptionCustomerContext & {
  reason?: string | null
  save_action?: CancelSaveAction
  pause_until?: string | Date
  now?: string | Date
}

/**
 * Retrieves a subscription and verifies customer ownership when invoked by a storefront customer.
 */
async function loadOwnedSubscription(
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
 * Step that skips the upcoming renewal cycle, advances next_renewal_at by cadence_days,
 * sets status to "skipped", and logs a "skipped" event.
 */
const skipSubscriptionStep = createStep(
  "skip-subscription",
  async (input: SubscriptionCustomerContext, { container }) => {
    const service = container.resolve<SubscriptionModuleService>(
      SUBSCRIPTION_MODULE
    )
    const subscription = await loadOwnedSubscription(service, input)
    assertSubscriptionActionAllowed(
      subscription.status as SubscriptionStatus,
      "skip"
    )

    const now = new Date()
    const skippedCycleDate = new Date(subscription.next_renewal_at)
    const nextRenewalAt = computeNextRenewalDate(
      skippedCycleDate,
      subscription.cadence_days
    )

    await service.updateSubscriptions({
      id: subscription.id,
      status: "skipped",
      skipped_until: skippedCycleDate,
      next_renewal_at: nextRenewalAt,
    })

    await service.createSubscriptionEvents({
      subscription_id: subscription.id,
      event_type: "skipped",
      actor_type: input.actor_type ?? "customer",
      actor_id: input.actor_id ?? input.customer_id ?? null,
      occurred_at: now,
      payload: {
        skipped_date: skippedCycleDate.toISOString(),
        next_renewal_at: nextRenewalAt.toISOString(),
      },
    })

    await recordPrivacyAuditLog(container, {
      actor_type: input.actor_type ?? "customer",
      actor_id: input.actor_id ?? input.customer_id ?? null,
      action: "subscription.skipped",
      entity_type: "subscription",
      entity_id: subscription.id,
      before_state: {
        status: subscription.status,
        next_renewal_at: skippedCycleDate.toISOString(),
      },
      after_state: {
        status: "skipped",
        skipped_until: skippedCycleDate.toISOString(),
        next_renewal_at: nextRenewalAt.toISOString(),
      },
      occurred_at: now,
    })

    const updated = await service.retrieveSubscription(subscription.id, {
      relations: ["items", "events"],
    })
    return new StepResponse(updated)
  }
)

/**
 * Workflow that skips the next scheduled delivery for a customer's active subscription.
 */
export const skipSubscriptionWorkflow = createWorkflow(
  "skip-subscription",
  function (input: SubscriptionCustomerContext) {
    const updated = skipSubscriptionStep(input)
    return new WorkflowResponse(updated)
  }
)

/**
 * Step that pauses a subscription until pause_until (enforcing max 3 months) and logs a "paused" event.
 */
const pauseSubscriptionStep = createStep(
  "pause-subscription",
  async (input: PauseSubscriptionInput, { container }) => {
    const service = container.resolve<SubscriptionModuleService>(
      SUBSCRIPTION_MODULE
    )
    const subscription = await loadOwnedSubscription(service, input)
    assertSubscriptionActionAllowed(
      subscription.status as SubscriptionStatus,
      "pause"
    )

    const now = new Date()
    const pauseUntil = validatePauseUntilDate(new Date(input.pause_until), now)
    const nextRenewalAt =
      new Date(subscription.next_renewal_at).getTime() < pauseUntil.getTime()
        ? pauseUntil
        : new Date(subscription.next_renewal_at)

    await service.updateSubscriptions({
      id: subscription.id,
      status: "paused",
      pause_until: pauseUntil,
      skipped_until: null,
      next_renewal_at: nextRenewalAt,
    })

    await service.createSubscriptionEvents({
      subscription_id: subscription.id,
      event_type: "paused",
      actor_type: input.actor_type ?? "customer",
      actor_id: input.actor_id ?? input.customer_id ?? null,
      occurred_at: now,
      payload: {
        pause_until: pauseUntil.toISOString(),
        next_renewal_at: nextRenewalAt.toISOString(),
      },
    })

    await recordPrivacyAuditLog(container, {
      actor_type: input.actor_type ?? "customer",
      actor_id: input.actor_id ?? input.customer_id ?? null,
      action: "subscription.paused",
      entity_type: "subscription",
      entity_id: subscription.id,
      before_state: {
        status: subscription.status,
        pause_until: subscription.pause_until ?? null,
      },
      after_state: {
        status: "paused",
        pause_until: pauseUntil.toISOString(),
        next_renewal_at: nextRenewalAt.toISOString(),
      },
      occurred_at: now,
    })

    const updated = await service.retrieveSubscription(subscription.id, {
      relations: ["items", "events"],
    })
    await sendSubscriptionLifecycleEmail(container, {
      event: "paused",
      subscription_id: subscription.id,
      customer_id: subscription.customer_id,
      pause_until: pauseUntil,
    }).catch(() => undefined)
    return new StepResponse(updated)
  }
)

/**
 * Workflow that pauses a subscription until a customer-selected date (maximum 3 months).
 */
export const pauseSubscriptionWorkflow = createWorkflow(
  "pause-subscription",
  function (input: PauseSubscriptionInput) {
    const updated = pauseSubscriptionStep(input)
    return new WorkflowResponse(updated)
  }
)

/**
 * Step that resumes a paused, skipped, or cancelled subscription back to "active"
 * and writes a "resumed" event.
 */
const resumeSubscriptionStep = createStep(
  "resume-subscription",
  async (input: ResumeSubscriptionInput, { container }) => {
    const service = container.resolve<SubscriptionModuleService>(
      SUBSCRIPTION_MODULE
    )
    const subscription = await loadOwnedSubscription(service, input)
    assertSubscriptionActionAllowed(
      subscription.status as SubscriptionStatus,
      "resume"
    )

    const now = resolveClockDate(input.now)
    const currentNext = new Date(subscription.next_renewal_at)
    let nextRenewalAt: Date
    if (input.next_renewal_at) {
      nextRenewalAt = new Date(input.next_renewal_at)
    } else if (currentNext.getTime() <= now.getTime()) {
      nextRenewalAt = computeNextRenewalDate(now, subscription.cadence_days)
    } else {
      nextRenewalAt = currentNext
    }

    await service.updateSubscriptions({
      id: subscription.id,
      status: "active",
      pause_until: null,
      skipped_until: null,
      cancel_reason: null,
      retry_count: 0,
      last_retry_at: null,
      next_renewal_at: nextRenewalAt,
    })

    await service.createSubscriptionEvents({
      subscription_id: subscription.id,
      event_type: "resumed",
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
      action: "subscription.resumed",
      entity_type: "subscription",
      entity_id: subscription.id,
      before_state: {
        status: subscription.status,
        pause_until: subscription.pause_until ?? null,
      },
      after_state: {
        status: "active",
        next_renewal_at: nextRenewalAt.toISOString(),
      },
      occurred_at: now,
    })

    const updated = await service.retrieveSubscription(subscription.id, {
      relations: ["items", "events"],
    })
    await sendSubscriptionLifecycleEmail(container, {
      event: "resumed",
      subscription_id: subscription.id,
      customer_id: subscription.customer_id,
      next_renewal_at: nextRenewalAt,
    }).catch(() => undefined)
    return new StepResponse(updated)
  }
)

/**
 * Workflow that resumes a paused, skipped, or cancelled subscription to active status.
 */
export const resumeSubscriptionWorkflow = createWorkflow(
  "resume-subscription",
  function (input: ResumeSubscriptionInput) {
    const updated = resumeSubscriptionStep(input)
    return new WorkflowResponse(updated)
  }
)

/**
 * Step that updates the saved payment provider and method token on a subscription
 * and logs a "payment_method_updated" event.
 */
const updateSubscriptionPaymentMethodStep = createStep(
  "update-subscription-payment-method",
  async (input: UpdateSubscriptionPaymentMethodInput, { container }) => {
    const service = container.resolve<SubscriptionModuleService>(
      SUBSCRIPTION_MODULE
    )
    const subscription = await loadOwnedSubscription(service, input)
    assertSubscriptionActionAllowed(
      subscription.status as SubscriptionStatus,
      "update_payment_method"
    )

    const now = new Date()
    const normalizedProvider = normalizeSubscriptionProviderId(
      input.payment_provider
    )
    const token = input.saved_payment_method_token.trim()
    const tokenSuffix = token.length > 4 ? token.slice(-4) : token

    await service.updateSubscriptions({
      id: subscription.id,
      payment_provider: normalizedProvider,
      saved_payment_method_token: token,
      ...(input.account_holder_id !== undefined
        ? { account_holder_id: input.account_holder_id }
        : {}),
    })

    await service.createSubscriptionEvents({
      subscription_id: subscription.id,
      event_type: "payment_method_updated",
      actor_type: input.actor_type ?? "customer",
      actor_id: input.actor_id ?? input.customer_id ?? null,
      occurred_at: now,
      payload: {
        payment_provider: normalizedProvider,
        token_last4: tokenSuffix,
      },
    })

    await recordPrivacyAuditLog(container, {
      actor_type: input.actor_type ?? "customer",
      actor_id: input.actor_id ?? input.customer_id ?? null,
      action: "subscription.payment_method_updated",
      entity_type: "subscription",
      entity_id: subscription.id,
      before_state: {
        payment_provider: subscription.payment_provider,
      },
      after_state: {
        payment_provider: normalizedProvider,
        token_last4: tokenSuffix,
      },
      occurred_at: now,
    })

    const updated = await service.retrieveSubscription(subscription.id, {
      relations: ["items", "events"],
    })
    return new StepResponse(updated)
  }
)

/**
 * Workflow that replaces the saved payment provider and method token for future renewals.
 */
export const updateSubscriptionPaymentMethodWorkflow = createWorkflow(
  "update-subscription-payment-method",
  function (input: UpdateSubscriptionPaymentMethodInput) {
    const updated = updateSubscriptionPaymentMethodStep(input)
    return new WorkflowResponse(updated)
  }
)

/**
 * Step that handles customer cancellation with optional reason + save offers
 * (pause up to 3 months or 20% off next 2 boxes) before final confirm cancellation,
 * writing both SubscriptionEvent and Privacy AuditLog records.
 */
const cancelSubscriptionStep = createStep(
  "cancel-subscription",
  async (input: CancelSubscriptionInput, { container }) => {
    const service = container.resolve<SubscriptionModuleService>(
      SUBSCRIPTION_MODULE
    )
    const subscription = await loadOwnedSubscription(service, input)
    assertSubscriptionActionAllowed(
      subscription.status as SubscriptionStatus,
      "cancel"
    )

    const now = resolveClockDate(input.now)
    const saveAction: CancelSaveAction = input.save_action ?? "confirm"
    const actorType = input.actor_type ?? "customer"
    const actorId = input.actor_id ?? input.customer_id ?? null
    const existingMeta =
      (subscription.metadata as Record<string, unknown> | null) ?? {}

    if (saveAction === "offer") {
      const saveOffers = [
        {
          id: "pause",
          label: "Pause for up to 3 months instead",
          max_months: 3,
        },
        {
          id: "discount_20_next_2",
          label: `Stay active with ${CANCEL_SAVE_OFFER_DISCOUNT_PCT}% off your next ${CANCEL_SAVE_OFFER_BOXES} boxes`,
          discount_pct: CANCEL_SAVE_OFFER_DISCOUNT_PCT,
          boxes: CANCEL_SAVE_OFFER_BOXES,
        },
      ]

      await service.createSubscriptionEvents({
        subscription_id: subscription.id,
        event_type: "cancel_save_offer_presented",
        actor_type: actorType,
        actor_id: actorId,
        occurred_at: now,
        payload: {
          reason: input.reason ?? null,
          offers: saveOffers.map((o) => o.id),
        },
      })

      await recordPrivacyAuditLog(container, {
        actor_type: actorType,
        actor_id: actorId,
        action: "subscription.cancel_save_offer_presented",
        entity_type: "subscription",
        entity_id: subscription.id,
        before_state: { status: subscription.status },
        after_state: {
          status: subscription.status,
          reason: input.reason ?? null,
          offers: saveOffers.map((o) => o.id),
        },
        occurred_at: now,
      })

      const refreshed = await service.retrieveSubscription(subscription.id, {
        relations: ["items", "events"],
      })
      return new StepResponse({
        ...refreshed,
        save_offers: saveOffers,
        offer_presented: true,
        cancelled: false,
      })
    }

    if (saveAction === "accept_pause") {
      const defaultPause = new Date(now.getTime())
      defaultPause.setUTCDate(defaultPause.getUTCDate() + 30)
      const pauseUntil = validatePauseUntilDate(
        input.pause_until ? new Date(input.pause_until) : defaultPause,
        now
      )
      const nextRenewalAt =
        new Date(subscription.next_renewal_at).getTime() < pauseUntil.getTime()
          ? pauseUntil
          : new Date(subscription.next_renewal_at)

      await service.updateSubscriptions({
        id: subscription.id,
        status: "paused",
        pause_until: pauseUntil,
        skipped_until: null,
        cancel_reason: null,
        next_renewal_at: nextRenewalAt,
        metadata: {
          ...existingMeta,
          last_save_offer: {
            offer: "pause",
            reason: input.reason ?? null,
            accepted_at: now.toISOString(),
          },
        },
      })

      await service.createSubscriptionEvents({
        subscription_id: subscription.id,
        event_type: "save_offer_accepted",
        actor_type: actorType,
        actor_id: actorId,
        occurred_at: now,
        payload: {
          offer: "pause",
          reason: input.reason ?? null,
          pause_until: pauseUntil.toISOString(),
        },
      })

      await recordPrivacyAuditLog(container, {
        actor_type: actorType,
        actor_id: actorId,
        action: "subscription.save_offer_pause",
        entity_type: "subscription",
        entity_id: subscription.id,
        before_state: { status: subscription.status },
        after_state: {
          status: "paused",
          pause_until: pauseUntil.toISOString(),
          reason: input.reason ?? null,
        },
        occurred_at: now,
      })

      const refreshed = await service.retrieveSubscription(subscription.id, {
        relations: ["items", "events"],
      })
      await sendSubscriptionLifecycleEmail(container, {
        event: "paused",
        subscription_id: subscription.id,
        customer_id: subscription.customer_id,
        pause_until: pauseUntil,
      }).catch(() => undefined)
      return new StepResponse(refreshed)
    }

    if (saveAction === "accept_discount") {
      const saveOfferDiscount = {
        rate_pct: CANCEL_SAVE_OFFER_DISCOUNT_PCT,
        remaining_boxes: CANCEL_SAVE_OFFER_BOXES,
        reason: input.reason ?? null,
        granted_at: now.toISOString(),
      }

      await service.updateSubscriptions({
        id: subscription.id,
        cancel_reason: null,
        metadata: {
          ...existingMeta,
          save_offer_discount: saveOfferDiscount,
        },
      })

      await service.createSubscriptionEvents({
        subscription_id: subscription.id,
        event_type: "save_offer_accepted",
        actor_type: actorType,
        actor_id: actorId,
        occurred_at: now,
        payload: {
          offer: "discount_20_next_2",
          rate_pct: CANCEL_SAVE_OFFER_DISCOUNT_PCT,
          remaining_boxes: CANCEL_SAVE_OFFER_BOXES,
          reason: input.reason ?? null,
        },
      })

      await recordPrivacyAuditLog(container, {
        actor_type: actorType,
        actor_id: actorId,
        action: "subscription.save_offer_discount",
        entity_type: "subscription",
        entity_id: subscription.id,
        before_state: {
          status: subscription.status,
          save_offer_discount: existingMeta.save_offer_discount ?? null,
        },
        after_state: {
          status: subscription.status,
          save_offer_discount: saveOfferDiscount,
        },
        occurred_at: now,
      })

      const refreshed = await service.retrieveSubscription(subscription.id, {
        relations: ["items", "events"],
      })
      return new StepResponse(refreshed)
    }

    await service.updateSubscriptions({
      id: subscription.id,
      status: "cancelled",
      pause_until: null,
      skipped_until: null,
      cancel_reason: input.reason ?? null,
    })

    await service.createSubscriptionEvents({
      subscription_id: subscription.id,
      event_type: "cancelled",
      actor_type: actorType,
      actor_id: actorId,
      occurred_at: now,
      payload: {
        reason: input.reason ?? null,
      },
    })

    await recordPrivacyAuditLog(container, {
      actor_type: actorType,
      actor_id: actorId,
      action: "subscription.cancelled",
      entity_type: "subscription",
      entity_id: subscription.id,
      before_state: {
        status: subscription.status,
        cancel_reason: subscription.cancel_reason ?? null,
      },
      after_state: {
        status: "cancelled",
        cancel_reason: input.reason ?? null,
      },
      occurred_at: now,
    })

    const updated = await service.retrieveSubscription(subscription.id, {
      relations: ["items", "events"],
    })
    await sendSubscriptionLifecycleEmail(container, {
      event: "cancelled",
      subscription_id: subscription.id,
      customer_id: subscription.customer_id,
      reason: input.reason ?? null,
    }).catch(() => undefined)
    return new StepResponse(updated)
  }
)

/**
 * Workflow that cancels a subscription and logs the cancellation event.
 */
export const cancelSubscriptionWorkflow = createWorkflow(
  "cancel-subscription",
  function (input: CancelSubscriptionInput) {
    const updated = cancelSubscriptionStep(input)
    return new WorkflowResponse(updated)
  }
)

export type CreditSubscriptionInput = SubscriptionCustomerContext & {
  amount: number
  reason: string
}

const creditSubscriptionStep = createStep(
  "credit-subscription",
  async (input: CreditSubscriptionInput, { container }) => {
    const amount = Math.round(Number(input.amount) * 100) / 100
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Subscription credit amount must be greater than 0."
      )
    }

    const reason = (input.reason ?? "").trim()
    if (!reason) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "A reason is required when issuing a subscription credit."
      )
    }

    const service = container.resolve<SubscriptionModuleService>(
      SUBSCRIPTION_MODULE
    )
    const subscription = await loadOwnedSubscription(service, input)

    const now = resolveClockDate()
    const actorType = input.actor_type ?? "admin"
    const actorId = input.actor_id ?? null

    const existingMeta = (subscription.metadata ?? {}) as Record<
      string,
      unknown
    >
    const previousBalance = Number(existingMeta.credit_balance ?? 0) || 0
    const nextBalance = Math.round((previousBalance + amount) * 100) / 100
    const history = Array.isArray(existingMeta.credit_history)
      ? existingMeta.credit_history
      : []

    const nextHistory = [
      ...history,
      {
        amount,
        currency_code: subscription.currency_code,
        reason,
        actor_id: actorId,
        issued_at: now.toISOString(),
      },
    ]

    await service.updateSubscriptions({
      id: subscription.id,
      metadata: {
        ...existingMeta,
        credit_balance: nextBalance,
        credit_history: nextHistory,
      },
    })

    await service.createSubscriptionEvents({
      subscription_id: subscription.id,
      event_type: "credited",
      actor_type: actorType,
      actor_id: actorId,
      occurred_at: now,
      payload: {
        amount,
        currency_code: subscription.currency_code,
        previous_balance: previousBalance,
        credit_balance: nextBalance,
        reason,
      },
    })

    await recordPrivacyAuditLog(container, {
      actor_type: actorType,
      actor_id: actorId,
      action: "subscription.credited",
      entity_type: "subscription",
      entity_id: subscription.id,
      before_state: { credit_balance: previousBalance },
      after_state: {
        credit_balance: nextBalance,
        amount,
        currency_code: subscription.currency_code,
        reason,
      },
      occurred_at: now,
    })

    const updated = await service.retrieveSubscription(subscription.id, {
      relations: ["items", "events"],
    })
    return new StepResponse(updated)
  }
)

/**
 * Issues a billing credit to a subscription's next renewal balance and records both
 * a SubscriptionEvent and an immutable Privacy AuditLog entry.
 */
export const creditSubscriptionWorkflow = createWorkflow(
  "credit-subscription",
  function (input: CreditSubscriptionInput) {
    const updated = creditSubscriptionStep(input)
    return new WorkflowResponse(updated)
  }
)
