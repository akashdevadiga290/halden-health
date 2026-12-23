import { MedusaError } from "@medusajs/framework/utils"

export type SubscriptionStatus =
  | "active"
  | "skipped"
  | "paused"
  | "past_due"
  | "cancelled"

export type SubscriptionAction =
  | "skip"
  | "pause"
  | "resume"
  | "renew"
  | "update_payment_method"
  | "swap"
  | "update_items"
  | "change_cadence"
  | "switch_prepaid"
  | "reactivate"
  | "cancel"

export const MAX_PAUSE_MONTHS = 3
export const RETRY_OFFSET_DAYS = [1, 3, 7] as const
export const ALLOWED_SUBSCRIPTION_CADENCE_DAYS = [30, 60, 90] as const
export const PREPAID_PLAN_MONTHS = 3
export const PREPAID_PLAN_DAYS = 90
export const CANCEL_SAVE_OFFER_DISCOUNT_PCT = 20
export const CANCEL_SAVE_OFFER_BOXES = 2

/**
 * Adds a whole number of cadence days to a timestamp and returns the next renewal Date.
 */
export function computeNextRenewalDate(
  fromDate: Date,
  cadenceDays: number
): Date {
  const days = Number.isFinite(cadenceDays) && cadenceDays > 0 ? cadenceDays : 30
  const next = new Date(fromDate.getTime())
  next.setUTCDate(next.getUTCDate() + days)
  return next
}

/**
 * Computes the maximum allowed pause-until date (exactly 3 calendar months from now).
 */
export function computeMaxPauseDate(now: Date = new Date()): Date {
  const maxDate = new Date(now.getTime())
  maxDate.setUTCMonth(maxDate.getUTCMonth() + MAX_PAUSE_MONTHS)
  return maxDate
}

/**
 * Validates that a pause-until date is in the future and at most 3 months from now.
 */
export function validatePauseUntilDate(
  pauseUntil: Date,
  now: Date = new Date()
): Date {
  if (Number.isNaN(pauseUntil.getTime())) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Invalid pause_until date."
    )
  }

  if (pauseUntil.getTime() <= now.getTime()) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "pause_until must be in the future."
    )
  }

  const maxPauseDate = computeMaxPauseDate(now)
  if (pauseUntil.getTime() > maxPauseDate.getTime()) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Subscriptions can be paused for a maximum of 3 months."
    )
  }

  return pauseUntil
}

/**
 * Validates whether a lifecycle action is permitted from the subscription's current state.
 */
export function assertSubscriptionActionAllowed(
  currentStatus: SubscriptionStatus,
  action: SubscriptionAction
): void {
  if (action === "skip") {
    if (currentStatus !== "active") {
      throw new MedusaError(
        MedusaError.Types.NOT_ALLOWED,
        `Cannot skip a subscription in '${currentStatus}' status.`
      )
    }
    return
  }

  if (action === "pause") {
    if (currentStatus !== "active" && currentStatus !== "skipped") {
      throw new MedusaError(
        MedusaError.Types.NOT_ALLOWED,
        `Cannot pause a subscription in '${currentStatus}' status.`
      )
    }
    return
  }

  if (action === "resume") {
    if (
      currentStatus !== "paused" &&
      currentStatus !== "skipped" &&
      currentStatus !== "cancelled"
    ) {
      throw new MedusaError(
        MedusaError.Types.NOT_ALLOWED,
        `Cannot resume a subscription in '${currentStatus}' status.`
      )
    }
    return
  }

  if (action === "renew") {
    if (
      currentStatus !== "active" &&
      currentStatus !== "skipped" &&
      currentStatus !== "past_due"
    ) {
      throw new MedusaError(
        MedusaError.Types.NOT_ALLOWED,
        `Cannot renew a subscription in '${currentStatus}' status.`
      )
    }
    return
  }

  if (action === "update_payment_method") {
    if (currentStatus === "cancelled") {
      throw new MedusaError(
        MedusaError.Types.NOT_ALLOWED,
        "Cannot update payment method on a cancelled subscription. Resume it first."
      )
    }
    return
  }

  if (
    action === "swap" ||
    action === "update_items" ||
    action === "change_cadence"
  ) {
    if (currentStatus === "cancelled") {
      throw new MedusaError(
        MedusaError.Types.NOT_ALLOWED,
        `Cannot modify a cancelled subscription. Reactivate it first.`
      )
    }
    return
  }

  if (action === "switch_prepaid") {
    if (currentStatus !== "active" && currentStatus !== "skipped") {
      throw new MedusaError(
        MedusaError.Types.NOT_ALLOWED,
        `Cannot switch a '${currentStatus}' subscription to a 3-month prepaid plan.`
      )
    }
    return
  }

  if (action === "reactivate") {
    if (currentStatus !== "cancelled") {
      throw new MedusaError(
        MedusaError.Types.NOT_ALLOWED,
        `Only cancelled subscriptions can be reactivated (current status: '${currentStatus}').`
      )
    }
    return
  }

  if (action === "cancel" && currentStatus === "cancelled") {
    throw new MedusaError(
      MedusaError.Types.NOT_ALLOWED,
      "Subscription is already cancelled."
    )
  }
}

