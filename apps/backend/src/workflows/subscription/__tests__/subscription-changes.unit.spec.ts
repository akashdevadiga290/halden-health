/// <reference types="jest" />
import { asValue } from "@medusajs/framework/awilix"
import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import {
  ContainerRegistrationKeys,
  createMedusaContainer,
} from "@medusajs/framework/utils"
import { POST as postCadence } from "../../../api/store/subscriptions/[id]/cadence/route"
import { POST as postCancel } from "../../../api/store/subscriptions/[id]/cancel/route"
import { POST as postItems } from "../../../api/store/subscriptions/[id]/items/route"
import { POST as postPrepaid } from "../../../api/store/subscriptions/[id]/prepaid/route"
import { POST as postReactivate } from "../../../api/store/subscriptions/[id]/reactivate/route"
import { POST as postSwap } from "../../../api/store/subscriptions/[id]/swap/route"
import { PRIVACY_MODULE } from "../../../modules/privacy"
import { SUBSCRIPTION_MODULE } from "../../../modules/subscription"
import { SubscriptionTestClock } from "../../../modules/subscription/clock"
import {
  renewSubscriptionWorkflow,
  SUBSCRIPTION_RENEWAL_HOOKS,
} from "../index"

type Row = Record<string, unknown> & { id: string }

/**
 * Builds an in-memory container supporting Subscription CRUD, SubscriptionItem CRUD,
 * SubscriptionEvent, Privacy AuditLog, and variant catalog lookups for self-service change tests.
 */
