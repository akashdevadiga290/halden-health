import { createHmac, timingSafeEqual } from "crypto"
import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { recordInboundWebhookLogWorkflow } from "../../../../workflows/integration/log-webhook"

type ResendWebhookPayload = {
  type?: string
  created_at?: string
  data?: {
    email_id?: string
    subject?: string
    to?: string[]
  }
}

/**
 * Verifies Resend Svix webhook signature headers when RESEND_WEBHOOK_SECRET is configured.
 */
export function verifyResendWebhookSignature(
  rawBody: Buffer | string | undefined,
  headers: Record<string, string | string[] | undefined>,
  secret = (process.env.RESEND_WEBHOOK_SECRET ?? "").trim()
): boolean {
  if (!secret) {
    return true
  }

  const svixId = String(headers["svix-id"] ?? "").trim()
  const svixTs = String(headers["svix-timestamp"] ?? "").trim()
  const svixSig = String(headers["svix-signature"] ?? "").trim()
  if (!svixId || !svixTs || !svixSig) {
    return false
  }

  const rawText = Buffer.isBuffer(rawBody) ? rawBody.toString("utf8") : (rawBody ?? "")
  const signedContent = `${svixId}.${svixTs}.${rawText}`
  const keyBytes = secret.startsWith("whsec_")
    ? Buffer.from(secret.slice(6), "base64")
    : Buffer.from(secret, "utf8")
  const expectedBase64 = createHmac("sha256", keyBytes)
    .update(signedContent)
    .digest("base64")

  const signatures = svixSig
    .split(" ")
    .map((part) => part.replace(/^v\d+,/, "").trim())
    .filter(Boolean)

  return signatures.some((candidate) => {
    const a = Buffer.from(candidate)
    const b = Buffer.from(expectedBase64)
    return a.length === b.length && timingSafeEqual(a, b)
  })
}

/**
 * Receives inbound Resend delivery/bounce webhooks, verifies signature when configured,
 * and records non-PII delivery events in IntegrationLog for Admin observability.
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const rawBody =
    (req as MedusaRequest & { rawBody?: Buffer }).rawBody ??
    JSON.stringify(req.body ?? {})

  if (
    !verifyResendWebhookSignature(
      rawBody,
      req.headers as Record<string, string | string[] | undefined>
    )
  ) {
    res.status(401).json({ error: "Invalid Resend webhook signature." })
    return
  }

  const payload = (req.body ?? {}) as ResendWebhookPayload
  const eventType = String(payload.type ?? "email.unknown")
  const emailId = String(payload.data?.email_id ?? `resend_${Date.now()}`)
  const isFailure =
    eventType.includes("bounced") ||
    eventType.includes("complained") ||
    eventType.includes("failed")

  await recordInboundWebhookLogWorkflow(req.scope).run({
    input: {
      provider: "resend",
      operation: `webhook.${eventType}`,
      entity_type: "email_webhook",
      entity_id: emailId,
      status: isFailure ? "failed" : "success",
      error_message: isFailure ? `Resend reported ${eventType}` : null,
      payload: {
        webhook_event: eventType,
        created_at: payload.created_at ?? null,
        email_id: emailId,
      },
    },
  })

  res.json({ received: true, event_type: eventType, email_id: emailId })
}
