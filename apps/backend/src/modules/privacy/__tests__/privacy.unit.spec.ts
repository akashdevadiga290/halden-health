/// <reference types="jest" />
import { EventEmitter } from "events"
import { asValue } from "@medusajs/framework/awilix"
import type { MedusaResponse } from "@medusajs/framework/http"
import {
  ContainerRegistrationKeys,
  createMedusaContainer,
  Modules,
} from "@medusajs/framework/utils"
import { GET as getAdminAuditExport } from "../../../api/admin/privacy/audit-logs/export/route"
import { GET as getAdminAuditLogs } from "../../../api/admin/privacy/audit-logs/route"
import { GET as getAdminSupportQuizAccess } from "../../../api/admin/quiz/responses/[id]/support-access/route"
import { GET as getStoreCustomerAuditLogs } from "../../../api/store/customers/me/audit-logs/route"
import { GET as getStoreCustomerDataExport } from "../../../api/store/customers/me/data-export/route"
import { DELETE as deleteStoreCustomerHealthData } from "../../../api/store/customers/me/health-data/route"
import handlePrivacyAuthAudit from "../../../subscribers/privacy-auth-audit"
import handlePrivacyPriceAndRuleAudit from "../../../subscribers/privacy-price-rule-audit"
import { INTEGRATION_MODULE } from "../../integration"
import { QUIZ_MODULE } from "../../quiz"
import { encryptQuizAnswers } from "../../quiz/encryption"
import { SUBSCRIPTION_MODULE } from "../../subscription"
import {
  auditAuthLoginMiddleware,
  PRIVACY_ERASURE_HOOKS,
  PRIVACY_MODULE,
} from "../index"
import PrivacyModuleService from "../service"

/**
 * Builds an in-memory container wiring Privacy, Quiz, Subscription, Customer, Orders,
 * and Integration logs so erasure, export, support access, and audit subscribers run cleanly.
 */