function createChangesContainer() {
  const subscriptions = new Map<string, Row>()
  const items = new Map<string, Row>()
  const events: Row[] = []
  const auditLogs: Row[] = []
  let seq = 1

  subscriptions.set("sub_1", {
    id: "sub_1",
    customer_id: "cus_1",
    region_id: "reg_us",
    sales_channel_id: "sc_1",
    currency_code: "usd",
    status: "active",
    cadence_days: 30,
    next_renewal_at: new Date("2026-05-15T10:00:00.000Z"),
    payment_provider: "pp_stripe_stripe",
    saved_payment_method_token: "pm_card_1",
    account_holder_id: "ah_1",
    prepaid_until: null,
    pause_until: null,
    skipped_until: null,
    retry_count: 0,
    cancel_reason: null,
    metadata: {},
  })

  items.set("subi_1", {
    id: "subi_1",
    subscription_id: "sub_1",
    product_id: "prod_1",
    variant_id: "var_1_30",
    title: "Magnesium Glycinate - 30 servings",
    sku: "SLP-01-30",
    quantity: 1,
    price_rule: { unit_price: 23.8 },
  })

  const hydrate = (row: Row) => ({
    ...row,
    items: Array.from(items.values()).filter((i) => i.subscription_id === row.id),
    events: events.filter((e) => e.subscription_id === row.id),
  })

  const subscriptionService = {
    async retrieveSubscription(id: string) {
      const row = subscriptions.get(id)
      if (!row) {
        throw new Error(`Missing subscription ${id}`)
      }
      return hydrate(row)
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
    async createSubscriptionItems(list: Array<Record<string, unknown>>) {
      return list.map((entry) => {
        const row: Row = { id: `subi_${++seq}`, ...entry }
        items.set(row.id, row)
        return row
      })
    },
    async updateSubscriptionItems(payload: Row) {
      const existing = items.get(payload.id)
      if (!existing) {
        throw new Error(`Missing subscription item ${payload.id}`)
      }
      const next = { ...existing, ...payload }
      items.set(payload.id, next)
      return next
    },
    async deleteSubscriptionItems(ids: string[]) {
      for (const id of ids) {
        items.delete(id)
      }
    },
    async createSubscriptionEvents(data: Record<string, unknown>) {
      const row: Row = { id: `subev_${++seq}`, ...data }
      events.push(row)
      return row
    },
  }

  const privacyService = {
    async createAuditLogs(data: Record<string, unknown>) {
      const row: Row = { id: `alog_${++seq}`, ...data }
      auditLogs.push(row)
      return row
    },
  }

  const query = {
    async graph(params: { entity: string; filters?: { id?: string } }) {
      if (params.entity === "product_variant") {
        if (params.filters?.id === "var_1_90") {
          return {
            data: [
              {
                id: "var_1_90",
                title: "90 servings",
                sku: "SLP-01-90",
                product: { id: "prod_1", title: "Magnesium Glycinate" },
                prices: [
                  {
                    currency_code: "usd",
                    amount: 61.2,
                    rules: { purchase_type: "subscription" },
                  },
                ],
              },
            ],
          }
        }
        if (params.filters?.id === "var_2_30") {
          return {
            data: [
              {
                id: "var_2_30",
                title: "30 servings",
                sku: "ENR-01-30",
                product: { id: "prod_2", title: "B-Complex Active" },
                prices: [
                  {
                    currency_code: "usd",
                    amount: 20,
                    rules: {},
                  },
                ],
              },
            ],
          }
        }
      }
      if (params.entity === "customer") {
        return {
          data: [
            {
              id: "cus_1",
              email: "subscriber@halden.demo",
              addresses: [],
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
    [PRIVACY_MODULE]: asValue(privacyService),
    [ContainerRegistrationKeys.QUERY]: asValue(query),
    [ContainerRegistrationKeys.LINK]: asValue({
      async create() {
        return
      },
    }),
    [ContainerRegistrationKeys.LOGGER]: asValue({
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
    }),
  })

  return { container, subscriptions, items, events, auditLogs }
}

/**
 * Helper invoking an authenticated Store subscription route handler with body.
 */
async function callRoute(
  handler: (req: never, res: MedusaResponse) => Promise<void>,
  container: ReturnType<typeof createChangesContainer>["container"],
  body: Record<string, unknown>
) {
  const jsonSpy = jest.fn()
  const req = {
    scope: container,
    params: { id: "sub_1" },
    auth_context: { actor_id: "cus_1" },
    validatedBody: body,
  } as unknown as AuthenticatedMedusaRequest
  const res = { json: jsonSpy } as unknown as MedusaResponse
  await handler(req as never, res)
  return jsonSpy.mock.calls[0][0].subscription as Row & {
    items: Row[]
    events: Row[]
    save_offers?: unknown[]
    offer_presented?: boolean
  }
}

describe("Store subscription changes (/swap, /items, /cadence, /prepaid, /cancel, /reactivate) and AuditLog", () => {
  it("supports swap, add/remove items, cadence+next_date, 3m prepaid switch, save-offer 20% off 2 boxes, cancel, and reactivate", async () => {
    const env = createChangesContainer()

    // 1. /swap: switch 30-serving variant to 90-serving format (resolved from variant catalog)
    const swapped = await callRoute(postSwap as never, env.container, {
      subscription_item_id: "subi_1",
      new_variant_id: "var_1_90",
    })
    expect(swapped.items[0]).toMatchObject({
      variant_id: "var_1_90",
      sku: "SLP-01-90",
      title: "Magnesium Glycinate - 90 servings",
      price_rule: { unit_price: 61.2 },
    })

    // 2. /items: add a 2nd item (15% sub discount computed when subscription rule not present), then remove first
    const added = await callRoute(postItems as never, env.container, {
      action: "add",
      variant_id: "var_2_30",
      quantity: 1,
    })
    expect(added.items).toHaveLength(2)
    expect(added.items[1]).toMatchObject({
      variant_id: "var_2_30",
      price_rule: { unit_price: 17 },
    })

    const removed = await callRoute(postItems as never, env.container, {
      action: "remove",
      subscription_item_id: "subi_1",
    })
    expect(removed.items).toHaveLength(1)
    expect(removed.items[0].variant_id).toBe("var_2_30")

    // 3. /cadence: update cadence to 60 days and move next renewal date
    const targetNextDate = new Date(Date.now() + 45 * 24 * 60 * 60 * 1000)
    const recadenced = await callRoute(postCadence as never, env.container, {
      cadence_days: 60,
      next_renewal_at: targetNextDate.toISOString(),
    })
    expect(recadenced.cadence_days).toBe(60)
    expect(new Date(recadenced.next_renewal_at as string).toISOString()).toBe(
      targetNextDate.toISOString()
    )

    // 4. /cancel with save_action="offer" presents pause + 20% off next 2 boxes without cancelling
    const offerResult = await callRoute(postCancel as never, env.container, {
      reason: "too_expensive",
      save_action: "offer",
    })
    expect(offerResult.status).toBe("active")
    expect(offerResult.offer_presented).toBe(true)
    expect(offerResult.save_offers).toHaveLength(2)

    // Accept the 20% off next 2 boxes save offer -> applied across next 2 renewals
    const acceptedDiscount = await callRoute(postCancel as never, env.container, {
      reason: "too_expensive",
      save_action: "accept_discount",
    })
    expect(acceptedDiscount.status).toBe("active")
    expect(
      (
        acceptedDiscount.metadata as {
          save_offer_discount: { rate_pct: number; remaining_boxes: number }
        }
      ).save_offer_discount
    ).toMatchObject({ rate_pct: 20, remaining_boxes: 2 })

    const chargedAmounts: number[] = []
    env.container.register({
      [SUBSCRIPTION_RENEWAL_HOOKS]: asValue({
        order_creator: async (payload: {
          items: Array<{ unit_price: number; quantity: number }>
        }) => {
          return { id: `ord_disc_${chargedAmounts.length + 1}` }
        },
        charger: async (input: { amount: number }) => {
          chargedAmounts.push(input.amount)
          return {
            payment_collection_id: "pc_1",
            payment_session_id: "ps_1",
            payment_id: `pay_${chargedAmounts.length}`,
            provider_id: "pp_stripe_stripe",
            captured: true,
          }
        },
      }),
    })

    const clock = new SubscriptionTestClock(targetNextDate)
    for (let box = 1; box <= 3; box++) {
      await renewSubscriptionWorkflow(env.container).run({
        input: {
          subscription_id: "sub_1",
          now: clock.now(),
        },
      })
      clock.advanceDays(60)
    }
    // Box 1 & 2 charged at 20% off $17 = $13.60; Box 3 returns to $17.00
    expect(chargedAmounts).toEqual([13.6, 13.6, 17])

    // 5. /prepaid: switch to 3-month prepaid plan (10% discount x 3 months = $45.90)
    const prepaid = await callRoute(postPrepaid as never, env.container, {})
    expect(prepaid.prepaid_until).toBeTruthy()
    expect(
      (prepaid.metadata as { billing_plan: string }).billing_plan
    ).toBe("prepaid_3m")
    expect(chargedAmounts[3]).toBe(45.9)

    // 6. Final cancel + /reactivate in one tap
    const cancelled = await callRoute(postCancel as never, env.container, {
      reason: "done_for_now",
      save_action: "confirm",
    })
    expect(cancelled.status).toBe("cancelled")
    expect(cancelled.cancel_reason).toBe("done_for_now")

    const reactivated = await callRoute(
      postReactivate as never,
      env.container,
      {}
    )
    expect(reactivated.status).toBe("active")
    expect(reactivated.cancel_reason).toBeNull()

    // Every change wrote both SubscriptionEvent rows AND Privacy AuditLog entries
    expect(env.events.map((e) => e.event_type)).toEqual([
      "item_swapped",
      "item_added",
      "item_removed",
      "cadence_changed",
      "cancel_save_offer_presented",
      "save_offer_accepted",
      "renewed",
      "renewed",
      "renewed",
      "switched_to_prepaid",
      "cancelled",
      "reactivated",
    ])
    expect(env.auditLogs.map((a) => a.action)).toEqual([
      "subscription.item_swapped",
      "subscription.item_added",
      "subscription.item_removed",
      "subscription.cadence_changed",
      "subscription.cancel_save_offer_presented",
      "subscription.save_offer_discount",
      "subscription.renewed",
      "subscription.renewed",
      "subscription.renewed",
      "subscription.switched_to_prepaid",
      "subscription.cancelled",
      "subscription.reactivated",
    ])
  })
})
