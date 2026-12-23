import { resolveMeilisearchConfig } from "../meilisearch/client"
import { resolvePlacesConfig } from "./places-client"
import { executeResilientFetch, type AdapterFetchLike } from "./resilience"
import { resolveSanityBackendConfig } from "./sanity-client"
import type IntegrationModuleService from "./service"

export type IntegrationAdapterId =
  | "stripe"
  | "paypal"
  | "razorpay"
  | "stripe_tax"
  | "shippo"
  | "resend"
  | "places"
  | "meilisearch"
  | "sanity"

export type AdapterHealthStatus =
  | "healthy"
  | "configured"
  | "degraded"
  | "fallback_only"

export type IntegrationAdapterStatus = {
  id: IntegrationAdapterId
  name: string
  category:
    | "Payments"
    | "Tax"
    | "Fulfillment"
    | "Email"
    | "Address"
    | "Search"
    | "CMS"
  configured: boolean
  webhook_secret_configured: boolean | null
  status: AdapterHealthStatus
  timeout_ms: number
  max_attempts: number
  backoff_strategy: string
  fallback_summary: string
  webhook_endpoint: string | null
  last_webhook: {
    supports_webhooks: boolean
    received_at: string | null
    event_type: string | null
    status: string | null
    external_event_id: string | null
  }
  activity_counts: {
    success: number
    failed: number
    skipped: number
  }
  last_activity_at: string | null
  last_error: string | null
  live_probe: {
    checked: boolean
    reachable: boolean | null
    latency_ms: number | null
    detail: string
  }
}

type IntegrationLogLike = {
  provider: string
  operation: string
  entity_id: string
  status: "success" | "failed" | "skipped"
  error_message?: string | null
  payload?: Record<string, unknown> | null
  synced_at: string | Date
}

type PaymentWebhookEventLike = {
  provider: "stripe" | "paypal" | "razorpay"
  external_event_id: string
  event_type: string
  status: "pending" | "processing" | "processed" | "failed"
  last_error?: string | null
  received_at: string | Date
}

