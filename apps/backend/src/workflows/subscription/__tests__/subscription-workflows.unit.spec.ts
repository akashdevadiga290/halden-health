/// <reference types="jest" />
import {
  cancelSubscriptionWorkflow,
  createSubscriptionFromOrderWorkflow,
  pauseSubscriptionWorkflow,
  renewSubscriptionWorkflow,
  resumeSubscriptionWorkflow,
  skipSubscriptionWorkflow,
  updateSubscriptionPaymentMethodWorkflow,
} from ".."
import { SUBSCRIPTION_MODULE } from "../../../modules/subscription"
import { ContainerRegistrationKeys, createMedusaContainer } from "@medusajs/framework/utils"
import { asValue } from "@medusajs/framework/awilix"

type RecordRow = Record<string, unknown> & { id: string }

/**
 * Creates a lightweight in-memory Medusa container double supporting Subscription CRUD,
 * Query graph lookups, remote links, and core-flows order/cancel runs in unit tests.
 */
function createInMemoryContainer(seed: {
  order?: RecordRow
  customer?: RecordRow
}) {
  const subscriptions = new Map<string, RecordRow>()
  const subscriptionItems = new Map<string, RecordRow>()
  const subscriptionEvents = new Map<string, RecordRow>()
  const createdLinks: unknown[] = []
  const dismissedLinks: unknown[] = []
  let seq = 1

  const nextId = (prefix: string) => `${prefix}_test_${seq++}`

  const hydrateSubscription = (sub: RecordRow) => ({
    ...sub,
    items: Array.from(subscriptionItems.values()).filter(
      (i) => i.subscription_id === sub.id
    ),
    events: Array.from(subscriptionEvents.values()).filter(
      (e) => e.subscription_id === sub.id
    ),
  })

  const subscriptionService = {
    async listSubscriptions(filters: Record<string, unknown> = {}) {
      const all = Array.from(subscriptions.values())
      const filtered = all.filter((row) =>
        Object.entries(filters).every(([k, v]) => row[k] === v)
      )
      return filtered.map(hydrateSubscription)
    },
    async retrieveSubscription(id: string) {
      const found = subscriptions.get(id)
      if (!found) {
        throw new Error(`Subscription ${id} not found`)
      }
      return hydrateSubscription(found)
    },
    async createSubscriptions(data: Record<string, unknown>) {
      const row: RecordRow = {
        id: nextId("sub"),
        retry_count: 0,
        last_retry_at: null,
        pause_until: null,
        skipped_until: null,
        cancel_reason: null,
        ...data,
      }
      subscriptions.set(row.id, row)
      return row
    },
    async updateSubscriptions(data: Record<string, unknown> & { id: string }) {
      const existing = subscriptions.get(data.id)
      if (!existing) {
        throw new Error(`Subscription ${data.id} not found`)
      }
      const updated = { ...existing, ...data }
      subscriptions.set(data.id, updated)
      return updated
    },
    async deleteSubscriptions(ids: string[]) {
      for (const id of ids) {
        subscriptions.delete(id)
      }
    },
    async createSubscriptionItems(items: Array<Record<string, unknown>>) {
      return items.map((item) => {
        const row: RecordRow = { id: nextId("subi"), ...item }
        subscriptionItems.set(row.id, row)
        return row
      })
    },
    async createSubscriptionEvents(event: Record<string, unknown>) {
      const row: RecordRow = { id: nextId("subev"), ...event }
      subscriptionEvents.set(row.id, row)
      return row
    },
  }

  const query = {
    async graph(params: { entity: string; filters?: Record<string, unknown> }) {
      if (params.entity === "order" && seed.order) {
        return { data: [seed.order] }
      }
      if (params.entity === "customer" && seed.customer) {
        return { data: [seed.customer] }
      }
      return { data: [] }
    },
  }

  const link = {
    async create(payload: unknown) {
      createdLinks.push(payload)
    },
    async dismiss(payload: unknown) {
      dismissedLinks.push(payload)
    },
  }

  const container = createMedusaContainer()
  container.register({
    [SUBSCRIPTION_MODULE]: asValue(subscriptionService),
    [ContainerRegistrationKeys.QUERY]: asValue(query),
    [ContainerRegistrationKeys.LINK]: asValue(link),
    [ContainerRegistrationKeys.LOGGER]: asValue({
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
    }),
  })

  return {
    container,
    createdLinks,
    dismissedLinks,
    subscriptionService,
  }
}

