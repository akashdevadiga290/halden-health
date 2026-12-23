/// <reference types="jest" />
import { asValue } from "@medusajs/framework/awilix"
import {
  ContainerRegistrationKeys,
  createMedusaContainer,
  Modules,
} from "@medusajs/framework/utils"
import {
  confirmEmailChangeCodeWorkflow,
  confirmSignupVerificationCodeWorkflow,
  MAX_VERIFICATION_ATTEMPTS,
  requestEmailChangeCodeWorkflow,
  requestSignupVerificationCodeWorkflow,
} from "../email-verification"

const sentEmails: Array<{ to: string; template: string; data: Record<string, unknown> }> = []

jest.mock("../../../modules/integration/email-dispatcher", () => ({
  dispatchHaldenEmail: jest.fn(async (_container: unknown, payload: {
    to: string
    template: string
    data: Record<string, unknown>
  }) => {
    sentEmails.push(payload)
    return { sent: true, messageId: "msg_test_otp" }
  }),
}))

/**
 * Builds an in-memory container wiring cache, auth, customer, and query services
 * to verify 6-digit email verification code workflows in isolation.
 */
function createOtpHarness(options?: { existingCustomers?: Array<{ id: string; email: string }> }) {
  const cacheMap = new Map<string, { value: unknown; ttl?: number }>()
  const customers = new Map<string, { id: string; email: string; first_name?: string; last_name?: string }>()
  const providerIdentities = new Map<string, { id: string; entity_id: string; provider: string }>()
  let seq = 1

  for (const row of options?.existingCustomers ?? []) {
    customers.set(row.id, { ...row })
    providerIdentities.set(`pi_${row.id}`, {
      id: `pi_${row.id}`,
      entity_id: row.email,
      provider: "emailpass",
    })
  }

  const cacheService = {
    get: async (key: string) => cacheMap.get(key)?.value ?? null,
    set: async (key: string, value: unknown, ttl?: number) => {
      cacheMap.set(key, { value, ttl })
    },
    invalidate: async (key: string) => {
      cacheMap.delete(key)
    },
  }

  const queryService = {
    graph: async ({
      entity,
      filters,
    }: {
      entity: string
      filters?: { email?: string }
    }) => {
      if (entity === "customer" && filters?.email) {
        const match = Array.from(customers.values()).filter(
          (c) => c.email.toLowerCase() === filters.email?.toLowerCase()
        )
        return { data: match }
      }
      return { data: [] }
    },
  }

  const authService = {
    register: jest.fn(async (_provider: string, req: { body: { email: string } }) => ({
      success: true,
      authIdentity: {
        id: `auth_${seq++}`,
        app_metadata: {},
        provider_identities: [{ entity_id: req.body.email, provider: "emailpass" }],
      },
    })),
    updateAuthIdentities: jest.fn(async () => ({})),
    listProviderIdentities: jest.fn(async ({ entity_id, provider }: { entity_id: string; provider: string }) =>
      Array.from(providerIdentities.values()).filter(
        (pi) => pi.entity_id === entity_id && pi.provider === provider
      )
    ),
    updateProviderIdentities: jest.fn(async ({ id, entity_id }: { id: string; entity_id: string }) => {
      const existing = providerIdentities.get(id)
      if (existing) {
        existing.entity_id = entity_id
      }
      return existing
    }),
  }

  const customerService = {
    createCustomers: jest.fn(async (input: { email: string; first_name?: string }) => {
      const created = {
        id: `cus_${seq++}`,
        email: input.email,
        first_name: input.first_name,
        last_name: undefined,
      }
      customers.set(created.id, created)
      return created
    }),
    retrieveCustomer: jest.fn(async (id: string) => {
      const found = customers.get(id)
      if (!found) {
        throw new Error(`Customer ${id} not found`)
      }
      return found
    }),
    updateCustomers: jest.fn(async (id: string, data: { email: string }) => {
      const found = customers.get(id)
      if (!found) {
        throw new Error(`Customer ${id} not found`)
      }
      found.email = data.email
      return found
    }),
  }

  const container = createMedusaContainer()
  container.register({
    [Modules.CACHE]: asValue(cacheService),
    [Modules.AUTH]: asValue(authService),
    [Modules.CUSTOMER]: asValue(customerService),
    [ContainerRegistrationKeys.QUERY]: asValue(queryService),
    [ContainerRegistrationKeys.CONFIG_MODULE]: asValue({
      projectConfig: {
        http: { jwtSecret: "test-jwt-secret-key", jwtExpiresIn: "7d" },
      },
    }),
  })

  return {
    container,
    cacheMap,
    customers,
    providerIdentities,
    authService,
    customerService,
  }
}

/**
 * Awaits a workflow execution with `throwOnError: true` and returns the thrown error for assertion.
 */