/**
 * Validates that a requested subscription cadence is one of 30, 60, or 90 days.
 */
export function validateSubscriptionCadenceDays(cadenceDays: number): number {
  if (!ALLOWED_SUBSCRIPTION_CADENCE_DAYS.includes(cadenceDays as 30 | 60 | 90)) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Cadence must be 30, 60, or 90 days."
    )
  }
  return cadenceDays
}

/**
 * Validates that a requested next renewal date is valid and strictly in the future.
 */
export function validateNextRenewalDate(
  nextDate: Date,
  now: Date = new Date()
): Date {
  if (Number.isNaN(nextDate.getTime())) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Invalid next_renewal_at date."
    )
  }
  if (nextDate.getTime() <= now.getTime()) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "next_renewal_at must be in the future."
    )
  }
  return nextDate
}

/**
 * Determines whether a subscription should be billed right now based on status, schedule,
 * and pause/prepaid windows.
 */
export function isSubscriptionDueForRenewal(
  subscription: {
    status: SubscriptionStatus
    next_renewal_at: Date | string
    pause_until?: Date | string | null
    prepaid_until?: Date | string | null
  },
  now: Date = new Date()
): boolean {
  if (subscription.status === "cancelled") {
    return false
  }

  const nextRenewal = new Date(subscription.next_renewal_at)
  if (Number.isNaN(nextRenewal.getTime()) || nextRenewal.getTime() > now.getTime()) {
    return false
  }

  if (subscription.status === "paused") {
    if (!subscription.pause_until) {
      return false
    }
    const pauseUntil = new Date(subscription.pause_until)
    if (pauseUntil.getTime() > now.getTime()) {
      return false
    }
  }

  if (subscription.prepaid_until) {
    const prepaidUntil = new Date(subscription.prepaid_until)
    if (prepaidUntil.getTime() > now.getTime()) {
      return false
    }
  }

  return true
}

/**
 * Computes the next retry timestamp following failed renewals (retries on day 1, 3, and 7)
 * or returns null once the 3rd retry has failed.
 */
export function computeRetryScheduleAfterFailure(
  currentRetryCount: number,
  now: Date = new Date()
): {
  nextStatus: "past_due" | "cancelled"
  nextRetryCount: number
  nextRetryAt: Date | null
} {
  const nextRetryCount = currentRetryCount + 1
  if (nextRetryCount > RETRY_OFFSET_DAYS.length) {
    return {
      nextStatus: "cancelled",
      nextRetryCount,
      nextRetryAt: null,
    }
  }

  const previousTotalDays =
    currentRetryCount > 0 ? RETRY_OFFSET_DAYS[currentRetryCount - 1] : 0
  const targetTotalDays = RETRY_OFFSET_DAYS[nextRetryCount - 1]
  const deltaDays = Math.max(1, targetTotalDays - previousTotalDays)

  const nextRetryAt = computeNextRenewalDate(now, deltaDays)
  return {
    nextStatus: "past_due",
    nextRetryCount,
    nextRetryAt,
  }
}

/**
 * Normalizes payment provider IDs ("stripe" -> "pp_stripe_stripe", "paypal" -> "pp_paypal_paypal")
 * while preserving full Medusa pp_* identifiers.
 */
export function normalizeSubscriptionProviderId(provider: string): string {
  const normalized = provider.trim().toLowerCase()
  if (normalized === "stripe") {
    return "pp_stripe_stripe"
  }
  if (normalized === "paypal") {
    return "pp_paypal_paypal"
  }
  if (normalized === "system" || normalized === "default") {
    return "pp_system_default"
  }
  return provider.trim()
}
