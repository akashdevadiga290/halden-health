import { createHash, createHmac, timingSafeEqual } from "crypto"
import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { processPaymentWorkflow } from "@medusajs/medusa/core-flows"
import { recordPrivacyAuditLog } from "../privacy"
import { SUBSCRIPTION_MODULE } from "../subscription"
import type SubscriptionModuleService from "../subscription/service"
import { INTEGRATION_MODULE } from "./index"
import { executeResilientFetch } from "./resilience"
import type IntegrationModuleService from "./service"

export type PaymentGatewayName = "stripe" | "paypal" | "razorpay"

export type NormalizedWebhookAction =
  | "succeeded"
  | "failed"
  | "refunded"
  | "disputed"
  | "ignored"

export type NormalizedWebhookEvent = {
  provider: PaymentGatewayName
  external_event_id: string
  event_type: string
  normalized_action: NormalizedWebhookAction
  payment_session_id: string | null
  external_payment_id: string | null
  subscription_id: string | null
  amount: number | null
  currency_code: string | null
}

export type WebhookSignatureVerificationResult = {
  valid: boolean
  reason?: string
}

export type VerifyWebhookInput = {
  rawBody: Buffer | string
  body: Record<string, unknown>
  headers: Record<string, string | string[] | undefined>
  secrets?: {
    stripe?: string
    razorpay?: string
    paypalWebhookId?: string
    paypalClientId?: string
    paypalClientSecret?: string
    paypalHmacFallbackSecret?: string
  }
  paypalVerifier?: (input: {
    headers: Record<string, string | string[] | undefined>
    body: Record<string, unknown>
    webhookId: string
  }) => Promise<boolean>
  toleranceSeconds?: number
}

/**
 * Normalizes HTTP header lookups case-insensitively.
 */
function readHeader(
  headers: Record<string, string | string[] | undefined>,
  name: string
): string {
  const target = name.toLowerCase()
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target) {
      return Array.isArray(v) ? (v[0] ?? "") : (v ?? "")
    }
  }
  return ""
}

/**
 * Performs timing-safe string equality check for hexadecimal/HMAC signatures.
 */
function safeHexEqual(provided: string, expected: string): boolean {
  const a = Buffer.from(provided.trim())
  const b = Buffer.from(expected.trim())
  if (a.length === 0 || a.length !== b.length) {
    return false
  }
  return timingSafeEqual(a, b)
}

/**
 * Verifies Stripe `Stripe-Signature` header (`t=<ts>,v1=<hmac>`) against raw payload.
 */
export function verifyStripeWebhookSignature(
  rawBody: Buffer | string,
  headers: Record<string, string | string[] | undefined>,
  secret: string,
  toleranceSeconds = 300
): WebhookSignatureVerificationResult {
  if (!secret) {
    return { valid: false, reason: "STRIPE_WEBHOOK_SECRET is not configured." }
  }
  const sigHeader = readHeader(headers, "stripe-signature")
  if (!sigHeader) {
    return { valid: false, reason: "Missing Stripe-Signature header." }
  }

  const parts = sigHeader.split(",").map((p) => p.trim())
  const timestampStr = parts.find((p) => p.startsWith("t="))?.slice(2)
  const v1Sigs = parts
    .filter((p) => p.startsWith("v1="))
    .map((p) => p.slice(3))

  const timestamp = Number(timestampStr)
  if (!Number.isFinite(timestamp) || v1Sigs.length === 0) {
    return { valid: false, reason: "Malformed Stripe-Signature header." }
  }

  if (toleranceSeconds > 0) {
    const nowSec = Math.floor(Date.now() / 1000)
    if (Math.abs(nowSec - timestamp) > toleranceSeconds) {
      return { valid: false, reason: "Stripe webhook timestamp expired." }
    }
  }

  const rawText = Buffer.isBuffer(rawBody) ? rawBody.toString("utf8") : rawBody
  const signedPayload = `${timestamp}.${rawText}`
  const expected = createHmac("sha256", secret)
    .update(signedPayload)
    .digest("hex")

  const matched = v1Sigs.some((sig) => safeHexEqual(sig, expected))
  return matched
    ? { valid: true }
    : { valid: false, reason: "Invalid Stripe-Signature v1 digest." }
}

