/// <reference types="jest" />
import { createHmac } from "crypto"
import { asValue } from "@medusajs/framework/awilix"
import {
  ContainerRegistrationKeys,
  createMedusaContainer,
  Modules,
} from "@medusajs/framework/utils"
import { PRIVACY_MODULE } from "../../privacy"
import { SUBSCRIPTION_MODULE } from "../../subscription"
import { INTEGRATION_MODULE } from "../index"
import {
  ingestVerifiedPaymentWebhook,
  normalizeGatewayWebhookEvent,
  processPendingPaymentWebhooks,
  type PaymentGatewayName,
} from "../payment-webhooks"

type Row = Record<string, unknown> & { id: string }

/**
 * Builds an in-memory container with PaymentWebhookEvent store, IntegrationLog,
 * Subscription CRUD/events, Privacy AuditLog, and Locking.
 */
function createWebhookTestEnv() {
  const webhookEvents = new Map<string, Row>()
  const integrationLogs: Row[] = []
  const subscriptions = new Map<string, Row>()
  const subEvents: Row[] = []
  const auditLogs: Row[] = []
  let seq = 1

  subscriptions.set("sub_wh_1", {
    id: "sub_wh_1",
    customer_id: "cus_1",
    status: "active",
    metadata: {},
  })

  const integrationService = {
    async listPaymentWebhookEvents(filters: Record<string, unknown> = {}) {
      return Array.from(webhookEvents.values()).filter((row) =>
        Object.entries(filters).every(([k, v]) => row[k] === v)
      )
    },
    async retrievePaymentWebhookEvent(id: string) {
      const found = webhookEvents.get(id)
      if (!found) {
        throw new Error(`Missing webhook ${id}`)
      }
      return found
    },
    async createPaymentWebhookEvents(rows: Array<Record<string, unknown>>) {
      return rows.map((entry) => {
        const row: Row = { id: `pwh_${seq++}`, ...entry }
        webhookEvents.set(row.id, row)
        return row
      })
    },
    async updatePaymentWebhookEvents(payload: Row) {
      const existing = webhookEvents.get(payload.id)
      if (!existing) {
        throw new Error(`Missing webhook ${payload.id}`)
      }
      const next = { ...existing, ...payload }
      webhookEvents.set(payload.id, next)
      return next
    },
    async createIntegrationLogs(data: Record<string, unknown>) {
      const row: Row = { id: `ilog_${seq++}`, ...data }
      integrationLogs.push(row)
      return row
    },
  }

  const subscriptionService = {
    async retrieveSubscription(id: string) {
      return subscriptions.get(id)!
    },
    async updateSubscriptions(payload: Row) {
      const existing = subscriptions.get(payload.id)!
      const next = { ...existing, ...payload }
      subscriptions.set(payload.id, next)
      return next
    },
    async createSubscriptionEvents(data: Record<string, unknown>) {
      const row: Row = { id: `subev_${seq++}`, ...data }
      subEvents.push(row)
      return row
    },
  }

  const privacyService = {
    async createAuditLogs(data: Record<string, unknown>) {
      const row: Row = { id: `alog_${seq++}`, ...data }
      auditLogs.push(row)
      return row
    },
  }

  const container = createMedusaContainer()
  container.register({
    [INTEGRATION_MODULE]: asValue(integrationService),
    [SUBSCRIPTION_MODULE]: asValue(subscriptionService),
    [PRIVACY_MODULE]: asValue(privacyService),
    [Modules.LOCKING]: asValue({
      async execute<T>(_k: string, fn: () => Promise<T>) {
        return await fn()
      },
    }),
    [ContainerRegistrationKeys.LOGGER]: asValue({
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
    }),
  })

  return {
    container,
    webhookEvents,
    integrationLogs,
    subscriptions,
    subEvents,
    auditLogs,
  }
}

/**
 * Signs a test webhook payload for Stripe, PayPal, or Razorpay.
 */