const ADAPTER_DEFINITIONS: Array<{
  id: IntegrationAdapterId
  name: string
  category: IntegrationAdapterStatus["category"]
  timeout_ms: number
  max_attempts: number
  backoff_strategy: string
  fallback_summary: string
  supports_webhooks: boolean
  webhook_endpoint: string | null
  log_provider_keys: string[]
}> = [
  {
    id: "stripe",
    name: "Stripe",
    category: "Payments",
    timeout_ms: 5000,
    max_attempts: 3,
    backoff_strategy: "Exponential (200ms * 2^attempt)",
    fallback_summary:
      "Cart stays intact so customer can choose PayPal/Razorpay; renewals schedule Day 1/3/7 dunning retries.",
    supports_webhooks: true,
    webhook_endpoint: "/hooks/payment/stripe",
    log_provider_keys: ["stripe"],
  },
  {
    id: "paypal",
    name: "PayPal",
    category: "Payments",
    timeout_ms: 6000,
    max_attempts: 3,
    backoff_strategy: "Exponential (200ms * 2^attempt)",
    fallback_summary:
      "Fails closed preserving cart intact for alternate gateway; renewals schedule Day 1/3/7 dunning retries.",
    supports_webhooks: true,
    webhook_endpoint: "/hooks/payment/paypal",
    log_provider_keys: ["paypal"],
  },
  {
    id: "razorpay",
    name: "Razorpay",
    category: "Payments",
    timeout_ms: 6000,
    max_attempts: 3,
    backoff_strategy: "Exponential (200ms * 2^attempt)",
    fallback_summary:
      "Preserves cart intact for card/UPI retry or alternate method; renewals schedule Day 1/3/7 retries.",
    supports_webhooks: true,
    webhook_endpoint: "/hooks/payment/razorpay",
    log_provider_keys: ["razorpay"],
  },
  {
    id: "stripe_tax",
    name: "Stripe Tax",
    category: "Tax",
    timeout_ms: 4000,
    max_attempts: 2,
    backoff_strategy: "Exponential (150ms * 2^attempt)",
    fallback_summary:
      "Falls back to Medusa stored regional tax rates (US sales tax, UK VAT, India GST) with logged warning.",
    supports_webhooks: false,
    webhook_endpoint: null,
    log_provider_keys: ["stripe_tax", "stripe-tax"],
  },
  {
    id: "shippo",
    name: "Shippo",
    category: "Fulfillment",
    timeout_ms: 4000,
    max_attempts: 2,
    backoff_strategy: "Exponential (150ms * 2^attempt; 3 attempts for labels)",
    fallback_summary:
      "Checkout falls back to currency flat-rate shipping ($6 / £5 / ₹400) with warning; labels create local tracking stub.",
    supports_webhooks: true,
    webhook_endpoint: "/hooks/fulfillment/shippo",
    log_provider_keys: ["shippo"],
  },
  {
    id: "resend",
    name: "Resend",
    category: "Email",
    timeout_ms: 5000,
    max_attempts: 3,
    backoff_strategy: "Exponential (200ms * 2^attempt)",
    fallback_summary:
      "Non-fatal skip/failure log; returns quiz resume URL & keeps password login / Mailpit SMTP operational.",
    supports_webhooks: true,
    webhook_endpoint: "/hooks/email/resend",
    log_provider_keys: ["resend"],
  },
  {
    id: "places",
    name: "Google Places",
    category: "Address",
    timeout_ms: 3000,
    max_attempts: 2,
    backoff_strategy: "Exponential (150ms * 2^attempt)",
    fallback_summary:
      "Returns empty autocomplete predictions for manual entry and runs local US/UK/IN postal format validation.",
    supports_webhooks: false,
    webhook_endpoint: null,
    log_provider_keys: ["places"],
  },
  {
    id: "meilisearch",
    name: "Meilisearch",
    category: "Search",
    timeout_ms: 4000,
    max_attempts: 3,
    backoff_strategy: "Exponential (150ms * 2^attempt)",
    fallback_summary:
      "Index subscribers log errors without blocking writes; storefront search falls back to Medusa Postgres Store API.",
    supports_webhooks: false,
    webhook_endpoint: null,
    log_provider_keys: ["meilisearch"],
  },
  {
    id: "sanity",
    name: "Sanity",
    category: "CMS",
    timeout_ms: 5000,
    max_attempts: 4,
    backoff_strategy: "Exponential (250ms * 2^attempt)",
    fallback_summary:
      "Medusa Postgres remains authoritative; failed CMS syncs log for retry while storefront serves core Medusa fields.",
    supports_webhooks: true,
    webhook_endpoint: "/hooks/cms/sanity",
    log_provider_keys: ["sanity"],
  },
]

/**
 * Checks whether an environment credential string is configured and not a placeholder.
 */
function hasRealCredential(val: string | undefined): boolean {
  const clean = (val ?? "").trim()
  return clean.length > 0 && !clean.includes("placeholder")
}

/**
 * Converts a Date or ISO timestamp into an ISO string safely.
 */
