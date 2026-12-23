import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { INTEGRATION_MODULE } from "../integration"
import { executeResilientFetch } from "../integration/resilience"
import type IntegrationModuleService from "../integration/service"

export type PrivacyFetchLike = (
  input: string,
  init?: RequestInit
) => Promise<Response>

export type ExternalErasureStatus = {
  provider: "stripe" | "paypal" | "posthog"
  detached_count: number
  skipped_reason?: string
  errors: string[]
}

export type PrivacyErasureHooks = {
  fetchImpl?: PrivacyFetchLike
}

/**
 * Overridable HTTP transport hook for deterministic unit testing of Stripe, PayPal, and PostHog erasure calls.
 */
export const PRIVACY_ERASURE_HOOKS: PrivacyErasureHooks = {}

type AccountHolderSnapshot = {
  id: string
  provider_id?: string | null
  external_id?: string | null
  data?: Record<string, unknown> | null
}

/**
 * Records non-PII external erasure outcomes into IntegrationLog for operational observability.
 */
async function logErasureIntegrationOutcome(
  container: MedusaContainer,
  params: {
    provider: "stripe" | "paypal" | "posthog"
    operation: string
    entity_id: string
    status: "success" | "skipped" | "failed"
    error_message?: string | null
    payload?: Record<string, unknown>
  }
): Promise<void> {
  try {
    const integration = container.resolve<IntegrationModuleService>(
      INTEGRATION_MODULE,
      { allowUnregistered: true }
    )
    if (!integration) {
      return
    }
    await integration.createIntegrationLogs({
      provider: params.provider,
      operation: params.operation,
      entity_type: "customer",
      entity_id: params.entity_id,
      status: params.status,
      attempts: 1,
      error_message: params.error_message ?? null,
      payload: params.payload ?? null,
      synced_at: new Date(),
    })
  } catch {
    // Non-fatal: logging failure must never block privacy erasure
  }
}

/**
 * Detaches saved Stripe payment methods belonging to the customer (from Medusa account holders
 * and subscription tokens), skipping gracefully when STRIPE_API_KEY is unset locally.
 */