function signTestWebhook(
  provider: PaymentGatewayName,
  rawBody: string
): Record<string, string> {
  if (provider === "stripe") {
    const ts = Math.floor(Date.now() / 1000)
    const v1 = createHmac("sha256", "whsec_stripe_test")
      .update(`${ts}.${rawBody}`)
      .digest("hex")
    return { "stripe-signature": `t=${ts},v1=${v1}` }
  }

  if (provider === "razorpay") {
    const sig = createHmac("sha256", "whsec_razorpay_test")
      .update(rawBody)
      .digest("hex")
    return { "x-razorpay-signature": sig }
  }

  const transmissionId = `tx_${Date.now()}`
  const transmissionTime = new Date().toISOString()
  const sig = createHmac("sha256", "whsec_paypal_hmac_test")
    .update(`${transmissionId}|${transmissionTime}|WH_PAYPAL_1|${rawBody}`)
    .digest("hex")
  return {
    "paypal-transmission-id": transmissionId,
    "paypal-transmission-time": transmissionTime,
    "paypal-transmission-sig": sig,
    "paypal-cert-url": "https://api.sandbox.paypal.com/cert.pem",
    "paypal-auth-algo": "SHA256withRSA",
  }
}

describe("Payment gateway webhooks (Stripe, PayPal, Razorpay) signature, storage, and replay CI tests", () => {
  const secrets = {
    stripe: "whsec_stripe_test",
    razorpay: "whsec_razorpay_test",
    paypalWebhookId: "WH_PAYPAL_1",
    paypalHmacFallbackSecret: "whsec_paypal_hmac_test",
  }

  it.each<PaymentGatewayName>(["stripe", "paypal", "razorpay"])(
    "rejects invalid %s signature before storage and applies replayed event strictly once",
    async (provider) => {
      const env = createWebhookTestEnv()

      const payload =
        provider === "stripe"
          ? {
              id: "evt_stripe_replay_1",
              type: "payment_intent.payment_failed",
              data: {
                object: {
                  id: "pi_1",
                  amount: 2380,
                  currency: "usd",
                  metadata: { subscription_id: "sub_wh_1" },
                },
              },
            }
          : provider === "paypal"
            ? {
                id: "evt_paypal_replay_1",
                event_type: "PAYMENT.CAPTURE.DENIED",
                resource: {
                  id: "cap_1",
                  custom_id: "sub_wh_1",
                  amount: { value: "23.80", currency_code: "GBP" },
                },
              }
            : {
                id: "evt_rzp_replay_1",
                event: "payment.failed",
                payload: {
                  payment: {
                    entity: {
                      id: "pay_rzp_1",
                      amount: 199000,
                      currency: "INR",
                      notes: { subscription_id: "sub_wh_1" },
                    },
                  },
                },
              }

      const rawBody = JSON.stringify(payload)

      // 1. Invalid signature -> 401 rejected, nothing stored
      const badRes = await ingestVerifiedPaymentWebhook(env.container, {
        provider,
        rawBody,
        body: payload,
        headers: {
          "stripe-signature": "t=1,v1=invalid",
          "x-razorpay-signature": "invalid",
          "paypal-transmission-id": "bad",
          "paypal-transmission-time": "2026-12-11T00:00:00Z",
          "paypal-transmission-sig": "invalid",
        },
        secrets,
        enqueueBackground: false,
      })
      expect(badRes.accepted).toBe(false)
      expect(badRes.status_code).toBe(401)
      expect(env.webhookEvents.size).toBe(0)

      // 2. Signed delivery stored once; replay returns deduplicated=true
      const headers = signTestWebhook(provider, rawBody)
      const first = await ingestVerifiedPaymentWebhook(env.container, {
        provider,
        rawBody,
        body: payload,
        headers,
        secrets,
        enqueueBackground: false,
      })
      const replay = await ingestVerifiedPaymentWebhook(env.container, {
        provider,
        rawBody,
        body: payload,
        headers,
        secrets,
        enqueueBackground: false,
      })

      expect(first).toMatchObject({
        accepted: true,
        deduplicated: false,
        normalized_action: "failed",
      })
      expect(replay).toMatchObject({
        accepted: true,
        deduplicated: true,
      })
      expect(env.webhookEvents.size).toBe(1)

      // 3. Background processor applies side effects once; second job sweep skips
      const run1 = await processPendingPaymentWebhooks(env.container)
      const run2 = await processPendingPaymentWebhooks(env.container)

      expect(run1).toEqual({ processed: 1, skipped: 0, failed: 0 })
      expect(run2).toEqual({ processed: 0, skipped: 0, failed: 0 })
      expect(env.subEvents).toHaveLength(1)
      expect(env.subEvents[0].event_type).toBe("webhook_failed")
      expect(env.auditLogs).toHaveLength(1)
      expect(env.auditLogs[0].action).toBe("payment.webhook_failed")
    }
  )

  it("normalizes succeeded, failed, refunded, and disputed events across Stripe, PayPal, and Razorpay", async () => {
    const cases: Array<{
      provider: PaymentGatewayName
      expectedAction: "succeeded" | "failed" | "refunded" | "disputed"
      body: Record<string, unknown>
    }> = [
      {
        provider: "stripe",
        expectedAction: "succeeded",
        body: { id: "s1", type: "payment_intent.succeeded", data: { object: { amount_received: 2400, currency: "usd", metadata: {} } } },
      },
      {
        provider: "stripe",
        expectedAction: "refunded",
        body: { id: "s2", type: "charge.refunded", data: { object: { amount_refunded: 1200, currency: "usd", metadata: {} } } },
      },
      {
        provider: "stripe",
        expectedAction: "disputed",
        body: { id: "s3", type: "charge.dispute.created", data: { object: { amount: 2400, currency: "usd", metadata: { subscription_id: "sub_wh_1" } } } },
      },
      {
        provider: "paypal",
        expectedAction: "succeeded",
        body: { id: "p1", event_type: "PAYMENT.CAPTURE.COMPLETED", resource: { amount: { value: "24.00", currency_code: "USD" } } },
      },
      {
        provider: "paypal",
        expectedAction: "refunded",
        body: { id: "p2", event_type: "PAYMENT.CAPTURE.REFUNDED", resource: { amount: { value: "10.00", currency_code: "USD" } } },
      },
      {
        provider: "paypal",
        expectedAction: "disputed",
        body: { id: "p3", event_type: "CUSTOMER.DISPUTE.CREATED", resource: { custom_id: "sub_wh_1" } },
      },
      {
        provider: "razorpay",
        expectedAction: "succeeded",
        body: { id: "r1", event: "payment.captured", payload: { payment: { entity: { id: "pay_1", amount: 200000, currency: "INR", notes: {} } } } },
      },
      {
        provider: "razorpay",
        expectedAction: "refunded",
        body: { id: "r2", event: "refund.processed", payload: { refund: { entity: { id: "rfnd_1", amount: 100000, currency: "INR", notes: {} } } } },
      },
      {
        provider: "razorpay",
        expectedAction: "disputed",
        body: { id: "r3", event: "payment.dispute.created", payload: { dispute: { entity: { id: "disp_1", amount: 200000, currency: "INR", notes: { subscription_id: "sub_wh_1" } } } } },
      },
    ]

    for (const c of cases) {
      const normalized = normalizeGatewayWebhookEvent(c.provider, c.body)
      expect(normalized.normalized_action).toBe(c.expectedAction)
    }

    // Disputed event moves linked subscription to past_due and flags dispute metadata
    const env = createWebhookTestEnv()
    const stripeDispute = cases[2].body
    const raw = JSON.stringify(stripeDispute)
    await ingestVerifiedPaymentWebhook(env.container, {
      provider: "stripe",
      rawBody: raw,
      body: stripeDispute,
      headers: signTestWebhook("stripe", raw),
      secrets,
      enqueueBackground: false,
    })
    await processPendingPaymentWebhooks(env.container)
    expect(env.subscriptions.get("sub_wh_1")?.status).toBe("past_due")
    expect(
      (env.subscriptions.get("sub_wh_1")?.metadata as { disputed: boolean })
        .disputed
    ).toBe(true)
  })
})