function createPrivacyTestHarness() {
  let seq = 1
  const nextId = (prefix: string) => `${prefix}_${seq++}`

  const auditLogs: Array<Record<string, unknown>> = []
  const consentStore = new Map<string, Record<string, unknown>>()
  const responseStore = new Map<string, Record<string, unknown>>()
  const regimenStore = new Map<string, Record<string, unknown>>()
  const subscriptionStore = new Map<string, Record<string, unknown>>()
  const integrationLogs: Array<Record<string, unknown>> = []

  const customers = new Map<string, Record<string, unknown>>()
  const orders = new Map<string, Record<string, unknown>>()

  customers.set("cus_privacy_1", {
    id: "cus_privacy_1",
    email: "alice.sensitive@example.com",
    first_name: "Alice",
    last_name: "Rivera",
    phone: "+15550001111",
    company_name: "Halden Member",
    created_at: new Date("2026-01-10T00:00:00.000Z"),
    metadata: {
      anonymous_id: "anon_linked_1",
      health_profile: { goal: "sleep" },
      medications: ["thyroid_medication"],
      loyalty_tier: "member",
    },
    addresses: [{ id: "addr_1", city: "Seattle", country_code: "us" }],
    account_holders: [
      {
        id: "ah_stripe_1",
        provider_id: "pp_stripe_stripe",
        external_id: "cus_stripe_ext_1",
        data: { id: "cus_stripe_ext_1" },
      },
      {
        id: "ah_paypal_1",
        provider_id: "pp_paypal_paypal",
        external_id: "pp_vault_cust_1",
        data: { id: "pp_vault_cust_1" },
      },
    ],
  })

  orders.set("ord_acc_1", {
    id: "ord_acc_1",
    display_id: 1001,
    customer_id: "cus_privacy_1",
    status: "completed",
    currency_code: "usd",
    total: 52.0,
    created_at: new Date("2026-02-01T00:00:00.000Z"),
    items: [
      { id: "oi_1", title: "Magnesium Glycinate 400", quantity: 1, unit_price: 28 },
    ],
  })

  consentStore.set("cons_1", {
    id: "cons_1",
    customer_id: "cus_privacy_1",
    anonymous_id: "anon_linked_1",
    purpose: "health_quiz_processing",
    version: "2026-12-01",
    given_at: new Date("2026-02-01T10:00:00.000Z"),
    withdrawn_at: null,
    ip_hash: "abc123",
    user_agent: "Mozilla/5.0",
    metadata: null,
  })

  responseStore.set("qresp_1", {
    id: "qresp_1",
    quiz_id: "quiz_1",
    quiz_version: 1,
    customer_id: "cus_privacy_1",
    anonymous_id: "anon_linked_1",
    consent_id: "cons_1",
    status: "completed",
    current_step: 6,
    encrypted_answers: encryptQuizAnswers({
      age_range: "30_44",
      ranked_goals: ["sleep"],
      medications: ["thyroid_medication"],
    }),
    completed_at: new Date("2026-02-01T10:05:00.000Z"),
    linked_at: new Date("2026-02-01T10:06:00.000Z"),
  })

  regimenStore.set("regm_1", {
    id: "regm_1",
    response_id: "qresp_1",
    customer_id: "cus_privacy_1",
    anonymous_id: "anon_linked_1",
    headline_summary: "Your 2-product plan for sleep.",
    items: [{ sku: "SLP-01", title: "Magnesium Glycinate 400" }],
    removed_for_safety: [],
    is_saved: true,
    saved_at: new Date("2026-02-01T10:10:00.000Z"),
  })

  subscriptionStore.set("sub_1", {
    id: "sub_1",
    customer_id: "cus_privacy_1",
    status: "active",
    cadence_days: 30,
    next_renewal_at: new Date("2026-03-01T00:00:00.000Z"),
    currency_code: "usd",
    payment_provider: "pp_stripe_stripe",
    saved_payment_method_token: "pm_stripe_sub_1",
    account_holder_id: "ah_stripe_1",
    shipping_address: { line1: "123 Secret St" },
    items: [{ id: "subi_1", sku: "SLP-01", quantity: 1 }],
    events: [{ id: "sube_1", event_type: "created" }],
  })

  subscriptionStore.set("sub_2", {
    id: "sub_2",
    customer_id: "cus_privacy_1",
    status: "active",
    cadence_days: 60,
    next_renewal_at: new Date("2026-03-15T00:00:00.000Z"),
    currency_code: "usd",
    payment_provider: "pp_paypal_paypal",
    saved_payment_method_token: "vault_tok_1",
    account_holder_id: "ah_paypal_1",
    shipping_address: { line1: "123 Secret St" },
    items: [{ id: "subi_2", sku: "FOC-01", quantity: 1 }],
    events: [],
  })

  const matchesFilter = (
    row: Record<string, unknown>,
    filters: Record<string, unknown> = {}
  ) =>
    Object.entries(filters).every(([key, expected]) => {
      if (expected === undefined) {
        return true
      }
      return row[key] === expected
    })

  const privacyService = {
    createAuditLogs: async (data: Record<string, unknown>) => {
      const record = { id: nextId("alog"), ...data }
      auditLogs.push(record)
      return record
    },
    listAuditLogs: async (filters: Record<string, unknown> = {}) =>
      auditLogs
        .filter((r) => matchesFilter(r, filters))
        .sort(
          (a, b) =>
            new Date(String(b.occurred_at)).getTime() -
            new Date(String(a.occurred_at)).getTime()
        ),
    listConsentRecords: async (filters: Record<string, unknown> = {}) =>
      Array.from(consentStore.values()).filter((r) => matchesFilter(r, filters)),
    updateConsentRecords: async (data: Record<string, unknown>) => {
      const existing = consentStore.get(String(data.id))
      const updated = { ...existing, ...data }
      consentStore.set(String(data.id), updated)
      return updated
    },
  }

  const quizService = {
    listQuizResponses: async (filters: Record<string, unknown> = {}) =>
      Array.from(responseStore.values()).filter((r) => matchesFilter(r, filters)),
    retrieveQuizResponse: async (id: string) => {
      const found = responseStore.get(id)
      if (!found) {
        throw new Error(`Missing QuizResponse ${id}`)
      }
      return found
    },
    deleteQuizResponses: async (ids: string | string[]) => {
      const arr = Array.isArray(ids) ? ids : [ids]
      for (const id of arr) {
        responseStore.delete(id)
      }
    },
    listRegimen: async (filters: Record<string, unknown> = {}) =>
      Array.from(regimenStore.values()).filter((r) => matchesFilter(r, filters)),
    deleteRegimen: async (ids: string | string[]) => {
      const arr = Array.isArray(ids) ? ids : [ids]
      for (const id of arr) {
        regimenStore.delete(id)
      }
    },
  }

  const subscriptionService = {
    listSubscriptions: async (filters: Record<string, unknown> = {}) =>
      Array.from(subscriptionStore.values()).filter((r) =>
        matchesFilter(r, filters)
      ),
    updateSubscriptions: async (data: Record<string, unknown>) => {
      const updated = { ...subscriptionStore.get(String(data.id)), ...data }
      subscriptionStore.set(String(data.id), updated)
      return updated
    },
  }

  const customerModuleService = {
    updateCustomers: async (id: string, data: Record<string, unknown>) => {
      const existing = customers.get(id)
      const updated = { ...existing, ...data }
      customers.set(id, updated)
      return updated
    },
  }

  const integrationService = {
    createIntegrationLogs: async (data: Record<string, unknown>) => {
      const record = { id: nextId("ilog"), ...data }
      integrationLogs.push(record)
      return record
    },
  }

  const queryGraph = {
    graph: async ({
      entity,
      filters,
    }: {
      entity: string
      filters?: { id?: string; customer_id?: string }
    }) => {
      if (entity === "customer" && filters?.id) {
        const cust = customers.get(filters.id)
        return { data: cust ? [cust] : [] }
      }
      if (entity === "order" && filters?.customer_id) {
        const list = Array.from(orders.values()).filter(
          (o) => o.customer_id === filters.customer_id
        )
        return { data: list }
      }
      return { data: [] }
    },
  }

  const container = createMedusaContainer()
  container.register({
    [ContainerRegistrationKeys.LOGGER]: asValue({
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
      debug: jest.fn(),
    }),
    [ContainerRegistrationKeys.QUERY]: asValue(queryGraph),
    [Modules.CUSTOMER]: asValue(customerModuleService),
    [PRIVACY_MODULE]: asValue(privacyService),
    [QUIZ_MODULE]: asValue(quizService),
    [SUBSCRIPTION_MODULE]: asValue(subscriptionService),
    [INTEGRATION_MODULE]: asValue(integrationService),
  })

  return {
    container,
    auditLogs,
    consentStore,
    responseStore,
    regimenStore,
    subscriptionStore,
    integrationLogs,
    customers,
    orders,
  }
}