/**
 * Verifies Razorpay `X-Razorpay-Signature` HMAC-SHA256 digest over the exact raw body.
 */
export function verifyRazorpayWebhookSignature(
  rawBody: Buffer | string,
  headers: Record<string, string | string[] | undefined>,
  secret: string
): WebhookSignatureVerificationResult {
  if (!secret) {
    return { valid: false, reason: "RAZORPAY_WEBHOOK_SECRET is not configured." }
  }
  const sigHeader = readHeader(headers, "x-razorpay-signature")
  if (!sigHeader) {
    return { valid: false, reason: "Missing X-Razorpay-Signature header." }
  }

  const expected = createHmac("sha256", secret).update(rawBody).digest("hex")
  return safeHexEqual(sigHeader, expected)
    ? { valid: true }
    : { valid: false, reason: "Invalid X-Razorpay-Signature digest." }
}

/**
 * Verifies PayPal webhook signatures via PayPal's `/v1/notifications/verify-webhook-signature`
 * API (or injected contract verifier / HMAC secret in isolated CI replay tests).
 */
export async function verifyPayPalWebhookSignature(
  input: VerifyWebhookInput
): Promise<WebhookSignatureVerificationResult> {
  const transmissionId = readHeader(input.headers, "paypal-transmission-id")
  const transmissionTime = readHeader(input.headers, "paypal-transmission-time")
  const transmissionSig = readHeader(input.headers, "paypal-transmission-sig")
  const certUrl = readHeader(input.headers, "paypal-cert-url")
  const authAlgo = readHeader(input.headers, "paypal-auth-algo")
  const webhookId = (
    input.secrets?.paypalWebhookId ??
    process.env.PAYPAL_WEBHOOK_ID ??
    ""
  ).trim()

  if (!transmissionId || !transmissionTime || !transmissionSig) {
    return {
      valid: false,
      reason: "Missing required PayPal webhook transmission headers.",
    }
  }

  if (input.paypalVerifier) {
    const ok = await input.paypalVerifier({
      headers: input.headers,
      body: input.body,
      webhookId,
    })
    return ok
      ? { valid: true }
      : { valid: false, reason: "PayPal webhook signature verification failed." }
  }

  const hmacTestSecret = (
    input.secrets?.paypalHmacFallbackSecret ??
    process.env.PAYPAL_WEBHOOK_HMAC_SECRET ??
    ""
  ).trim()
  if (hmacTestSecret) {
    const rawText = Buffer.isBuffer(input.rawBody)
      ? input.rawBody.toString("utf8")
      : input.rawBody
    const expected = createHmac("sha256", hmacTestSecret)
      .update(`${transmissionId}|${transmissionTime}|${webhookId}|${rawText}`)
      .digest("hex")
    return safeHexEqual(transmissionSig, expected)
      ? { valid: true }
      : { valid: false, reason: "Invalid PayPal HMAC signature." }
  }

  const clientId = (
    input.secrets?.paypalClientId ??
    process.env.PAYPAL_CLIENT_ID ??
    ""
  ).trim()
  const clientSecret = (
    input.secrets?.paypalClientSecret ??
    process.env.PAYPAL_CLIENT_SECRET ??
    ""
  ).trim()

  if (!webhookId || !clientId || !clientSecret) {
    return {
      valid: false,
      reason: "PayPal webhook verification credentials are not configured.",
    }
  }

  const isSandbox = process.env.PAYPAL_SANDBOX !== "false"
  const baseUrl = isSandbox
    ? "https://api-m.sandbox.paypal.com"
    : "https://api-m.paypal.com"
  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64")

  let accessToken: string
  try {
    const tokenOutcome = await executeResilientFetch(
      fetch,
      `${baseUrl}/v1/oauth2/token`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${basic}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: "grant_type=client_credentials",
      },
      {
        provider: "paypal",
        timeoutMs: 5000,
        maxAttempts: 2,
        baseDelayMs: 150,
      }
    )
    const tokenJson = JSON.parse(tokenOutcome.value.text) as {
      access_token: string
    }
    accessToken = tokenJson.access_token
  } catch {
    return { valid: false, reason: "Failed to acquire PayPal OAuth token." }
  }

  let verifyOutcome: { value: { status: number; text: string; ok: boolean } }
  try {
    verifyOutcome = await executeResilientFetch(
      fetch,
      `${baseUrl}/v1/notifications/verify-webhook-signature`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          auth_algo: authAlgo,
          cert_url: certUrl,
          transmission_id: transmissionId,
          transmission_sig: transmissionSig,
          transmission_time: transmissionTime,
          webhook_id: webhookId,
          webhook_event: input.body,
        }),
      },
      {
        provider: "paypal",
        timeoutMs: 5000,
        maxAttempts: 2,
        baseDelayMs: 150,
      }
    )
  } catch (err) {
    return {
      valid: false,
      reason: err instanceof Error ? err.message : "PayPal verify request failed",
    }
  }

  const verified = (verifyOutcome.value.text
    ? JSON.parse(verifyOutcome.value.text)
    : {}) as { verification_status?: string }
  return verified.verification_status === "SUCCESS"
    ? { valid: true }
    : { valid: false, reason: "PayPal returned FAILURE verification_status." }
}

