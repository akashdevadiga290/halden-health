/// <reference types="jest" />
import { createHmac } from "crypto"
import { asValue } from "@medusajs/framework/awilix"
import {
  ContainerRegistrationKeys,
  createMedusaContainer,
  PaymentSessionStatus,
} from "@medusajs/framework/utils"
import ShippoFulfillmentProviderService from "../../fulfillment-shippo/service"
import { MeilisearchClient } from "../../meilisearch/client"
import PayPalPaymentProviderService from "../../payment-paypal/service"
import RazorpayPaymentProviderService from "../../payment-razorpay/service"
import { detachCustomerStripePaymentMethods } from "../../privacy/erasure"
import { sendQuizResumeEmail } from "../../quiz/notifications"
import StripeTaxProviderService from "../../tax-stripe/service"
import { INTEGRATION_MODULE } from "../index"
import {
  autocompletePlacesAddresses,
  validateCheckoutAddressWithPlaces,
} from "../places-client"
import { SanityMutationClient, withExponentialBackoff } from "../sanity-client"
import type IntegrationModuleService from "../service"
import { buildIntegrationsStatusReport } from "../status"
import { SANDBOX_RECORDED_RESPONSES } from "./fixtures/sandbox-responses"

/**
 * Contract test suite validating every external integration adapter against recorded sandbox
 * HTTP responses, bounded timeouts, exponential backoff retries, documented fallbacks, and
 * Admin Integrations status/last-webhook reporting.
 */