/**
 * Creates a mock Express-like MedusaResponse capturing status, headers, JSON, and sent bodies.
 */
function createMockRes() {
  const headers: Record<string, string> = {}
  const out = {
    statusCode: 200,
    headers,
    body: undefined as unknown,
  }
  const res = {
    setHeader(key: string, val: string) {
      headers[key.toLowerCase()] = val
      return this
    },
    status(code: number) {
      out.statusCode = code
      return this
    },
    json(payload: unknown) {
      out.body = payload
      return this
    },
    send(payload: unknown) {
      out.body = payload
      return this
    },
  } as unknown as MedusaResponse

  return { res, out }
}

describe("Privacy module: health-data deletion, JSON export, and append-only AuditLog", () => {
  afterEach(() => {
    delete PRIVACY_ERASURE_HOOKS.fetchImpl
  })

  it("enforces strictly append-only AuditLog semantics on PrivacyModuleService", () => {
    const svc = new PrivacyModuleService({ baseRepository: {} } as never)
    expect(() => svc.updateAuditLogs()).toThrow(/append-only/i)
    expect(() => svc.deleteAuditLogs()).toThrow(/append-only/i)
    expect(() => svc.softDeleteAuditLogs()).toThrow(/append-only/i)
    expect(() => svc.restoreAuditLogs()).toThrow(/append-only/i)
  })

  it("exports customer personal, health, consent, subscription, order, and audit data as downloadable JSON", async () => {
    const harness = createPrivacyTestHarness()

    const { res, out } = createMockRes()
    await getStoreCustomerDataExport(
      {
        scope: harness.container,
        auth_context: { actor_type: "customer", actor_id: "cus_privacy_1" },
        validatedQuery: { download: true },
      } as never,
      res
    )

    expect(out.headers["content-disposition"]).toContain(
      'filename="halden-health-data-export.json"'
    )
    const parsed = JSON.parse(String(out.body)) as {
      customer: { email: string }
      consent_records: Array<{ id: string }>
      quiz_responses: Array<{ answers: { medications: string[] } }>
      regimens: Array<{ id: string }>
      subscriptions: Array<{ has_saved_payment_method: boolean }>
      orders: Array<{ id: string }>
    }

    expect(parsed.customer.email).toBe("alice.sensitive@example.com")
    expect(parsed.consent_records).toHaveLength(1)
    expect(parsed.quiz_responses[0].answers.medications).toEqual([
      "thyroid_medication",
    ])
    expect(parsed.regimens).toHaveLength(1)
    expect(parsed.subscriptions[0].has_saved_payment_method).toBe(true)
    expect(parsed.orders).toHaveLength(1)

    expect(
      harness.auditLogs.some((a) => a.action === "privacy.data_exported")
    ).toBe(true)
  })

  it("deletes quiz/health data, anonymises customer & consent, detaches Stripe & PayPal, deletes PostHog person, and preserves orders", async () => {
    const harness = createPrivacyTestHarness()
    const calledUrls: Array<{ method: string; url: string }> = []

    process.env.STRIPE_API_KEY = "sk_test_mock_privacy"
    process.env.PAYPAL_CLIENT_ID = "pp_client_mock"
    process.env.PAYPAL_CLIENT_SECRET = "pp_secret_mock"
    process.env.POSTHOG_HOST = "https://us.posthog.com"
    process.env.POSTHOG_PROJECT_ID = "proj_99"
    process.env.POSTHOG_PERSONAL_API_KEY = "phx_personal_mock"

    PRIVACY_ERASURE_HOOKS.fetchImpl = async (url, init) => {
      const method = init?.method ?? "GET"
      calledUrls.push({ method, url })

      if (url.includes("api.stripe.com/v1/customers/") && method === "GET") {
        return new Response(
          JSON.stringify({ data: [{ id: "pm_stripe_sub_1" }] }),
          { status: 200 }
        )
      }
      if (url.includes("api.stripe.com/v1/payment_methods/") && url.endsWith("/detach")) {
        return new Response(JSON.stringify({ id: "pm_stripe_sub_1" }), {
          status: 200,
        })
      }
      if (url.includes("/v1/oauth2/token")) {
        return new Response(JSON.stringify({ access_token: "pp_tok_123" }), {
          status: 200,
        })
      }
      if (url.includes("/v3/vault/payment-tokens?customer_id=")) {
        return new Response(
          JSON.stringify({ payment_tokens: [{ id: "vault_tok_1" }] }),
          { status: 200 }
        )
      }
      if (url.includes("/v3/vault/payment-tokens/vault_tok_1") && method === "DELETE") {
        return new Response(null, { status: 204 })
      }
      if (url.includes("/api/projects/proj_99/persons/?distinct_id=")) {
        const result = url.includes("cus_privacy_1")
          ? [{ id: 4242 }]
          : []
        return new Response(JSON.stringify({ results: result }), { status: 200 })
      }
      if (url.includes("/api/projects/proj_99/persons/4242/") && method === "DELETE") {
        return new Response(null, { status: 204 })
      }
      return new Response("{}", { status: 200 })
    }

    const { res, out } = createMockRes()
    await deleteStoreCustomerHealthData(
      {
        scope: harness.container,
        headers: {},
        auth_context: { actor_type: "customer", actor_id: "cus_privacy_1" },
        validatedQuery: {},
      } as never,
      res
    )

    const body = out.body as {
      anonymised: boolean
      deleted_quiz_responses: number
      deleted_regimens: number
      anonymized_consent_records: number
      cleared_subscriptions: number
      orders_retained_for_accounting: boolean
      external_erasures: {
        stripe: { detached_count: number }
        paypal: { detached_count: number }
        posthog: { detached_count: number }
      }
    }

    expect(body.anonymised).toBe(true)
    expect(body.deleted_quiz_responses).toBe(1)
    expect(body.deleted_regimens).toBe(1)
    expect(body.anonymized_consent_records).toBe(1)
    expect(body.cleared_subscriptions).toBe(2)
    expect(body.orders_retained_for_accounting).toBe(true)
    expect(body.external_erasures.stripe.detached_count).toBe(1)
    expect(body.external_erasures.paypal.detached_count).toBe(1)
    expect(body.external_erasures.posthog.detached_count).toBe(1)

    // Quiz responses & regimens removed
    expect(harness.responseStore.size).toBe(0)
    expect(harness.regimenStore.size).toBe(0)

    // Customer anonymised + health metadata stripped while accounting Order stays intact
    const cust = harness.customers.get("cus_privacy_1")!
    expect(cust.first_name).toBe("Deleted")
    expect(cust.last_name).toBe("Customer")
    expect(String(cust.email)).toMatch(/^anonymized\+.*@deleted\.halden\.local$/)
    expect((cust.metadata as Record<string, unknown>).health_profile).toBeUndefined()
    expect((cust.metadata as Record<string, unknown>).medications).toBeUndefined()
    expect((cust.metadata as Record<string, unknown>).loyalty_tier).toBe("member")
    expect(harness.orders.get("ord_acc_1")).toBeDefined()

    // ConsentRecord anonymized
    const cons = harness.consentStore.get("cons_1")!
    expect(cons.customer_id).toBeNull()
    expect(cons.anonymous_id).toBeNull()
    expect(cons.ip_hash).toBeNull()
    expect(cons.withdrawn_at).toBeTruthy()

    // Subscriptions cancelled and tokens/address cleared
    const sub1 = harness.subscriptionStore.get("sub_1")!
    expect(sub1.status).toBe("cancelled")
    expect(sub1.saved_payment_method_token).toBeNull()
    expect(sub1.shipping_address).toBeNull()

    // Verify Stripe, PayPal, and PostHog deletion calls all executed
    expect(
      calledUrls.some(
        (c) =>
          c.method === "POST" &&
          c.url.includes("/payment_methods/pm_stripe_sub_1/detach")
      )
    ).toBe(true)
    expect(
      calledUrls.some(
        (c) =>
          c.method === "DELETE" &&
          c.url.includes("/v3/vault/payment-tokens/vault_tok_1")
      )
    ).toBe(true)
    expect(
      calledUrls.some(
        (c) =>
          c.method === "DELETE" &&
          c.url.includes("/api/projects/proj_99/persons/4242/")
      )
    ).toBe(true)

    delete process.env.STRIPE_API_KEY
    delete process.env.PAYPAL_CLIENT_ID
    delete process.env.PAYPAL_CLIENT_SECRET
    delete process.env.POSTHOG_HOST
    delete process.env.POSTHOG_PROJECT_ID
    delete process.env.POSTHOG_PERSONAL_API_KEY
  })

  it("logs logins, price/rule changes, support quiz answer access, and exports AuditLogs as JSON and CSV", async () => {
    const harness = createPrivacyTestHarness()

    // 1. Login middleware captures auth.login_succeeded without logging password
    const mockRes = new EventEmitter() as EventEmitter & { statusCode: number }
    mockRes.statusCode = 200
    const nextFn = jest.fn()

    auditAuthLoginMiddleware(
      {
        scope: harness.container,
        originalUrl: "/auth/customer/emailpass",
        body: { email: "alice@example.com", password: "SuperSecretPassword!" },
        auth_context: { actor_id: "cus_privacy_1" },
      } as never,
      mockRes as never,
      nextFn
    )
    expect(nextFn).toHaveBeenCalled()
    mockRes.emit("finish")

    // Flush microtask queue from async fire-and-forget log
    await new Promise((resolve) => setTimeout(resolve, 25))

    // 2. Auth credentials event subscriber
    await handlePrivacyAuthAudit({
      event: {
        name: "auth.credentials_updated",
        data: { entity_id: "cus_privacy_1", actor_type: "customer" },
      },
      container: harness.container,
    } as never)

    // 3. Price and rule change subscriber
    await handlePrivacyPriceAndRuleAudit({
      event: {
        name: "price-list.prices_updated",
        data: { id: "plist_1", actor_id: "usr_admin_1" },
      },
      container: harness.container,
    } as never)
    await handlePrivacyPriceAndRuleAudit({
      event: {
        name: "promotion.rules_updated",
        data: { id: "promo_1", actor_id: "usr_admin_1" },
      },
      container: harness.container,
    } as never)

    // 4. Support access to quiz answers
    const { res: resSupport, out: outSupport } = createMockRes()
    await getAdminSupportQuizAccess(
      {
        scope: harness.container,
        params: { id: "qresp_1" },
        auth_context: { actor_id: "usr_support_1" },
        validatedQuery: { reason: "Clinician dose review ticket #412" },
      } as never,
      resSupport
    )
    expect(
      (outSupport.body as { answers: { medications: string[] } }).answers
        .medications
    ).toEqual(["thyroid_medication"])

    // Ensure AuditLog captured all 4 governance event classes and ZERO plaintext answers/passwords
    const logActions = harness.auditLogs.map((l) => l.action)
    expect(logActions).toContain("auth.login_succeeded")
    expect(logActions).toContain("auth.credentials_updated")
    expect(logActions).toContain("price-list.prices_updated")
    expect(logActions).toContain("promotion.rules_updated")
    expect(logActions).toContain("support.quiz_answers_accessed")

    const auditJsonBlob = JSON.stringify(harness.auditLogs)
    expect(auditJsonBlob).not.toContain("SuperSecretPassword!")
    expect(auditJsonBlob).not.toContain("thyroid_medication")

    // 5. Export AuditLogs in Admin JSON + CSV and Store customer scoped AuditLogs
    const { res: resList, out: outList } = createMockRes()
    await getAdminAuditLogs(
      {
        scope: harness.container,
        validatedQuery: { limit: 100, offset: 0 },
      } as never,
      resList
    )
    expect((outList.body as { count: number }).count).toBeGreaterThanOrEqual(5)

    const { res: resCsv, out: outCsv } = createMockRes()
    await getAdminAuditExport(
      {
        scope: harness.container,
        validatedQuery: { format: "csv", limit: 100, offset: 0 },
      } as never,
      resCsv
    )
    expect(outCsv.headers["content-type"]).toContain("text/csv")
    expect(String(outCsv.body)).toContain("support.quiz_answers_accessed")

    const { res: resCustLogs, out: outCustLogs } = createMockRes()
    await getStoreCustomerAuditLogs(
      {
        scope: harness.container,
        auth_context: { actor_type: "customer", actor_id: "cus_privacy_1" },
        validatedQuery: { format: "json", download: false, limit: 50, offset: 0 },
      } as never,
      resCustLogs
    )
    expect((outCustLogs.body as { audit_logs: unknown[] }).audit_logs.length).toBeGreaterThanOrEqual(2)
  })
})