/**
 * Verifies incoming gateway webhook signature using the gateway's protocol.
 */
export async function verifyGatewayWebhookSignature(
  provider: PaymentGatewayName,
  input: VerifyWebhookInput
): Promise<WebhookSignatureVerificationResult> {
  if (provider === "stripe") {
    return verifyStripeWebhookSignature(
      input.rawBody,
      input.headers,
      (input.secrets?.stripe ?? process.env.STRIPE_WEBHOOK_SECRET ?? "").trim(),
      input.toleranceSeconds
    )
  }

  if (provider === "razorpay") {
    return verifyRazorpayWebhookSignature(
      input.rawBody,
      input.headers,
      (
        input.secrets?.razorpay ??
        process.env.RAZORPAY_WEBHOOK_SECRET ??
        ""
      ).trim()
    )
  }

  return verifyPayPalWebhookSignature(input)
}

/**
 * Extracts deterministic event ID, normalized action (succeeded/failed/refunded/disputed),
 * payment session reference, subscription ID, and amount from gateway payloads.
 */
export function normalizeGatewayWebhookEvent(
  provider: PaymentGatewayName,
  body: Record<string, unknown>,
  rawBody?: Buffer | string
): NormalizedWebhookEvent {
  if (provider === "stripe") {
    const eventType = String(body.type ?? "unknown")
    const externalEventId = String(body.id ?? "")
    const dataObj = ((body.data as { object?: Record<string, unknown> } | undefined)
      ?.object ?? {}) as Record<string, unknown>
    const metadata = (dataObj.metadata as Record<string, unknown> | undefined) ?? {}
    const paymentSessionId =
      (metadata.session_id as string | undefined) ??
      (metadata.payment_session_id as string | undefined) ??
      null
    const subscriptionId = (metadata.subscription_id as string | undefined) ?? null
    const externalPaymentId =
      (dataObj.payment_intent as string | undefined) ??
      (dataObj.id as string | undefined) ??
      null
    const rawAmount =
      typeof dataObj.amount_received === "number"
        ? dataObj.amount_received
        : typeof dataObj.amount_refunded === "number" &&
            eventType.includes("refund")
          ? dataObj.amount_refunded
          : typeof dataObj.amount === "number"
            ? dataObj.amount
            : null
    const currencyCode =
      typeof dataObj.currency === "string"
        ? dataObj.currency.toLowerCase()
        : null

    let normalizedAction: NormalizedWebhookAction = "ignored"
    if (
      eventType === "payment_intent.succeeded" ||
      eventType === "charge.succeeded"
    ) {
      normalizedAction = "succeeded"
    } else if (
      eventType === "payment_intent.payment_failed" ||
      eventType === "charge.failed"
    ) {
      normalizedAction = "failed"
    } else if (
      eventType === "charge.refunded" ||
      eventType.startsWith("refund.")
    ) {
      normalizedAction = "refunded"
    } else if (eventType.startsWith("charge.dispute.")) {
      normalizedAction = "disputed"
    }

    return {
      provider,
      external_event_id: externalEventId,
      event_type: eventType,
      normalized_action: normalizedAction,
      payment_session_id: paymentSessionId,
      external_payment_id: externalPaymentId,
      subscription_id: subscriptionId,
      amount: rawAmount !== null ? rawAmount / 100 : null,
      currency_code: currencyCode,
    }
  }

  if (provider === "paypal") {
    const eventType = String(body.event_type ?? "unknown")
    const externalEventId = String(body.id ?? "")
    const resource = (body.resource as Record<string, unknown> | undefined) ?? {}
    const purchaseUnits = (resource.purchase_units as Array<Record<string, unknown>> | undefined) ?? []
    const firstUnit = purchaseUnits[0] ?? {}
    const customId =
      (resource.custom_id as string | undefined) ??
      (firstUnit.custom_id as string | undefined) ??
      null
    const amountObj = (resource.amount ??
      firstUnit.amount) as { value?: string; currency_code?: string } | undefined
    const parsedAmt = amountObj?.value ? Number(amountObj.value) : null
    const subscriptionId =
      customId && customId.startsWith("sub_") ? customId : null
    const paymentSessionId =
      customId && !customId.startsWith("sub_") ? customId : null

    let normalizedAction: NormalizedWebhookAction = "ignored"
    if (
      eventType === "PAYMENT.CAPTURE.COMPLETED" ||
      eventType === "CHECKOUT.ORDER.COMPLETED"
    ) {
      normalizedAction = "succeeded"
    } else if (
      eventType === "PAYMENT.CAPTURE.DENIED" ||
      eventType === "PAYMENT.CAPTURE.DECLINED" ||
      eventType === "CHECKOUT.PAYMENT-APPROVAL.REVERSED"
    ) {
      normalizedAction = "failed"
    } else if (
      eventType === "PAYMENT.CAPTURE.REFUNDED" ||
      eventType === "PAYMENT.CAPTURE.REVERSED"
    ) {
      normalizedAction = "refunded"
    } else if (eventType.startsWith("CUSTOMER.DISPUTE.")) {
      normalizedAction = "disputed"
    }

    return {
      provider,
      external_event_id: externalEventId,
      event_type: eventType,
      normalized_action: normalizedAction,
      payment_session_id: paymentSessionId,
      external_payment_id: (resource.id as string | undefined) ?? null,
      subscription_id: subscriptionId,
      amount: Number.isFinite(parsedAmt) ? parsedAmt : null,
      currency_code: amountObj?.currency_code?.toLowerCase() ?? null,
    }
  }

  // Razorpay
  const eventType = String(body.event ?? "unknown")
  const payloadGroup = (body.payload as Record<string, unknown> | undefined) ?? {}
  const entityWrap = (payloadGroup.payment ??
    payloadGroup.refund ??
    payloadGroup.dispute ??
    payloadGroup.order ??
    {}) as { entity?: Record<string, unknown> }
  const entity = entityWrap.entity ?? {}
  const notes = (entity.notes as Record<string, unknown> | undefined) ?? {}
  const fallbackHash = createHash("sha256")
    .update(
      rawBody ?? `${eventType}:${String(entity.id ?? "")}:${String(body.created_at ?? "")}`
    )
    .digest("hex")
  const externalEventId = String(
    (body.id as string | undefined) ??
      (entity.id ? `rzp_${eventType}_${entity.id}` : fallbackHash)
  )

  const rawPaise = typeof entity.amount === "number" ? entity.amount : null
  let normalizedAction: NormalizedWebhookAction = "ignored"
  if (eventType === "payment.captured" || eventType === "order.paid") {
    normalizedAction = "succeeded"
  } else if (eventType === "payment.failed") {
    normalizedAction = "failed"
  } else if (eventType.startsWith("refund.")) {
    normalizedAction = "refunded"
  } else if (eventType.startsWith("payment.dispute.")) {
    normalizedAction = "disputed"
  }

  return {
    provider,
    external_event_id: externalEventId,
    event_type: eventType,
    normalized_action: normalizedAction,
    payment_session_id: (notes.session_id as string | undefined) ?? null,
    external_payment_id: (entity.id as string | undefined) ?? null,
    subscription_id: (notes.subscription_id as string | undefined) ?? null,
    amount: rawPaise !== null ? rawPaise / 100 : null,
    currency_code:
      typeof entity.currency === "string" ? entity.currency.toLowerCase() : null,
  }
}