export async function detachCustomerStripePaymentMethods(
  container: MedusaContainer,
  params: {
    customer_id: string
    account_holders: AccountHolderSnapshot[]
    direct_payment_method_ids: string[]
    apiKey?: string
    fetchImpl?: PrivacyFetchLike
  }
): Promise<ExternalErasureStatus> {
  const apiKey = (params.apiKey ?? process.env.STRIPE_API_KEY ?? "").trim()
  const fetchFn = params.fetchImpl ?? PRIVACY_ERASURE_HOOKS.fetchImpl ?? fetch
  const stripeHolders = params.account_holders.filter((h) =>
    String(h.provider_id ?? "").includes("stripe")
  )
  const stripePmIds = new Set(
    params.direct_payment_method_ids.filter((id) => id.startsWith("pm_"))
  )

  if (!apiKey) {
    const skipped: ExternalErasureStatus = {
      provider: "stripe",
      detached_count: 0,
      skipped_reason:
        "STRIPE_API_KEY not configured; Stripe payment method detach skipped in local mode.",
      errors: [],
    }
    await logErasureIntegrationOutcome(container, {
      provider: "stripe",
      operation: "privacy.detach_payment_methods",
      entity_id: params.customer_id,
      status: "skipped",
      error_message: skipped.skipped_reason,
      payload: { candidate_pm_count: stripePmIds.size },
    })
    return skipped
  }

  const errors: string[] = []

  // Discover any additional attached payment methods on Stripe customer IDs
  for (const holder of stripeHolders) {
    const stripeCustomerId =
      holder.external_id ??
      (typeof holder.data?.id === "string" ? holder.data.id : null)
    if (!stripeCustomerId || !stripeCustomerId.startsWith("cus_")) {
      continue
    }
    try {
      const listOutcome = await executeResilientFetch(
        fetchFn,
        `https://api.stripe.com/v1/customers/${encodeURIComponent(
          stripeCustomerId
        )}/payment_methods?limit=100`,
        {
          method: "GET",
          headers: { Authorization: `Bearer ${apiKey}` },
        },
        {
          provider: "stripe",
          timeoutMs: 5000,
          maxAttempts: 3,
          baseDelayMs: 200,
        }
      )
      const listJson = (listOutcome.value.text
        ? JSON.parse(listOutcome.value.text)
        : {}) as {
        data?: Array<{ id?: string }>
      }
      for (const pm of listJson.data ?? []) {
        if (pm.id) {
          stripePmIds.add(pm.id)
        }
      }
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err))
    }
  }

  let detachedCount = 0
  for (const pmId of stripePmIds) {
    try {
      await executeResilientFetch(
        fetchFn,
        `https://api.stripe.com/v1/payment_methods/${encodeURIComponent(
          pmId
        )}/detach`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${apiKey}` },
        },
        {
          provider: "stripe",
          timeoutMs: 5000,
          maxAttempts: 3,
          baseDelayMs: 200,
        }
      )
      detachedCount += 1
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err))
    }
  }

  await logErasureIntegrationOutcome(container, {
    provider: "stripe",
    operation: "privacy.detach_payment_methods",
    entity_id: params.customer_id,
    status: errors.length > 0 && detachedCount === 0 ? "failed" : "success",
    error_message: errors[0] ?? null,
    payload: { detached_count: detachedCount, attempted_count: stripePmIds.size },
  })

  return {
    provider: "stripe",
    detached_count: detachedCount,
    errors,
  }
}

/**
 * Revokes vaulted PayPal payment tokens via PayPal Vault v3 API (or Medusa Payment module),
 * skipping gracefully when PayPal credentials are unset locally.
 */
export async function detachCustomerPayPalPaymentMethods(
  container: MedusaContainer,
  params: {
    customer_id: string
    account_holders: AccountHolderSnapshot[]
    direct_vault_ids: string[]
    clientId?: string
    clientSecret?: string
    sandbox?: boolean
    fetchImpl?: PrivacyFetchLike
  }
): Promise<ExternalErasureStatus> {
  const clientId = (
    params.clientId ??
    process.env.PAYPAL_CLIENT_ID ??
    ""
  ).trim()
  const clientSecret = (
    params.clientSecret ??
    process.env.PAYPAL_CLIENT_SECRET ??
    ""
  ).trim()
  const isSandbox =
    params.sandbox ?? process.env.PAYPAL_SANDBOX !== "false"
  const baseUrl = isSandbox
    ? "https://api-m.sandbox.paypal.com"
    : "https://api-m.paypal.com"
  const fetchFn = params.fetchImpl ?? PRIVACY_ERASURE_HOOKS.fetchImpl ?? fetch

  const paypalHolders = params.account_holders.filter((h) =>
    String(h.provider_id ?? "").includes("paypal")
  )
  const vaultIds = new Set(params.direct_vault_ids.filter(Boolean))

  // Also check Medusa Payment module listPaymentMethods/deletePaymentMethods if available
  const paymentModule = container.resolve<{
    listPaymentMethods?: (input: Record<string, unknown>) => Promise<
      Array<{ id: string; data?: Record<string, unknown> }>
    >
    deletePaymentMethods?: (id: string) => Promise<void>
  }>(Modules.PAYMENT, { allowUnregistered: true })

  if (paymentModule?.listPaymentMethods) {
    for (const holder of paypalHolders) {
      if (!holder.provider_id) {
        continue
      }
      try {
        const methods = await paymentModule.listPaymentMethods({
          provider_id: holder.provider_id,
          context: {
            account_holder: { data: holder.data ?? { id: holder.external_id } },
          },
        })
        for (const m of methods ?? []) {
          if (m.id) {
            vaultIds.add(m.id)
          }
        }
      } catch {
        // Provider credentials may be absent in local dev
      }
    }
  }

  if (!clientId || !clientSecret) {
    const skipped: ExternalErasureStatus = {
      provider: "paypal",
      detached_count: 0,
      skipped_reason:
        "PAYPAL_CLIENT_ID/PAYPAL_CLIENT_SECRET not configured; PayPal vault revoke skipped in local mode.",
      errors: [],
    }
    await logErasureIntegrationOutcome(container, {
      provider: "paypal",
      operation: "privacy.detach_payment_tokens",
      entity_id: params.customer_id,
      status: "skipped",
      error_message: skipped.skipped_reason,
      payload: { candidate_vault_count: vaultIds.size },
    })
    return skipped
  }

  const errors: string[] = []
  let accessToken: string | null = null

  try {
    const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64")
    const tokRes = await fetchFn(`${baseUrl}/v1/oauth2/token`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${basic}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: "grant_type=client_credentials",
    })
    if (tokRes.ok) {
      const tokData = (await tokRes.json().catch(() => ({}))) as {
        access_token?: string
      }
      accessToken = tokData.access_token ?? null
    } else {
      errors.push(`PayPal OAuth HTTP ${tokRes.status}`)
    }
  } catch (err) {
    errors.push(err instanceof Error ? err.message : String(err))
  }

  if (accessToken) {
    for (const holder of paypalHolders) {
      const paypalCustId =
        (typeof holder.data?.id === "string" ? holder.data.id : null) ??
        holder.external_id
      if (!paypalCustId) {
        continue
      }
      try {
        const listRes = await fetchFn(
          `${baseUrl}/v3/vault/payment-tokens?customer_id=${encodeURIComponent(
            paypalCustId
          )}`,
          {
            method: "GET",
            headers: { Authorization: `Bearer ${accessToken}` },
          }
        )
        if (listRes.ok) {
          const listData = (await listRes.json().catch(() => ({}))) as {
            payment_tokens?: Array<{ id?: string }>
          }
          for (const tok of listData.payment_tokens ?? []) {
            if (tok.id) {
              vaultIds.add(tok.id)
            }
          }
        }
      } catch (err) {
        errors.push(err instanceof Error ? err.message : String(err))
      }
    }
  }

  let detachedCount = 0
  if (accessToken) {
    for (const tokId of vaultIds) {
      try {
        const delRes = await fetchFn(
          `${baseUrl}/v3/vault/payment-tokens/${encodeURIComponent(tokId)}`,
          {
            method: "DELETE",
            headers: { Authorization: `Bearer ${accessToken}` },
          }
        )
        if (delRes.ok || delRes.status === 204 || delRes.status === 404) {
          detachedCount += 1
        } else {
          errors.push(`PayPal vault delete HTTP ${delRes.status} for ${tokId}`)
        }
      } catch (err) {
        errors.push(err instanceof Error ? err.message : String(err))
      }
    }
  }

  await logErasureIntegrationOutcome(container, {
    provider: "paypal",
    operation: "privacy.detach_payment_tokens",
    entity_id: params.customer_id,
    status: errors.length > 0 && detachedCount === 0 ? "failed" : "success",
    error_message: errors[0] ?? null,
    payload: { detached_count: detachedCount, attempted_count: vaultIds.size },
  })

  return {
    provider: "paypal",
    detached_count: detachedCount,
    errors,
  }
}

/**
 * Looks up and deletes a customer's person record in PostHog by distinct_id (and optional email),
 * skipping gracefully when POSTHOG_PERSONAL_API_KEY / POSTHOG_PROJECT_ID are unset locally.
 */
export async function deleteCustomerFromPostHog(
  container: MedusaContainer,
  params: {
    customer_id: string
    distinct_ids?: string[]
    host?: string
    projectId?: string
    personalApiKey?: string
    fetchImpl?: PrivacyFetchLike
  }
): Promise<ExternalErasureStatus> {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const apiKey = (
    params.personalApiKey ??
    process.env.POSTHOG_PERSONAL_API_KEY ??
    ""
  ).trim()
  const projectId = (
    params.projectId ??
    process.env.POSTHOG_PROJECT_ID ??
    ""
  ).trim()
  const host = (
    params.host ??
    process.env.POSTHOG_HOST ??
    "https://us.posthog.com"
  )
    .trim()
    .replace(/\/+$/, "")
  const fetchFn = params.fetchImpl ?? PRIVACY_ERASURE_HOOKS.fetchImpl ?? fetch

  if (!apiKey || !projectId) {
    const skipped: ExternalErasureStatus = {
      provider: "posthog",
      detached_count: 0,
      skipped_reason:
        "POSTHOG_PERSONAL_API_KEY or POSTHOG_PROJECT_ID not configured; PostHog person delete skipped in local mode.",
      errors: [],
    }
    logger.info(
      `[PostHog skipped] Person deletion prepared for customer ${params.customer_id}.`
    )
    await logErasureIntegrationOutcome(container, {
      provider: "posthog",
      operation: "privacy.delete_person",
      entity_id: params.customer_id,
      status: "skipped",
      error_message: skipped.skipped_reason,
    })
    return skipped
  }

  const distinctIds = Array.from(
    new Set(
      [params.customer_id, ...(params.distinct_ids ?? [])]
        .map((s) => s.trim())
        .filter(Boolean)
    )
  )

  const errors: string[] = []
  let deletedCount = 0

  for (const distinctId of distinctIds) {
    try {
      const lookupRes = await fetchFn(
        `${host}/api/projects/${encodeURIComponent(
          projectId
        )}/persons/?distinct_id=${encodeURIComponent(distinctId)}`,
        {
          method: "GET",
          headers: { Authorization: `Bearer ${apiKey}` },
        }
      )
      if (!lookupRes.ok) {
        errors.push(`PostHog lookup HTTP ${lookupRes.status}`)
        continue
      }
      const lookupData = (await lookupRes.json().catch(() => ({}))) as {
        results?: Array<{ id?: number | string }>
      }
      for (const person of lookupData.results ?? []) {
        if (person.id === undefined || person.id === null) {
          continue
        }
        const delRes = await fetchFn(
          `${host}/api/projects/${encodeURIComponent(
            projectId
          )}/persons/${encodeURIComponent(String(person.id))}/?delete_events=true`,
          {
            method: "DELETE",
            headers: { Authorization: `Bearer ${apiKey}` },
          }
        )
        if (delRes.ok || delRes.status === 204 || delRes.status === 404) {
          deletedCount += 1
        } else {
          errors.push(`PostHog delete HTTP ${delRes.status} for ${person.id}`)
        }
      }
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err))
    }
  }

  await logErasureIntegrationOutcome(container, {
    provider: "posthog",
    operation: "privacy.delete_person",
    entity_id: params.customer_id,
    status: errors.length > 0 && deletedCount === 0 ? "failed" : "success",
    error_message: errors[0] ?? null,
    payload: { deleted_person_count: deletedCount },
  })

  return {
    provider: "posthog",
    detached_count: deletedCount,
    errors,
  }
}
