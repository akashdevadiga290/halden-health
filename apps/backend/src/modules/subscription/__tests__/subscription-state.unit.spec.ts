/// <reference types="jest" />
import {
  buildOffSessionPaymentSessionData,
  extractSavedPaymentDetails,
} from "../providers"
import {
  assertSubscriptionActionAllowed,
  computeMaxPauseDate,
  computeNextRenewalDate,
  computeRetryScheduleAfterFailure,
  isSubscriptionDueForRenewal,
  normalizeSubscriptionProviderId,
  validatePauseUntilDate,
} from "../state-machine"

describe("Subscription state machine and provider helpers", () => {
  it("computes cadence renewal dates accurately for 30, 60, and 90 days", () => {
    const start = new Date("2026-01-01T10:00:00.000Z")
    expect(computeNextRenewalDate(start, 30).toISOString()).toBe(
      "2026-01-31T10:00:00.000Z"
    )
    expect(computeNextRenewalDate(start, 60).toISOString()).toBe(
      "2026-03-02T10:00:00.000Z"
    )
    expect(computeNextRenewalDate(start, 90).toISOString()).toBe(
      "2026-04-01T10:00:00.000Z"
    )
  })

  it("enforces future pause_until dates with a 3-month maximum", () => {
    const now = new Date("2026-06-01T00:00:00.000Z")
    const validPause = new Date("2026-08-15T00:00:00.000Z")
    expect(validatePauseUntilDate(validPause, now)).toEqual(validPause)

    const maxPause = computeMaxPauseDate(now)
    expect(maxPause.toISOString()).toBe("2026-09-01T00:00:00.000Z")
    expect(validatePauseUntilDate(maxPause, now)).toEqual(maxPause)

    const pastDate = new Date("2026-05-30T00:00:00.000Z")
    expect(() => validatePauseUntilDate(pastDate, now)).toThrow(
      /future/i
    )

    const tooLongPause = new Date("2026-09-02T00:00:00.000Z")
    expect(() => validatePauseUntilDate(tooLongPause, now)).toThrow(
      /maximum of 3 months/i
    )
  })

  it("validates state transitions across Active, Skipped, Paused, Past due, and Cancelled", () => {
    // Skip only allowed from active
    expect(() => assertSubscriptionActionAllowed("active", "skip")).not.toThrow()
    expect(() => assertSubscriptionActionAllowed("paused", "skip")).toThrow()
    expect(() => assertSubscriptionActionAllowed("cancelled", "skip")).toThrow()

    // Pause allowed from active and skipped
    expect(() => assertSubscriptionActionAllowed("active", "pause")).not.toThrow()
    expect(() => assertSubscriptionActionAllowed("skipped", "pause")).not.toThrow()
    expect(() => assertSubscriptionActionAllowed("cancelled", "pause")).toThrow()

    // Resume allowed from paused, skipped, and cancelled
    expect(() => assertSubscriptionActionAllowed("paused", "resume")).not.toThrow()
    expect(() => assertSubscriptionActionAllowed("skipped", "resume")).not.toThrow()
    expect(() =>
      assertSubscriptionActionAllowed("cancelled", "resume")
    ).not.toThrow()
    expect(() => assertSubscriptionActionAllowed("active", "resume")).toThrow()

    // Renew allowed from active, skipped, and past_due (not paused/cancelled)
    expect(() => assertSubscriptionActionAllowed("active", "renew")).not.toThrow()
    expect(() =>
      assertSubscriptionActionAllowed("skipped", "renew")
    ).not.toThrow()
    expect(() =>
      assertSubscriptionActionAllowed("past_due", "renew")
    ).not.toThrow()
    expect(() => assertSubscriptionActionAllowed("paused", "renew")).toThrow()
    expect(() => assertSubscriptionActionAllowed("cancelled", "renew")).toThrow()
  })

  it("evaluates due dates, pause windows, and prepaid coverage before renewing", () => {
    const now = new Date("2026-06-15T12:00:00.000Z")

    expect(
      isSubscriptionDueForRenewal(
        {
          status: "active",
          next_renewal_at: "2026-06-15T11:00:00.000Z",
        },
        now
      )
    ).toBe(true)

    expect(
      isSubscriptionDueForRenewal(
        {
          status: "paused",
          next_renewal_at: "2026-06-10T00:00:00.000Z",
          pause_until: "2026-06-20T00:00:00.000Z",
        },
        now
      )
    ).toBe(false)

    expect(
      isSubscriptionDueForRenewal(
        {
          status: "active",
          next_renewal_at: "2026-06-10T00:00:00.000Z",
          prepaid_until: "2026-08-01T00:00:00.000Z",
        },
        now
      )
    ).toBe(false)

    expect(
      isSubscriptionDueForRenewal(
        {
          status: "cancelled",
          next_renewal_at: "2026-06-10T00:00:00.000Z",
        },
        now
      )
    ).toBe(false)
  })

  it("computes day 1, 3, and 7 retry schedule before cancelling on the 4th failure", () => {
    const t0 = new Date("2026-06-01T00:00:00.000Z")

    const fail1 = computeRetryScheduleAfterFailure(0, t0)
    expect(fail1.nextStatus).toBe("past_due")
    expect(fail1.nextRetryCount).toBe(1)
    expect(fail1.nextRetryAt?.toISOString()).toBe("2026-06-02T00:00:00.000Z")

    const fail2 = computeRetryScheduleAfterFailure(
      fail1.nextRetryCount,
      fail1.nextRetryAt!
    )
    expect(fail2.nextStatus).toBe("past_due")
    expect(fail2.nextRetryCount).toBe(2)
    expect(fail2.nextRetryAt?.toISOString()).toBe("2026-06-04T00:00:00.000Z")

    const fail3 = computeRetryScheduleAfterFailure(
      fail2.nextRetryCount,
      fail2.nextRetryAt!
    )
    expect(fail3.nextStatus).toBe("past_due")
    expect(fail3.nextRetryCount).toBe(3)
    expect(fail3.nextRetryAt?.toISOString()).toBe("2026-06-08T00:00:00.000Z")

    const fail4 = computeRetryScheduleAfterFailure(
      fail3.nextRetryCount,
      fail3.nextRetryAt!
    )
    expect(fail4.nextStatus).toBe("cancelled")
    expect(fail4.nextRetryAt).toBeNull()
  })

  it("extracts saved tokens and builds off-session payloads for Stripe and PayPal", () => {
    expect(normalizeSubscriptionProviderId("stripe")).toBe("pp_stripe_stripe")
    expect(normalizeSubscriptionProviderId("paypal")).toBe("pp_paypal_paypal")
    expect(normalizeSubscriptionProviderId("pp_stripe_stripe")).toBe(
      "pp_stripe_stripe"
    )

    const stripeExtracted = extractSavedPaymentDetails(
      [
        {
          payments: [
            {
              provider_id: "pp_stripe_stripe",
              data: { payment_method: "pm_1TestCard" },
            },
          ],
        },
      ],
      [{ id: "acchld_1", provider_id: "pp_stripe_stripe" }]
    )
    expect(stripeExtracted).toEqual({
      payment_provider: "pp_stripe_stripe",
      saved_payment_method_token: "pm_1TestCard",
      account_holder_id: "acchld_1",
    })

    const stripeSessionData = buildOffSessionPaymentSessionData({
      provider_id: "pp_stripe_stripe",
      saved_payment_method_token: "pm_1TestCard",
      subscription_id: "sub_1",
      order_id: "order_1",
    })
    expect(stripeSessionData).toMatchObject({
      off_session: true,
      confirm: true,
      payment_method: "pm_1TestCard",
    })

    const paypalExtracted = extractSavedPaymentDetails(
      [
        {
          payment_sessions: [
            {
              provider_id: "pp_paypal_paypal",
              data: {
                payment_source: {
                  token: { id: "vault_tok_99", type: "PAYMENT_METHOD_TOKEN" },
                },
              },
            },
          ],
        },
      ],
      [{ id: "acchld_pp", provider_id: "pp_paypal_paypal" }]
    )
    expect(paypalExtracted).toEqual({
      payment_provider: "pp_paypal_paypal",
      saved_payment_method_token: "vault_tok_99",
      account_holder_id: "acchld_pp",
    })

    const paypalSessionData = buildOffSessionPaymentSessionData({
      provider_id: "pp_paypal_paypal",
      saved_payment_method_token: "vault_tok_99",
      subscription_id: "sub_2",
      order_id: "order_2",
    })
    expect(paypalSessionData).toMatchObject({
      off_session: true,
      vault_id: "vault_tok_99",
      payment_source: {
        token: { id: "vault_tok_99", type: "PAYMENT_METHOD_TOKEN" },
      },
    })
  })
})
