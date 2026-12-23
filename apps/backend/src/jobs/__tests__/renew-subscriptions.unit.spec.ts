/// <reference types="jest" />
import { asValue } from "@medusajs/framework/awilix"
import {
  ContainerRegistrationKeys,
  createMedusaContainer,
  Modules,
} from "@medusajs/framework/utils"
import { INTEGRATION_MODULE } from "../../modules/integration"
import { SUBSCRIPTION_MODULE } from "../../modules/subscription"
import { SubscriptionTestClock } from "../../modules/subscription/clock"
import {
  sendSubscriptionPaymentFailedEmail,
  type PaymentFailureEmailInput,
} from "../../modules/subscription/notifications"
import { buildOffSessionPaymentSessionData } from "../../modules/subscription/providers"
import {
  renewSubscriptionWorkflow,
  SUBSCRIPTION_RENEWAL_HOOKS,
} from "../../workflows/subscription"
import {
  config as cronConfig,
  runSubscriptionRenewalJob,
} from "../renew-subscriptions"

type Row = Record<string, unknown> & { id: string }

/**
 * Matches MikroORM-like filters (`$lte`, `$nin`, array `$in`) against in-memory rows.
 */
function matchesFilter(value: unknown, filter: unknown): boolean {
  if (Array.isArray(filter)) {
    return filter.includes(value)
  }
  if (filter && typeof filter === "object" && !(filter instanceof Date)) {
    const ops = filter as { $lte?: Date; $nin?: string[] }
    if (ops.$lte !== undefined) {
      if (!value) {
        return false
      }
      if (new Date(value as string | Date).getTime() > ops.$lte.getTime()) {
        return false
      }
    }
    if (ops.$nin !== undefined && ops.$nin.includes(String(value))) {
      return false
    }
    return true
  }
  return value === filter
}

/**
 * Builds an in-memory Medusa container supporting batch queries, locking, event bus,
 * IntegrationLog, and subscription CRUD for multi-month clock simulations.
 */