async function captureWorkflowError(
  promise: Promise<unknown>
): Promise<{ message?: string; type?: string }> {
  try {
    await promise
  } catch (err) {
    return err as { message?: string; type?: string }
  }
  throw new Error("Expected workflow to throw an error, but it resolved.")
}

describe("6-digit email verification code workflows", () => {
  beforeEach(() => {
    sentEmails.length = 0
  })

  it("sends a 6-digit signup code and creates the customer account + JWT on valid confirmation", async () => {
    const harness = createOtpHarness()

    const reqRes = await requestSignupVerificationCodeWorkflow(harness.container).run({
      input: {
        email: "Maya@Example.com",
        first_name: "Maya",
      },
    })

    expect(reqRes.result.sent).toBe(true)
    expect(reqRes.result.expires_in_minutes).toBe(10)
    expect(sentEmails).toHaveLength(1)
    expect(sentEmails[0].template).toBe("auth-verification-code")
    const code = String(sentEmails[0].data.code)
    expect(code).toMatch(/^\d{6}$/)

    const confirmRes = await confirmSignupVerificationCodeWorkflow(harness.container).run({
      input: {
        email: "maya@example.com",
        first_name: "Maya",
        password: "strongpassword123",
        code,
      },
    })

    expect(confirmRes.result.token).toBeTruthy()
    expect(confirmRes.result.customer.email).toBe("maya@example.com")
    expect(harness.authService.register).toHaveBeenCalledTimes(1)
    expect(harness.customerService.createCustomers).toHaveBeenCalledTimes(1)
    expect(harness.cacheMap.size).toBe(0)
  })

  it("rejects wrong codes and invalidates after MAX_VERIFICATION_ATTEMPTS", async () => {
    const harness = createOtpHarness()

    await requestSignupVerificationCodeWorkflow(harness.container).run({
      input: { email: "tries@example.com", first_name: "Sam" },
    })
    const actualCode = String(sentEmails[0].data.code)
    const wrongCode = actualCode === "000000" ? "111111" : "000000"

    for (let attempt = 1; attempt < MAX_VERIFICATION_ATTEMPTS; attempt += 1) {
      const err = await captureWorkflowError(
        confirmSignupVerificationCodeWorkflow(harness.container).run({
          input: {
            email: "tries@example.com",
            first_name: "Sam",
            password: "strongpassword123",
            code: wrongCode,
          },
          throwOnError: true,
        })
      )
      expect(err.message).toMatch(/That code isn’t right/)
    }

    const lockoutErr = await captureWorkflowError(
      confirmSignupVerificationCodeWorkflow(harness.container).run({
        input: {
          email: "tries@example.com",
          first_name: "Sam",
          password: "strongpassword123",
          code: wrongCode,
        },
        throwOnError: true,
      })
    )
    expect(lockoutErr.message).toMatch(/Too many incorrect attempts/)

    expect(harness.cacheMap.size).toBe(0)
  })

  it("rejects expired verification codes cleanly", async () => {
    const harness = createOtpHarness()

    await requestSignupVerificationCodeWorkflow(harness.container).run({
      input: { email: "expired@example.com", first_name: "Alex" },
    })
    const actualCode = String(sentEmails[0].data.code)

    const [cacheKey, entry] = Array.from(harness.cacheMap.entries())[0]
    harness.cacheMap.set(cacheKey, {
      ...entry,
      value: {
        ...(entry.value as Record<string, unknown>),
        expires_at: Date.now() - 1000,
      },
    })

    const err = await captureWorkflowError(
      confirmSignupVerificationCodeWorkflow(harness.container).run({
        input: {
          email: "expired@example.com",
          first_name: "Alex",
          password: "strongpassword123",
          code: actualCode,
        },
        throwOnError: true,
      })
    )
    expect(err.message).toMatch(/expired/)
  })

  it("verifies a 6-digit code before updating a signed-in customer's email and emailpass identity", async () => {
    const harness = createOtpHarness({
      existingCustomers: [{ id: "cus_existing", email: "old@example.com" }],
    })

    const reqRes = await requestEmailChangeCodeWorkflow(harness.container).run({
      input: {
        customer_id: "cus_existing",
        new_email: "New@Example.com",
      },
    })
    expect(reqRes.result.sent).toBe(true)
    const code = String(sentEmails[0].data.code)
    expect(sentEmails[0].data.purpose).toBe("email_change")

    const confirmRes = await confirmEmailChangeCodeWorkflow(harness.container).run({
      input: {
        customer_id: "cus_existing",
        new_email: "new@example.com",
        code,
      },
    })

    expect(confirmRes.result.updated).toBe(true)
    expect(confirmRes.result.email).toBe("new@example.com")
    expect(harness.customers.get("cus_existing")?.email).toBe("new@example.com")
    expect(harness.providerIdentities.get("pi_cus_existing")?.entity_id).toBe(
      "new@example.com"
    )
  })
})