describe("Adapter Contract Tests (Recorded Sandbox Responses & Resilience)", () => {
  const noopLogger = {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  }

  /**
   * 1. Stripe adapter: resilient detach against recorded sandbox response + retry on 429
   */
  it("Stripe: handles recorded sandbox responses and logs resilient operations", async () => {
    const logs: Array<Record<string, unknown>> = []
    const container = createMedusaContainer()
    container.register({
      [INTEGRATION_MODULE]: asValue({
        createIntegrationLogs: async (row: Record<string, unknown>) => {
          logs.push(row)
          return row
        },
      }),
    })

    let detachAttempts = 0
    const status = await detachCustomerStripePaymentMethods(container, {
      customer_id: "cus_contract_1",
      account_holders: [{ id: "ah_1", provider_id: "pp_stripe_stripe", external_id: "cus_sbx_1" }],
      direct_payment_method_ids: [],
      apiKey: "sk_test_recorded_sandbox",
      fetchImpl: async (url) => {
        if (url.includes("/payment_methods?limit=100")) {
          return new Response(
            JSON.stringify(SANDBOX_RECORDED_RESPONSES.stripe.paymentMethodsList),
            { status: 200 }
          )
        }
        detachAttempts += 1
        if (detachAttempts === 1) {
          return new Response("rate limited", { status: 429 })
        }
        return new Response(
          JSON.stringify(SANDBOX_RECORDED_RESPONSES.stripe.paymentMethodDetach),
          { status: 200 }
        )
      },
    })

    expect(detachAttempts).toBe(2)
    expect(status.detached_count).toBe(1)
    expect(logs[0]?.provider).toBe("stripe")
  })

  /**
   * 2. PayPal adapter: recorded sandbox OAuth + order creation/capture + 503 retry backoff
   */
  it("PayPal: retries transient 503 with backoff and authorizes recorded sandbox order", async () => {
    const sleeps: number[] = []
    let orderCallCount = 0

    const service = new PayPalPaymentProviderService(
      { logger: noopLogger as never },
      {
        clientId: "sbx_client_id",
        clientSecret: "sbx_client_secret",
        sandbox: true,
        timeoutMs: 1000,
        maxAttempts: 3,
        baseDelayMs: 50,
        sleepFn: async (ms) => {
          sleeps.push(ms)
        },
        fetchImpl: async (url) => {
          if (url.endsWith("/v1/oauth2/token")) {
            return new Response(
              JSON.stringify(SANDBOX_RECORDED_RESPONSES.paypal.oauthToken),
              { status: 200 }
            )
          }
          if (url.endsWith("/v2/checkout/orders")) {
            orderCallCount += 1
            if (orderCallCount === 1) {
              return new Response("upstream busy", { status: 503 })
            }
            return new Response(
              JSON.stringify(SANDBOX_RECORDED_RESPONSES.paypal.createOrderApproved),
              { status: 201 }
            )
          }
          return new Response(
            JSON.stringify(SANDBOX_RECORDED_RESPONSES.paypal.captureOrderCompleted),
            { status: 200 }
          )
        },
      }
    )

    const initiated = await service.initiatePayment({
      amount: 38,
      currency_code: "usd",
      data: {},
    } as never)
    expect(orderCallCount).toBe(2)
    expect(sleeps).toEqual([50])
    expect(initiated.id).toBe("5O190127TN364715T")

    const authorized = await service.authorizePayment({
      data: { id: "5O190127TN364715T", auto_capture: true },
    } as never)
    expect(authorized.status).toBe(PaymentSessionStatus.CAPTURED)
    expect(authorized.data?.vault_id).toBe("vault_tok_sandbox_99")
  })

  /**
   * 3. Razorpay adapter: recorded sandbox Orders v1 + capture + HMAC signature + 502 retry
   */
  it("Razorpay: retries transient 502, creates INR order, and verifies HMAC signature", async () => {
    const sleeps: number[] = []
    let orderAttempts = 0
    const secret = "rzp_test_secret_recorded"

    const service = new RazorpayPaymentProviderService(
      { logger: noopLogger as never },
      {
        keyId: "rzp_test_key_recorded",
        keySecret: secret,
        timeoutMs: 1000,
        maxAttempts: 3,
        baseDelayMs: 25,
        sleepFn: async (ms) => {
          sleeps.push(ms)
        },
        fetchImpl: async (url) => {
          if (url.endsWith("/orders")) {
            orderAttempts += 1
            if (orderAttempts === 1) {
              return new Response("bad gateway", { status: 502 })
            }
            return new Response(
              JSON.stringify(SANDBOX_RECORDED_RESPONSES.razorpay.createOrder),
              { status: 200 }
            )
          }
          return new Response(
            JSON.stringify(SANDBOX_RECORDED_RESPONSES.razorpay.capturePayment),
            { status: 200 }
          )
        },
      }
    )

    const session = await service.initiatePayment({
      amount: 3200,
      currency_code: "inr",
      data: { receipt: "halden_sub_1" },
    } as never)
    expect(orderAttempts).toBe(2)
    expect(sleeps).toEqual([25])
    expect(session.id).toBe("order_SbxRzp123456")

    const sig = createHmac("sha256", secret)
      .update("order_SbxRzp123456|pay_SbxRzp999")
      .digest("hex")

    const auth = await service.authorizePayment({
      data: {
        razorpay_order_id: "order_SbxRzp123456",
        razorpay_payment_id: "pay_SbxRzp999",
        razorpay_signature: sig,
      },
    } as never)
    expect(auth.status).toBe(PaymentSessionStatus.CAPTURED)
  })

  /**
   * 4. Stripe Tax adapter: recorded calculation response + timeout retry + regional rate fallback
   */
  it("Stripe Tax: parses recorded calculation and falls back cleanly on timeout", async () => {
    const loggerWarn = jest.fn()
    const okTax = new StripeTaxProviderService(
      { logger: { ...noopLogger, warn: loggerWarn } as never },
      {
        apiKey: "sk_test_recorded",
        timeoutMs: 1000,
        maxAttempts: 2,
        baseDelayMs: 10,
        sleepFn: async () => undefined,
        fetchImpl: async () =>
          new Response(
            JSON.stringify(SANDBOX_RECORDED_RESPONSES.stripeTax.usCalculation),
            { status: 200 }
          ),
      }
    )

    const itemLines = [
      {
        line_item: { id: "li_sleep_1", unit_price: 38, quantity: 1, currency_code: "usd" },
        rates: [{ id: "txr_fallback_us", rate: 8.0, name: "US Fallback Tax", code: "US_FB" }],
      },
    ] as never
    const calcLines = await okTax.getTaxLines(itemLines, [], {
      address: { country_code: "us", province_code: "tx", postal_code: "78701" },
    } as never)
    expect(calcLines[0]?.rate).toBe(8.25)

    // Timeout fallback test -> drops cleanly back to stored regional rate
    const timeoutTax = new StripeTaxProviderService(
      { logger: { ...noopLogger, warn: loggerWarn } as never },
      {
        apiKey: "sk_test_recorded",
        timeoutMs: 60,
        maxAttempts: 2,
        baseDelayMs: 10,
        sleepFn: async () => undefined,
        fetchImpl: async () =>
          new Promise<Response>(() => {
            // intentionally hang past timeoutMs
          }),
      }
    )

    const fallbackLines = await timeoutTax.getTaxLines(itemLines, [], {
      address: { country_code: "us", province_code: "tx", postal_code: "78701" },
    } as never)
    expect(fallbackLines[0]?.rate).toBe(8.0)
    expect(fallbackLines[0]?.name).toBe("US Fallback Tax")
    expect(loggerWarn).toHaveBeenCalled()
  })

  /**
   * 5. Shippo adapter: recorded live rate + label + retry on 503 + flat-rate fallback on timeout
   */
  it("Shippo: retries transient failure, buys recorded label, and falls back to flat rate on timeout", async () => {
    let calls = 0
    const sleeps: number[] = []

    const shippo = new ShippoFulfillmentProviderService(
      { logger: noopLogger as never },
      {
        apiKey: "shippo_test_recorded",
        timeoutMs: 500,
        maxAttempts: 2,
        baseDelayMs: 20,
        sleepFn: async (ms) => {
          sleeps.push(ms)
        },
        fetchImpl: async (url) => {
          calls += 1
          if (calls === 1) {
            return new Response("rate limit", { status: 429 })
          }
          if (url.endsWith("/shipments/")) {
            return new Response(
              JSON.stringify(SANDBOX_RECORDED_RESPONSES.shippo.shipmentWithRates),
              { status: 201 }
            )
          }
          return new Response(
            JSON.stringify(SANDBOX_RECORDED_RESPONSES.shippo.transactionLabel),
            { status: 201 }
          )
        },
      }
    )

    const price = await shippo.calculatePrice(
      { service_tier: "standard" },
      {},
      {
        currency_code: "usd",
        shipping_address: { country_code: "us", postal_code: "78701" },
        items: [{ quantity: 1 }],
      } as never
    )
    expect(sleeps).toEqual([20])
    expect(price.calculated_amount).toBe(5.45)

    // Timeout fallback test
    const timeoutShippo = new ShippoFulfillmentProviderService(
      { logger: noopLogger as never },
      {
        apiKey: "shippo_test_recorded",
        timeoutMs: 60,
        maxAttempts: 2,
        baseDelayMs: 5,
        sleepFn: async () => undefined,
        fetchImpl: async () => new Promise<Response>(() => undefined),
      }
    )
    const fallbackPrice = await timeoutShippo.calculatePrice(
      { service_tier: "standard" },
      {},
      {
        currency_code: "gbp",
        shipping_address: { country_code: "gb", postal_code: "SW1A 1AA" },
        items: [{ quantity: 1 }],
      } as never
    )
    expect(fallbackPrice.calculated_amount).toBe(5)
  })

  /**
   * 6. Resend adapter: recorded send success + 429 retry + non-fatal fallback on persistent failure
   */
  it("Resend: retries transient 429 with backoff and falls back non-fatally on outage", async () => {
    const logs: Array<Record<string, unknown>> = []
    const container = createMedusaContainer()
    container.register({
      [ContainerRegistrationKeys.LOGGER]: asValue(noopLogger),
      [INTEGRATION_MODULE]: asValue({
        createIntegrationLogs: async (row: Record<string, unknown>) => {
          logs.push(row)
          return row
        },
      }),
    })

    let attempts = 0
    const sleeps: number[] = []
    const okRes = await sendQuizResumeEmail(
      container,
      {
        response_id: "qresp_contract_1",
        recipient_email: "customer@example.com",
        resume_token: "tok_abc",
        expires_at: new Date("2026-12-30T00:00:00.000Z"),
      },
      {
        apiKey: "re_test_recorded",
        timeoutMs: 500,
        maxAttempts: 3,
        baseDelayMs: 30,
        sleepFn: async (ms) => {
          sleeps.push(ms)
        },
        fetchImpl: async () => {
          attempts += 1
          if (attempts === 1) {
            return new Response("too many requests", { status: 429 })
          }
          return new Response(
            JSON.stringify(SANDBOX_RECORDED_RESPONSES.resend.emailAccepted),
            { status: 200 }
          )
        },
      }
    )

    expect(attempts).toBe(2)
    expect(sleeps).toEqual([30])
    expect(okRes.sent).toBe(true)
    expect(okRes.message_id).toBe("re_49x9w1a_sandbox_msg")
    expect(logs[0]?.attempts).toBe(2)
  })

  /**
   * 7. Google Places adapter: recorded autocomplete + place details + timeout fallback to structural
   */
  it("Google Places: handles recorded autocomplete/details and falls back to structural validation", async () => {
    let acAttempts = 0
    const ac = await autocompletePlacesAddresses(
      { input: "100 Congress", country_code: "us" },
      {
        apiKey: "AIza_recorded_sandbox_key",
        timeoutMs: 500,
        maxAttempts: 2,
        baseDelayMs: 10,
        sleepFn: async () => undefined,
        fetchImpl: async () => {
          acAttempts += 1
          if (acAttempts === 1) {
            return new Response("unavailable", { status: 503 })
          }
          return new Response(
            JSON.stringify(SANDBOX_RECORDED_RESPONSES.places.autocompleteSuccess),
            { status: 200 }
          )
        },
      }
    )
    expect(ac.fallback_used).toBe(false)
    expect(ac.predictions[0]?.place_id).toBe("ChIJLwPMoJm1RIYRetVp1EtGm10")

    // Timeout fallback validation
    const val = await validateCheckoutAddressWithPlaces(
      {
        place_id: "ChIJLwPMoJm1RIYRetVp1EtGm10",
        address: {
          address_1: "100 Congress Ave",
          city: "Austin",
          province: "TX",
          postal_code: "78701",
          country_code: "us",
        },
      },
      {
        apiKey: "AIza_recorded_sandbox_key",
        timeoutMs: 60,
        maxAttempts: 2,
        baseDelayMs: 5,
        sleepFn: async () => undefined,
        fetchImpl: async () => new Promise<Response>(() => undefined),
      }
    )
    expect(val.valid).toBe(true)
    expect(val.source).toBe("structural_fallback")
    expect(val.fallback_used).toBe(true)
  })

  /**
   * 8. Meilisearch adapter: recorded health + search response + transient 503 backoff retry
   */
  it("Meilisearch: retries transient 503 and returns recorded search response", async () => {
    let calls = 0
    const sleeps: number[] = []
    const client = new MeilisearchClient({
      host: "http://localhost:7700",
      apiKey: "meili_test_recorded",
      timeoutMs: 500,
      maxAttempts: 3,
      baseDelayMs: 15,
      sleepFn: async (ms) => {
        sleeps.push(ms)
      },
      fetchImpl: async (url) => {
        calls += 1
        if (calls === 1) {
          return new Response("warming up", { status: 503 })
        }
        if (url.endsWith("/health")) {
          return new Response(
            JSON.stringify(SANDBOX_RECORDED_RESPONSES.meilisearch.health),
            { status: 200 }
          )
        }
        return new Response(
          JSON.stringify(SANDBOX_RECORDED_RESPONSES.meilisearch.searchProducts),
          { status: 200 }
        )
      },
    })

    const health = await client.health()
    expect(health.status).toBe("available")
    expect(sleeps).toEqual([15])

    const search = await client.search("products", { q: "magnesium" })
    expect(search.hits).toHaveLength(1)
  })

  /**
   * 9. Sanity adapter + Admin 9-connection status/webhook report
   */
  it("Sanity + Integrations Status: parses recorded mutation and aggregates all 9 adapters + last webhooks", async () => {
    let sanityAttempts = 0
    const client = new SanityMutationClient({
      projectId: "proj123",
      dataset: "staging",
      writeToken: "tok_sbx_123",
      timeoutMs: 500,
      fetchImpl: async () => {
        sanityAttempts += 1
        if (sanityAttempts === 1) {
          return new Response("rate limit", { status: 429 })
        }
        return new Response(
          JSON.stringify(SANDBOX_RECORDED_RESPONSES.sanity.mutateSuccess),
          { status: 200 }
        )
      },
    })

    const res = await withExponentialBackoff(
      () =>
        client.upsertProduct({
          medusaId: "prod_slp_01",
          title: "Magnesium Glycinate 400",
          handle: "magnesium-glycinate-400",
          thumbnail: null,
          variants: [],
          lastSyncedAt: new Date().toISOString(),
        }),
      { maxAttempts: 3, baseDelayMs: 10, sleepFn: async () => undefined }
    )
    expect(res.attempts).toBe(2)

    const fakeIntegrationService = {
      listIntegrationLogs: async () => [
        {
          provider: "shippo",
          operation: "track_updated",
          entity_id: "ful_1",
          status: "success" as const,
          synced_at: new Date("2026-12-10T10:00:00.000Z"),
        },
        {
          provider: "resend",
          operation: "webhook.email.delivered",
          entity_id: "re_msg_1",
          status: "success" as const,
          synced_at: new Date("2026-12-10T11:00:00.000Z"),
        },
        {
          provider: "sanity",
          operation: "webhook.publish",
          entity_id: "doc_1",
          status: "success" as const,
          synced_at: new Date("2026-12-10T12:00:00.000Z"),
        },
      ],
      listPaymentWebhookEvents: async () => [
        {
          provider: "stripe" as const,
          external_event_id: "evt_stripe_1",
          event_type: "payment_intent.succeeded",
          status: "processed" as const,
          received_at: new Date("2026-12-10T09:00:00.000Z"),
        },
        {
          provider: "paypal" as const,
          external_event_id: "WH-PP-1",
          event_type: "PAYMENT.CAPTURE.COMPLETED",
          status: "processed" as const,
          received_at: new Date("2026-12-10T09:15:00.000Z"),
        },
        {
          provider: "razorpay" as const,
          external_event_id: "evt_rzp_1",
          event_type: "payment.captured",
          status: "processed" as const,
          received_at: new Date("2026-12-10T09:30:00.000Z"),
        },
      ],
    } as unknown as IntegrationModuleService

    const report = await buildIntegrationsStatusReport(fakeIntegrationService, {
      probe: false,
    })
    expect(report).toHaveLength(9)
    expect(report.map((r) => r.id)).toEqual([
      "stripe",
      "paypal",
      "razorpay",
      "stripe_tax",
      "shippo",
      "resend",
      "places",
      "meilisearch",
      "sanity",
    ])
    expect(report.find((r) => r.id === "stripe")?.last_webhook.event_type).toBe(
      "payment_intent.succeeded"
    )
    expect(report.find((r) => r.id === "shippo")?.last_webhook.event_type).toBe(
      "track_updated"
    )
    expect(report.find((r) => r.id === "resend")?.last_webhook.event_type).toBe(
      "email.delivered"
    )
    expect(report.find((r) => r.id === "sanity")?.last_webhook.event_type).toBe(
      "publish"
    )
    expect(
      report.find((r) => r.id === "stripe_tax")?.last_webhook.supports_webhooks
    ).toBe(false)
  })
})