function createSimulationContainer(initialSubs: Row[]) {
  const subscriptions = new Map<string, Row>()
  const items = new Map<string, Row>()
  const events: Row[] = []
  const integrationLogs: Row[] = []
  const emittedEvents: Array<{ name: string; data: unknown }> = []
  const lockCalls: string[] = []
  let seq = 1

  for (const raw of initialSubs) {
    const rawItems = (raw.items as Row[] | undefined) ?? []
    const cleanSub = { ...raw }
    delete cleanSub.items
    subscriptions.set(cleanSub.id, cleanSub)
    for (const item of rawItems) {
      items.set(item.id, { ...item, subscription_id: cleanSub.id })
    }
  }

  const hydrate = (row: Row) => ({
    ...row,
    items: Array.from(items.values()).filter((i) => i.subscription_id === row.id),
    events: events.filter((e) => e.subscription_id === row.id),
  })

  const subscriptionService = {
    async listSubscriptions(
      filters: Record<string, unknown> = {},
      cfg: { take?: number; order?: Record<string, "ASC" | "DESC"> } = {}
    ) {
      let rows = Array.from(subscriptions.values()).filter((row) =>
        Object.entries(filters).every(([key, cond]) =>
          matchesFilter(row[key], cond)
        )
      )
      if (cfg.order?.next_renewal_at) {
        const dir = cfg.order.next_renewal_at === "DESC" ? -1 : 1
        rows = [...rows].sort(
          (a, b) =>
            (new Date(a.next_renewal_at as string | Date).getTime() -
              new Date(b.next_renewal_at as string | Date).getTime()) *
            dir
        )
      }
      if (typeof cfg.take === "number") {
        rows = rows.slice(0, cfg.take)
      }
      return rows.map(hydrate)
    },
    async retrieveSubscription(id: string) {
      const found = subscriptions.get(id)
      if (!found) {
        throw new Error(`Missing subscription ${id}`)
      }
      return hydrate(found)
    },
    async updateSubscriptions(payload: Row) {
      const existing = subscriptions.get(payload.id)
      if (!existing) {
        throw new Error(`Missing subscription ${payload.id}`)
      }
      const next = { ...existing, ...payload }
      subscriptions.set(payload.id, next)
      return hydrate(next)
    },
    async createSubscriptionEvents(data: Record<string, unknown>) {
      const row: Row = { id: `subev_${seq++}`, ...data }
      events.push(row)
      return row
    },
  }

  const integrationService = {
    async createIntegrationLogs(data: Record<string, unknown>) {
      const row: Row = { id: `ilog_${seq++}`, ...data }
      integrationLogs.push(row)
      return row
    },
  }

  const query = {
    async graph(params: { entity: string; filters?: { id?: string } }) {
      if (params.entity === "customer") {
        return {
          data: [
            {
              id: params.filters?.id ?? "cus_1",
              email: "subscriber@halden.demo",
              addresses: [
                {
                  first_name: "Halden",
                  last_name: "Demo",
                  address_1: "14 Bioactive Way",
                  city: "London",
                  country_code: "gb",
                  postal_code: "EC1A 1BB",
                },
              ],
              account_holders: [],
            },
          ],
        }
      }
      return { data: [] }
    },
  }

  const container = createMedusaContainer()
  container.register({
    [SUBSCRIPTION_MODULE]: asValue(subscriptionService),
    [INTEGRATION_MODULE]: asValue(integrationService),
    [ContainerRegistrationKeys.QUERY]: asValue(query),
    [ContainerRegistrationKeys.LINK]: asValue({
      async create() {
        return
      },
    }),
    [Modules.LOCKING]: asValue({
      async execute<T>(key: string, fn: () => Promise<T>) {
        lockCalls.push(key)
        return await fn()
      },
    }),
    [Modules.EVENT_BUS]: asValue({
      async emit(msg: { name: string; data: unknown }) {
        emittedEvents.push(msg)
      },
      async releaseGroupedEvents() {
        return
      },
      async clearGroupedEvents() {
        return
      },
    }),
    [ContainerRegistrationKeys.LOGGER]: asValue({
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
      debug: jest.fn(),
    }),
  })

  return {
    container,
    subscriptions,
    events,
    integrationLogs,
    emittedEvents,
    lockCalls,
  }
}