/**
 * Executes a callback inside Medusa's Locking module when available to prevent
 * duplicate webhook storage or parallel double-processing of the same event ID.
 */
async function withWebhookLock<T>(
  container: MedusaContainer,
  lockKey: string,
  fn: () => Promise<T>
): Promise<T> {
  try {
    const locking = container.resolve(Modules.LOCKING, {
      allowUnregistered: true,
    }) as {
      execute?: <R>(
        keys: string | string[],
        job: () => Promise<R>,
        args?: { timeout?: number }
      ) => Promise<R>
    } | null
    if (locking?.execute) {
      return await locking.execute(lockKey, fn, { timeout: 10 })
    }
  } catch {
    // Minimal test containers run directly without locking
  }
  return await fn()
}

/**
 * Verifies an incoming gateway webhook, persists it once keyed on `(provider, external_event_id)`,
 * and schedules background processing without blocking the HTTP webhook response.
 */
export async function ingestVerifiedPaymentWebhook(
  container: MedusaContainer,
  params: {
    provider: PaymentGatewayName
    rawBody: Buffer | string
    body: Record<string, unknown>
    headers: Record<string, string | string[] | undefined>
    secrets?: VerifyWebhookInput["secrets"]
    paypalVerifier?: VerifyWebhookInput["paypalVerifier"]
    toleranceSeconds?: number
    enqueueBackground?: boolean
  }
) {
  const verification = await verifyGatewayWebhookSignature(params.provider, {
    rawBody: params.rawBody,
    body: params.body,
    headers: params.headers,
    secrets: params.secrets,
    paypalVerifier: params.paypalVerifier,
    toleranceSeconds: params.toleranceSeconds,
  })

  if (!verification.valid) {
    return {
      accepted: false,
      status_code: 401,
      error: verification.reason ?? "Invalid webhook signature.",
    }
  }

  const normalized = normalizeGatewayWebhookEvent(
    params.provider,
    params.body,
    params.rawBody
  )

  if (!normalized.external_event_id) {
    return {
      accepted: false,
      status_code: 400,
      error: "Webhook payload is missing an event ID.",
    }
  }

  const integration = container.resolve<IntegrationModuleService>(
    INTEGRATION_MODULE
  )

  const stored = await withWebhookLock(
    container,
    `webhook:ingest:${normalized.provider}:${normalized.external_event_id}`,
    async () => {
      const existing = await integration.listPaymentWebhookEvents({
        provider: normalized.provider,
        external_event_id: normalized.external_event_id,
      })

      if (existing.length > 0) {
        return {
          deduplicated: true,
          event: existing[0],
        }
      }

      const [created] = await integration.createPaymentWebhookEvents([
        {
          provider: normalized.provider,
          external_event_id: normalized.external_event_id,
          event_type: normalized.event_type,
          normalized_action: normalized.normalized_action,
          status: "pending",
          attempts: 0,
          signature_verified: true,
          payment_session_id: normalized.payment_session_id,
          external_payment_id: normalized.external_payment_id,
          subscription_id: normalized.subscription_id,
          amount: normalized.amount,
          currency_code: normalized.currency_code,
          payload: params.body,
          received_at: new Date(),
        },
      ])

      return {
        deduplicated: false,
        event: created,
      }
    }
  )

  if (!stored.deduplicated && params.enqueueBackground !== false) {
    setImmediate(() => {
      void processPendingPaymentWebhooks(container, {
        eventIds: [stored.event.id],
      }).catch(() => undefined)
    })
  }

  return {
    accepted: true,
    status_code: 202,
    deduplicated: stored.deduplicated,
    event_id: stored.event.id,
    external_event_id: normalized.external_event_id,
    normalized_action: normalized.normalized_action,
  }
}