function toIso(value: string | Date | null | undefined): string | null {
  if (!value) {
    return null
  }
  const d = value instanceof Date ? value : new Date(value)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

/**
 * Runs a lightweight non-mutating live HTTP probe against an adapter when configured.
 */
async function probeSingleAdapter(
  id: IntegrationAdapterId,
  configured: boolean,
  fetchImpl: AdapterFetchLike
): Promise<IntegrationAdapterStatus["live_probe"]> {
  if (!configured) {
    return {
      checked: false,
      reachable: null,
      latency_ms: null,
      detail: "Using local fallback (credentials not configured).",
    }
  }

  const startedAt = Date.now()
  try {
    if (id === "stripe" || id === "stripe_tax") {
      const apiKey = (process.env.STRIPE_API_KEY ?? "").trim()
      const endpoint =
        id === "stripe"
          ? "https://api.stripe.com/v1/balance"
          : "https://api.stripe.com/v1/tax/settings"
      await executeResilientFetch(
        fetchImpl,
        endpoint,
        {
          method: "GET",
          headers: { Authorization: `Bearer ${apiKey}` },
        },
        { provider: id, timeoutMs: 2500, maxAttempts: 1, baseDelayMs: 0 }
      )
      return {
        checked: true,
        reachable: true,
        latency_ms: Date.now() - startedAt,
        detail: "Sandbox API responded 200 OK.",
      }
    }

    if (id === "paypal") {
      const clientId = (process.env.PAYPAL_CLIENT_ID ?? "").trim()
      const clientSecret = (process.env.PAYPAL_CLIENT_SECRET ?? "").trim()
      const isSandbox = process.env.PAYPAL_SANDBOX !== "false"
      const baseUrl = isSandbox
        ? "https://api-m.sandbox.paypal.com"
        : "https://api-m.paypal.com"
      const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64")
      await executeResilientFetch(
        fetchImpl,
        `${baseUrl}/v1/oauth2/token`,
        {
          method: "POST",
          headers: {
            Authorization: `Basic ${basic}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: "grant_type=client_credentials",
        },
        { provider: "paypal", timeoutMs: 2500, maxAttempts: 1, baseDelayMs: 0 }
      )
      return {
        checked: true,
        reachable: true,
        latency_ms: Date.now() - startedAt,
        detail: "PayPal OAuth token endpoint reachable.",
      }
    }

    if (id === "razorpay") {
      const keyId = (process.env.RAZORPAY_KEY_ID ?? "").trim()
      const keySecret = (process.env.RAZORPAY_KEY_SECRET ?? "").trim()
      const basic = Buffer.from(`${keyId}:${keySecret}`).toString("base64")
      await executeResilientFetch(
        fetchImpl,
        "https://api.razorpay.com/v1/orders?count=1",
        {
          method: "GET",
          headers: { Authorization: `Basic ${basic}` },
        },
        { provider: "razorpay", timeoutMs: 2500, maxAttempts: 1, baseDelayMs: 0 }
      )
      return {
        checked: true,
        reachable: true,
        latency_ms: Date.now() - startedAt,
        detail: "Razorpay Orders API reachable.",
      }
    }

    if (id === "shippo") {
      const apiKey = (process.env.SHIPPO_API_KEY ?? "").trim()
      await executeResilientFetch(
        fetchImpl,
        "https://api.goshippo.com/addresses/?results=1",
        {
          method: "GET",
          headers: { Authorization: `ShippoToken ${apiKey}` },
        },
        { provider: "shippo", timeoutMs: 2500, maxAttempts: 1, baseDelayMs: 0 }
      )
      return {
        checked: true,
        reachable: true,
        latency_ms: Date.now() - startedAt,
        detail: "Shippo API reachable.",
      }
    }

    if (id === "resend") {
      const apiKey = (process.env.RESEND_API_KEY ?? "").trim()
      await executeResilientFetch(
        fetchImpl,
        "https://api.resend.com/domains",
        {
          method: "GET",
          headers: { Authorization: `Bearer ${apiKey}` },
        },
        { provider: "resend", timeoutMs: 2500, maxAttempts: 1, baseDelayMs: 0 }
      )
      return {
        checked: true,
        reachable: true,
        latency_ms: Date.now() - startedAt,
        detail: "Resend Domains API reachable.",
      }
    }

    if (id === "places") {
      const places = resolvePlacesConfig()
      await executeResilientFetch(
        fetchImpl,
        `${places.endpoint}/places:autocomplete`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": places.apiKey,
          },
          body: JSON.stringify({ input: "Austin TX" }),
        },
        { provider: "places", timeoutMs: 2500, maxAttempts: 1, baseDelayMs: 0 }
      )
      return {
        checked: true,
        reachable: true,
        latency_ms: Date.now() - startedAt,
        detail: "Google Places Autocomplete API reachable.",
      }
    }

    if (id === "meilisearch") {
      const meili = resolveMeilisearchConfig()
      await executeResilientFetch(
        fetchImpl,
        `${meili?.host ?? ""}/health`,
        { method: "GET" },
        { provider: "meilisearch", timeoutMs: 2500, maxAttempts: 1, baseDelayMs: 0 }
      )
      return {
        checked: true,
        reachable: true,
        latency_ms: Date.now() - startedAt,
        detail: `Meilisearch (${meili?.host}) healthy.`,
      }
    }

    const sanity = resolveSanityBackendConfig()
    await executeResilientFetch(
      fetchImpl,
      `https://${sanity.projectId}.api.sanity.io/v${sanity.apiVersion}/data/query/${encodeURIComponent(
        sanity.dataset
      )}?query=*[_type=="product"][0]._id`,
      {
        method: "GET",
        headers: { Authorization: `Bearer ${sanity.writeToken}` },
      },
      { provider: "sanity", timeoutMs: 2500, maxAttempts: 1, baseDelayMs: 0 }
    )
    return {
      checked: true,
      reachable: true,
      latency_ms: Date.now() - startedAt,
      detail: `Sanity dataset '${sanity.dataset}' reachable.`,
    }
  } catch (err) {
    return {
      checked: true,
      reachable: false,
      latency_ms: Date.now() - startedAt,
      detail: err instanceof Error ? err.message : String(err),
    }
  }
}

/**
 * Resolves configuration state, latest received webhook, recent execution metrics,
 * fallback docs, and optional live connectivity probes for all 9 external integrations.
 */
export async function buildIntegrationsStatusReport(
  integration: IntegrationModuleService,
  opts: {
    probe?: boolean
    fetchImpl?: AdapterFetchLike
  } = {}
): Promise<IntegrationAdapterStatus[]> {
  const [recentLogs, paymentWebhookEvents] = await Promise.all([
    integration
      .listIntegrationLogs({}, { take: 500, order: { synced_at: "DESC" } })
      .catch(() => [] as IntegrationLogLike[]),
    integration
      .listPaymentWebhookEvents({}, { take: 200, order: { received_at: "DESC" } })
      .catch(() => [] as PaymentWebhookEventLike[]),
  ])

  const meiliCfg = resolveMeilisearchConfig()
  const placesCfg = resolvePlacesConfig()
  const sanityCfg = resolveSanityBackendConfig()

  const configMap: Record<
    IntegrationAdapterId,
    { configured: boolean; webhookSecretConfigured: boolean | null }
  > = {
    stripe: {
      configured: hasRealCredential(process.env.STRIPE_API_KEY),
      webhookSecretConfigured: hasRealCredential(process.env.STRIPE_WEBHOOK_SECRET),
    },
    paypal: {
      configured:
        hasRealCredential(process.env.PAYPAL_CLIENT_ID) &&
        hasRealCredential(process.env.PAYPAL_CLIENT_SECRET),
      webhookSecretConfigured: hasRealCredential(process.env.PAYPAL_WEBHOOK_ID),
    },
    razorpay: {
      configured:
        hasRealCredential(process.env.RAZORPAY_KEY_ID) &&
        hasRealCredential(process.env.RAZORPAY_KEY_SECRET),
      webhookSecretConfigured: hasRealCredential(
        process.env.RAZORPAY_WEBHOOK_SECRET
      ),
    },
    stripe_tax: {
      configured: hasRealCredential(process.env.STRIPE_API_KEY),
      webhookSecretConfigured: null,
    },
    shippo: {
      configured: hasRealCredential(process.env.SHIPPO_API_KEY),
      webhookSecretConfigured: hasRealCredential(process.env.SHIPPO_WEBHOOK_SECRET),
    },
    resend: {
      configured: hasRealCredential(process.env.RESEND_API_KEY),
      webhookSecretConfigured: hasRealCredential(process.env.RESEND_WEBHOOK_SECRET),
    },
    places: {
      configured: placesCfg.configured,
      webhookSecretConfigured: null,
    },
    meilisearch: {
      configured: Boolean(meiliCfg?.host),
      webhookSecretConfigured: null,
    },
    sanity: {
      configured: sanityCfg.configured,
      webhookSecretConfigured: hasRealCredential(process.env.SANITY_WEBHOOK_SECRET),
    },
  }

  const fetchImpl = opts.fetchImpl ?? ((url, init) => fetch(url, init))

  return Promise.all(
    ADAPTER_DEFINITIONS.map(async (def) => {
      const cfg = configMap[def.id]
      const matchingLogs = recentLogs.filter((l) =>
        def.log_provider_keys.includes(String(l.provider).toLowerCase())
      )
      const latestLog = matchingLogs[0]
      const counts = {
        success: matchingLogs.filter((l) => l.status === "success").length,
        failed: matchingLogs.filter((l) => l.status === "failed").length,
        skipped: matchingLogs.filter((l) => l.status === "skipped").length,
      }

      let lastWebhook: IntegrationAdapterStatus["last_webhook"] = {
        supports_webhooks: def.supports_webhooks,
        received_at: null,
        event_type: null,
        status: null,
        external_event_id: null,
      }

      if (def.id === "stripe" || def.id === "paypal" || def.id === "razorpay") {
        const latestWh = paymentWebhookEvents.find((e) => e.provider === def.id)
        if (latestWh) {
          lastWebhook = {
            supports_webhooks: true,
            received_at: toIso(latestWh.received_at),
            event_type: latestWh.event_type,
            status: latestWh.status,
            external_event_id: latestWh.external_event_id,
          }
        }
      } else if (def.supports_webhooks) {
        const latestWhLog = matchingLogs.find((l) =>
          def.id === "shippo"
            ? !l.operation.startsWith("label.") && !l.operation.startsWith("rate.")
            : l.operation.startsWith("webhook.")
        )
        if (latestWhLog) {
          lastWebhook = {
            supports_webhooks: true,
            received_at: toIso(latestWhLog.synced_at),
            event_type: latestWhLog.operation.replace(/^webhook\./, ""),
            status: latestWhLog.status,
            external_event_id: latestWhLog.entity_id,
          }
        }
      }

      const liveProbe = opts.probe
        ? await probeSingleAdapter(def.id, cfg.configured, fetchImpl)
        : {
            checked: false,
            reachable: null,
            latency_ms: null,
            detail: cfg.configured
              ? "Credentials configured; click Check Live Connections to probe."
              : "Using documented local fallback.",
          }

      let status: AdapterHealthStatus
      if (!cfg.configured) {
        status = "fallback_only"
      } else if (liveProbe.checked && liveProbe.reachable === true) {
        status = "healthy"
      } else if (
        (liveProbe.checked && liveProbe.reachable === false) ||
        latestLog?.status === "failed"
      ) {
        status = "degraded"
      } else if (counts.success > 0 || lastWebhook.received_at) {
        status = "healthy"
      } else {
        status = "configured"
      }

      return {
        id: def.id,
        name: def.name,
        category: def.category,
        configured: cfg.configured,
        webhook_secret_configured: cfg.webhookSecretConfigured,
        status,
        timeout_ms: def.timeout_ms,
        max_attempts: def.max_attempts,
        backoff_strategy: def.backoff_strategy,
        fallback_summary: def.fallback_summary,
        webhook_endpoint: def.webhook_endpoint,
        last_webhook: lastWebhook,
        activity_counts: counts,
        last_activity_at: toIso(latestLog?.synced_at),
        last_error: latestLog?.error_message ?? null,
        live_probe: liveProbe,
      }
    })
  )
}