describe("Hourly subscription renewal job, retries, Resend emails, and 12-month TestClock", () => {
  it("declares an hourly cron schedule (0 * * * *)", () => {
    expect(cronConfig).toEqual({
      name: "renew-subscriptions",
      schedule: "0 * * * *",
    })
  })

  it("simulates 12 months of renewals deterministically via SubscriptionTestClock and enforces idempotency", async () => {
    const clock = new SubscriptionTestClock("2026-01-01T08:00:00.000Z")

    const env = createSimulationContainer([
      {
        id: "sub_stripe_1",
        customer_id: "cus_1",
        region_id: "reg_us",
        currency_code: "usd",
        status: "active",
        cadence_days: 30,
        next_renewal_at: new Date("2026-01-01T08:00:00.000Z"),
        payment_provider: "pp_stripe_stripe",
        saved_payment_method_token: "pm_card_visa",
        account_holder_id: "ah_stripe",
        prepaid_until: null,
        pause_until: null,
        retry_count: 0,
        metadata: {},
        items: [
          {
            id: "subi_1",
            variant_id: "var_slp01",
            title: "Magnesium Glycinate",
            quantity: 1,
            price_rule: { unit_price: 23.8 },
          },
        ],
      },
    ])

    let orderCounter = 0
    const orderCreator = jest.fn(async () => ({
      id: `ord_ren_${++orderCounter}`,
    }))

    const chargedProviders: string[] = []
    const charger = jest.fn(
      async (input: { payment_provider: string; order_id: string }) => {
        chargedProviders.push(input.payment_provider)
        return {
          payment_collection_id: `pc_${input.order_id}`,
          payment_session_id: `ps_${input.order_id}`,
          payment_id: `pay_${input.order_id}`,
          provider_id: input.payment_provider,
          captured: true,
        }
      }
    )

    // Simulate 12 monthly renewals (30-day cadence x 12)
    for (let month = 1; month <= 12; month++) {
      const summary = await runSubscriptionRenewalJob(env.container, {
        now: clock.now(),
        custom_charger: charger,
        custom_order_creator: orderCreator,
      })
      expect(summary.renewed).toBe(1)

      // Running a second time in the same hour is strictly idempotent
      const duplicateRun = await runSubscriptionRenewalJob(env.container, {
        now: clock.now(),
        custom_charger: charger,
        custom_order_creator: orderCreator,
      })
      expect(duplicateRun.renewed).toBe(0)
      expect(duplicateRun.processed).toBe(0)

      clock.advanceDays(30)
    }

    expect(charger).toHaveBeenCalledTimes(12)
    expect(chargedProviders.every((p) => p === "pp_stripe_stripe")).toBe(true)
    expect(env.lockCalls.length).toBe(12)

    const finalSub = env.subscriptions.get("sub_stripe_1")!
    expect(finalSub.status).toBe("active")
    expect(finalSub.retry_count).toBe(0)
    expect(finalSub.last_order_id).toBe("ord_ren_12")

    // Re-invoking with the exact already-renewed cycle key skips idempotently
    const lastCycleKey = (
      finalSub.metadata as { last_renewed_cycle_key: string }
    ).last_renewed_cycle_key
    expect(lastCycleKey).toBe("sub_stripe_1:2026-11-27T08:00:00.000Z")

    finalSub.next_renewal_at = new Date("2026-11-27T08:00:00.000Z")
    env.container.register({
      [SUBSCRIPTION_RENEWAL_HOOKS]: asValue({
        charger,
        order_creator: orderCreator,
      }),
    })
    const idempotentDirect = await renewSubscriptionWorkflow(env.container).run({
      input: {
        subscription_id: "sub_stripe_1",
        now: clock.now(),
      },
    })
    expect(idempotentDirect.result.already_processed).toBe(true)
    expect(charger).toHaveBeenCalledTimes(12)
  })

  it("handles declined PayPal payments with day 1, 3, and 7 retries -> cancelled and triggers Resend email on each failure", async () => {
    const clock = new SubscriptionTestClock("2026-03-01T10:00:00.000Z")

    const env = createSimulationContainer([
      {
        id: "sub_paypal_fail",
        customer_id: "cus_fail",
        region_id: "reg_gb",
        currency_code: "gbp",
        status: "active",
        cadence_days: 30,
        next_renewal_at: new Date("2026-03-01T10:00:00.000Z"),
        payment_provider: "pp_paypal_paypal",
        saved_payment_method_token: "vault_tok_99",
        account_holder_id: "ah_paypal",
        prepaid_until: null,
        pause_until: null,
        retry_count: 0,
        metadata: {},
        items: [
          {
            id: "subi_pp",
            variant_id: "var_slp01",
            title: "Magnesium Glycinate",
            quantity: 1,
            price_rule: { unit_price: 18.7 },
          },
        ],
      },
    ])

    let orderSeq = 1
    const orderCreator = jest.fn(async () => ({
      id: `ord_fail_${orderSeq++}`,
    }))
    const orderCanceller = jest.fn(async () => {
      return
    })

    const paypalSessionPayload = buildOffSessionPaymentSessionData({
      provider_id: "pp_paypal_paypal",
      saved_payment_method_token: "vault_tok_99",
      subscription_id: "sub_paypal_fail",
      order_id: "ord_fail_1",
    })
    expect(paypalSessionPayload).toMatchObject({
      off_session: true,
      intent: "CAPTURE",
      vault_id: "vault_tok_99",
    })

    const sentEmails: PaymentFailureEmailInput[] = []
    const emailSpy = jest.fn(async (input: PaymentFailureEmailInput) => {
      sentEmails.push(input)
      return {
        sent: true,
        provider: "resend" as const,
        recipient: input.customer_email ?? null,
        message_id: `re_msg_${sentEmails.length}`,
        update_payment_url: `http://localhost:8000/account/subscriptions/${input.subscription_id}?action=update-payment`,
      }
    })

    const failingCharger = jest.fn(async () => {
      throw new Error("Card declined (insufficient funds)")
    })

    // Attempt 0 (Day 0): fails -> past_due, retry #1 scheduled for Day +1 (2026-03-02)
    const day0 = await runSubscriptionRenewalJob(env.container, {
      now: clock.now(),
      custom_charger: failingCharger,
      custom_email_sender: emailSpy,
      custom_order_creator: orderCreator,
      custom_order_canceller: orderCanceller,
    })
    expect(day0.failed).toBe(1)
    expect(env.subscriptions.get("sub_paypal_fail")?.status).toBe("past_due")
    expect(
      (
        env.subscriptions.get("sub_paypal_fail")?.next_renewal_at as Date
      ).toISOString()
    ).toBe("2026-03-02T10:00:00.000Z")

    // Advance 1 day -> Retry #1 fails -> past_due, retry #2 scheduled for Day 3 total (+2 days = 2026-03-04)
    clock.advanceDays(1)
    await runSubscriptionRenewalJob(env.container, {
      now: clock.now(),
      custom_charger: failingCharger,
      custom_email_sender: emailSpy,
      custom_order_creator: orderCreator,
      custom_order_canceller: orderCanceller,
    })
    expect(env.subscriptions.get("sub_paypal_fail")?.status).toBe("past_due")
    expect(
      (
        env.subscriptions.get("sub_paypal_fail")?.next_renewal_at as Date
      ).toISOString()
    ).toBe("2026-03-04T10:00:00.000Z")

    // Advance 2 days (Day 3 total) -> Retry #2 fails -> past_due, retry #3 scheduled for Day 7 total (+4 days = 2026-03-08)
    clock.advanceDays(2)
    await runSubscriptionRenewalJob(env.container, {
      now: clock.now(),
      custom_charger: failingCharger,
      custom_email_sender: emailSpy,
      custom_order_creator: orderCreator,
      custom_order_canceller: orderCanceller,
    })
    expect(env.subscriptions.get("sub_paypal_fail")?.status).toBe("past_due")
    expect(
      (
        env.subscriptions.get("sub_paypal_fail")?.next_renewal_at as Date
      ).toISOString()
    ).toBe("2026-03-08T10:00:00.000Z")

    // Advance 4 days (Day 7 total) -> Retry #3 fails -> cancelled permanently
    clock.advanceDays(4)
    await runSubscriptionRenewalJob(env.container, {
      now: clock.now(),
      custom_charger: failingCharger,
      custom_email_sender: emailSpy,
      custom_order_creator: orderCreator,
      custom_order_canceller: orderCanceller,
    })

    const finalSub = env.subscriptions.get("sub_paypal_fail")!
    expect(finalSub.status).toBe("cancelled")
    expect(finalSub.retry_count).toBe(4)
    expect(finalSub.cancel_reason).toBe("payment_failed_max_retries")
    expect(orderCanceller).toHaveBeenCalledTimes(4)
    expect(sentEmails).toHaveLength(4)
    expect(sentEmails.map((e) => e.status)).toEqual([
      "past_due",
      "past_due",
      "past_due",
      "cancelled",
    ])
    expect(
      env.emittedEvents.filter((e) => e.name === "subscription.renewal_failed")
    ).toHaveLength(4)
  })

  it("sends update-payment email through Resend HTTP API and logs outcome", async () => {
    const prevOverride = process.env.RESEND_TEST_OVERRIDE_TO
    delete process.env.RESEND_TEST_OVERRIDE_TO

    try {
      const { container, integrationLogs } = createSimulationContainer([])
      const resendCalls: Array<{ url: string; body: Record<string, unknown> }> = []

      const res = await sendSubscriptionPaymentFailedEmail(
        container,
        {
          subscription_id: "sub_email_1",
          customer_id: "cus_1",
          customer_email: "buyer@halden.demo",
          status: "past_due",
          retry_count: 1,
          next_retry_at: new Date("2026-03-02T10:00:00.000Z"),
          amount: 23.8,
          currency_code: "usd",
          reason: "Card declined",
        },
        {
          apiKey: "re_test_key_123",
          fetchImpl: async (url, init) => {
            resendCalls.push({
              url,
              body: JSON.parse(String(init?.body ?? "{}")),
            })
            return new Response(JSON.stringify({ id: "email_123" }), {
              status: 200,
            })
          },
        }
      )

      expect(res.sent).toBe(true)
      expect(res.message_id).toBe("email_123")
      expect(resendCalls[0].url).toBe("https://api.resend.com/emails")
      expect(resendCalls[0].body.to).toEqual(["buyer@halden.demo"])
      expect(String(resendCalls[0].body.html)).toContain(
        "/account/subscriptions/sub_email_1?action=update-payment"
      )
      expect(integrationLogs[0]).toMatchObject({
        provider: "resend",
        operation: "subscription.update_payment_email",
        status: "success",
      })
    } finally {
      if (prevOverride !== undefined) {
        process.env.RESEND_TEST_OVERRIDE_TO = prevOverride
      }
    }
  })

  it("processes due subscriptions across bounded batches without skipping unmutated prepaid rows", async () => {
    const clock = new SubscriptionTestClock("2026-04-01T12:00:00.000Z")
    const dueRows: Row[] = [
      {
        id: "sub_prepaid_skip",
        customer_id: "cus_1",
        region_id: "reg_us",
        currency_code: "usd",
        status: "active",
        cadence_days: 30,
        next_renewal_at: new Date("2026-04-01T08:00:00.000Z"),
        prepaid_until: new Date("2026-06-01T08:00:00.000Z"),
        payment_provider: "pp_stripe_stripe",
        saved_payment_method_token: "pm_1",
        retry_count: 0,
        metadata: {},
        items: [
          {
            id: "subi_p",
            variant_id: "var_1",
            title: "Prepaid Item",
            quantity: 1,
            price_rule: { unit_price: 20 },
          },
        ],
      },
    ]

    for (let i = 1; i <= 5; i++) {
      dueRows.push({
        id: `sub_batch_${i}`,
        customer_id: "cus_1",
        region_id: "reg_us",
        currency_code: "usd",
        status: "active",
        cadence_days: 30,
        next_renewal_at: new Date(`2026-04-01T09:0${i}:00.000Z`),
        prepaid_until: null,
        payment_provider: "pp_stripe_stripe",
        saved_payment_method_token: `pm_${i}`,
        retry_count: 0,
        metadata: {},
        items: [
          {
            id: `subi_${i}`,
            variant_id: "var_1",
            title: "Pack",
            quantity: 1,
            price_rule: { unit_price: 20 },
          },
        ],
      })
    }

    const env = createSimulationContainer(dueRows)
    let orderNum = 1
    const orderCreator = jest.fn(async () => ({
      id: `ord_b_${orderNum++}`,
    }))

    const summary = await runSubscriptionRenewalJob(env.container, {
      now: clock.now(),
      batchSize: 2,
      custom_order_creator: orderCreator,
      custom_charger: async (input) => ({
        payment_collection_id: "pc_b",
        payment_session_id: "ps_b",
        payment_id: `pay_${input.order_id}`,
        provider_id: input.payment_provider,
        captured: true,
      }),
    })

    expect(summary.batches).toBeGreaterThanOrEqual(3)
    expect(summary.skipped).toBe(1)
    expect(summary.renewed).toBe(5)
    expect(summary.failed).toBe(0)
  })
})