/**
 * Processes pending PaymentWebhookEvent records idempotently in a background job,
 * keyed on `(provider, external_event_id)` so replays never apply side effects twice.
 */
export async function processPendingPaymentWebhooks(
  container: MedusaContainer,
  options: {
    batchSize?: number
    eventIds?: string[]
  } = {}
): Promise<{
  processed: number
  skipped: number
  failed: number
}> {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const integration = container.resolve<IntegrationModuleService>(
    INTEGRATION_MODULE
  )
  const batchSize = Math.max(1, options.batchSize ?? 25)

  const pending = await integration.listPaymentWebhookEvents(
    {
      status: "pending",
      ...(options.eventIds?.length ? { id: options.eventIds } : {}),
    },
    {
      take: batchSize,
      order: { received_at: "ASC" },
    }
  )

  let processed = 0
  let skipped = 0
  let failed = 0

  for (const row of pending) {
    const outcome = await withWebhookLock(
      container,
      `webhook:process:${row.provider}:${row.external_event_id}`,
      async () => {
        const fresh = await integration.retrievePaymentWebhookEvent(row.id)
        if (fresh.status === "processed") {
          return "skipped" as const
        }

        const nextAttempt = (fresh.attempts ?? 0) + 1
        try {
          await integration.updatePaymentWebhookEvents({
            id: fresh.id,
            status: "processing",
            attempts: nextAttempt,
          })

          // 1. Trigger core-flows payment completion/sync when session ID is linked
          if (
            fresh.payment_session_id &&
            (fresh.normalized_action === "succeeded" ||
              fresh.normalized_action === "failed")
          ) {
            const medusaAction =
              fresh.normalized_action === "succeeded" ? "captured" : "failed"
            const paymentModule = container.resolve(Modules.PAYMENT, {
              allowUnregistered: true,
            })
            if (paymentModule) {
              await processPaymentWorkflow(container).run({
                input: {
                  action: medusaAction,
                  data: {
                    session_id: fresh.payment_session_id,
                    amount: fresh.amount ?? 0,
                  },
                },
              })
            }
          }

          // 2. Apply subscription metadata / event annotations for failed, refunded, or disputed charges
          if (fresh.subscription_id) {
            const subService = container.resolve<SubscriptionModuleService>(
              SUBSCRIPTION_MODULE,
              { allowUnregistered: true }
            )
            if (subService) {
              const sub = await subService.retrieveSubscription(
                fresh.subscription_id
              )
              const existingMeta =
                (sub.metadata as Record<string, unknown> | null) ?? {}

              if (fresh.normalized_action === "disputed") {
                await subService.updateSubscriptions({
                  id: sub.id,
                  status: "past_due",
                  metadata: {
                    ...existingMeta,
                    disputed: true,
                    last_dispute_event_id: fresh.external_event_id,
                  },
                })
              }

              await subService.createSubscriptionEvents({
                subscription_id: sub.id,
                event_type: `webhook_${fresh.normalized_action}`,
                actor_type: "webhook",
                actor_id: fresh.provider,
                occurred_at: new Date(),
                payload: {
                  external_event_id: fresh.external_event_id,
                  event_type: fresh.event_type,
                  external_payment_id: fresh.external_payment_id,
                  amount: fresh.amount,
                  currency_code: fresh.currency_code,
                },
              })
            }
          }

          await recordPrivacyAuditLog(container, {
            actor_type: "webhook",
            actor_id: fresh.provider,
            action: `payment.webhook_${fresh.normalized_action}`,
            entity_type: "payment_webhook_event",
            entity_id: fresh.external_event_id,
            after_state: {
              provider: fresh.provider,
              event_type: fresh.event_type,
              normalized_action: fresh.normalized_action,
              payment_session_id: fresh.payment_session_id,
              subscription_id: fresh.subscription_id,
            },
            occurred_at: new Date(),
          })

          await integration.createIntegrationLogs({
            provider: fresh.provider,
            operation: fresh.event_type,
            entity_type: "payment_webhook",
            entity_id: fresh.external_event_id,
            status: "success",
            attempts: nextAttempt,
            error_message: null,
            payload: {
              normalized_action: fresh.normalized_action,
              payment_session_id: fresh.payment_session_id,
              subscription_id: fresh.subscription_id,
            },
            synced_at: new Date(),
          })

          await integration.updatePaymentWebhookEvents({
            id: fresh.id,
            status: "processed",
            processed_at: new Date(),
            last_error: null,
          })

          return "processed" as const
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err)
          logger.error(
            `Failed processing ${fresh.provider} webhook ${fresh.external_event_id}: ${msg}`
          )
          await integration.updatePaymentWebhookEvents({
            id: fresh.id,
            status: "failed",
            last_error: msg,
          })
          return "failed" as const
        }
      }
    )

    if (outcome === "processed") {
      processed += 1
    } else if (outcome === "skipped") {
      skipped += 1
    } else {
      failed += 1
    }
  }

  return { processed, skipped, failed }
}