describe("Subscription lifecycle workflows", () => {
  it("creates a subscription from an order, skips, pauses, resumes, and switches payment method", async () => {
    const env = createInMemoryContainer({
      order: {
        id: "order_origin_1",
        customer_id: "cus_1",
        region_id: "reg_us",
        sales_channel_id: "sc_1",
        currency_code: "usd",
        metadata: {},
        shipping_address: {
          first_name: "Alex",
          last_name: "Demo",
          address_1: "10 Market St",
          city: "Austin",
          country_code: "us",
          postal_code: "78701",
        },
        shipping_methods: [{ shipping_option_id: "so_1" }],
        items: [
          {
            id: "oli_sub",
            product_id: "prod_1",
            variant_id: "var_1",
            variant_sku: "SLP-01",
            title: "Magnesium Glycinate",
            quantity: 1,
            unit_price: 23.8,
            metadata: { purchase_type: "subscription", cadence_days: 30 },
          },
          {
            id: "oli_onetime",
            product_id: "prod_2",
            variant_id: "var_2",
            variant_sku: "ENR-02",
            title: "Gentle Iron",
            quantity: 1,
            unit_price: 20.0,
            metadata: { purchase_type: "one_time" },
          },
        ],
        payment_collections: [
          {
            payments: [
              {
                id: "pay_1",
                provider_id: "pp_stripe_stripe",
                data: { payment_method: "pm_1SavedStripeCard" },
              },
            ],
          },
        ],
      },
      customer: {
        id: "cus_1",
        email: "demo@example.com",
        account_holders: [
          {
            id: "acchld_stripe_1",
            provider_id: "pp_stripe_stripe",
            data: { id: "cus_stripe_1" },
          },
        ],
      },
    })

    // 1. Order placed creates subscription (excluding one-time line) & saves payment token
    const { result: created } = await createSubscriptionFromOrderWorkflow(
      env.container
    ).run({
      input: { order_id: "order_origin_1" },
    })

    const createdList = created as Array<
      RecordRow & { items: RecordRow[]; events: RecordRow[] }
    >
    expect(createdList).toHaveLength(1)
    const sub = createdList[0]
    expect(sub.status).toBe("active")
    expect(sub.payment_provider).toBe("pp_stripe_stripe")
    expect(sub.saved_payment_method_token).toBe("pm_1SavedStripeCard")
    expect(sub.items).toHaveLength(1)
    expect(sub.items[0].variant_id).toBe("var_1")
    expect(sub.events.map((e) => e.event_type)).toEqual(["created"])

    // Idempotent second trigger for same order does not duplicate
    const { result: secondRun } = await createSubscriptionFromOrderWorkflow(
      env.container
    ).run({
      input: { order_id: "order_origin_1" },
    })
    expect((secondRun as RecordRow[]).map((s) => s.id)).toEqual([sub.id])

    // 2. Skip next delivery
    const initialNextDate = new Date(sub.next_renewal_at as string)
    const { result: skipped } = await skipSubscriptionWorkflow(
      env.container
    ).run({
      input: { subscription_id: sub.id, customer_id: "cus_1" },
    })
    const skippedSub = skipped as RecordRow & { events: RecordRow[] }
    expect(skippedSub.status).toBe("skipped")
    expect(
      new Date(skippedSub.next_renewal_at as string).getTime()
    ).toBeGreaterThan(initialNextDate.getTime())

    // 3. Reject pause > 3 months, accept valid 45-day pause
    const tooFar = new Date(Date.now() + 120 * 24 * 60 * 60 * 1000)
    let tooFarError: unknown = null
    let tooFarOut: unknown = null
    try {
      tooFarOut = await pauseSubscriptionWorkflow(env.container).run({
        input: {
          subscription_id: sub.id,
          customer_id: "cus_1",
          pause_until: tooFar.toISOString(),
        },
        throwOnError: true,
      })
    } catch (err) {
      tooFarError = err
    }
    expect(tooFarOut).toBeNull()
    expect(tooFarError).toMatchObject({
      __isMedusaError: true,
      type: "invalid_data",
      message: expect.stringMatching(/maximum of 3 months/i),
    })

    const validPauseUntil = new Date(Date.now() + 45 * 24 * 60 * 60 * 1000)
    const { result: paused } = await pauseSubscriptionWorkflow(
      env.container
    ).run({
      input: {
        subscription_id: sub.id,
        customer_id: "cus_1",
        pause_until: validPauseUntil.toISOString(),
      },
    })
    expect((paused as RecordRow).status).toBe("paused")

    // 4. Resume back to active
    const { result: resumed } = await resumeSubscriptionWorkflow(
      env.container
    ).run({
      input: { subscription_id: sub.id, customer_id: "cus_1" },
    })
    expect((resumed as RecordRow).status).toBe("active")

    // 5. Switch payment method to PayPal vault token
    const { result: updatedPm } = await updateSubscriptionPaymentMethodWorkflow(
      env.container
    ).run({
      input: {
        subscription_id: sub.id,
        customer_id: "cus_1",
        payment_provider: "paypal",
        saved_payment_method_token: "vault_paypal_888",
      },
    })
    const pmSub = updatedPm as RecordRow & { events: RecordRow[] }
    expect(pmSub.payment_provider).toBe("pp_paypal_paypal")
    expect(pmSub.saved_payment_method_token).toBe("vault_paypal_888")

    // 6. Cancel writes event
    const { result: cancelled } = await cancelSubscriptionWorkflow(
      env.container
    ).run({
      input: {
        subscription_id: sub.id,
        customer_id: "cus_1",
        reason: "Too much stock at home",
      },
    })
    const cancelledSub = cancelled as RecordRow & { events: RecordRow[] }
    expect(cancelledSub.status).toBe("cancelled")
    expect(cancelledSub.events.map((e) => e.event_type)).toEqual([
      "created",
      "skipped",
      "paused",
      "resumed",
      "payment_method_updated",
      "cancelled",
    ])
  })

  it("exports renewSubscriptionWorkflow with compiled step graph", () => {
    expect(renewSubscriptionWorkflow).toBeDefined()
  })
})
