import { timingSafeEqual } from "crypto"
import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { dispatchStorefrontRevalidation } from "../../../../modules/integration/revalidation"
import { recordInboundWebhookLogWorkflow } from "../../../../workflows/integration/log-webhook"

type SanityInboundWebhookPayload = {
  _id?: string
  _type?: string
  slug?: { current?: string } | string
  event?: string
}

/**
 * Verifies inbound Sanity webhook shared secret headers when SANITY_WEBHOOK_SECRET is configured.
 */
function verifySanitySecret(
  headers: Record<string, string | string[] | undefined>,
  secret = (process.env.SANITY_WEBHOOK_SECRET ?? "").trim()
): boolean {
  if (!secret) {
    return true
  }

  const provided = String(
    headers["x-sanity-webhook-secret"] ??
      headers["x-webhook-secret"] ??
      ""
  )
    .trim()
  if (!provided) {
    return false
  }
  const a = Buffer.from(provided)
  const b = Buffer.from(secret)
  return a.length === b.length && timingSafeEqual(a, b)
}

/**
 * Receives optional inbound Sanity publish webhooks on the backend, logs receipt in
 * IntegrationLog for Admin last-webhook visibility, and forwards cache revalidation.
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  if (
    !verifySanitySecret(
      req.headers as Record<string, string | string[] | undefined>
    )
  ) {
    res.status(401).json({ error: "Invalid Sanity webhook secret." })
    return
  }

  const body = (req.body ?? {}) as SanityInboundWebhookPayload
  const docId = String(body._id ?? `sanity_${Date.now()}`)
  const docType = String(body._type ?? "document")
  const slugVal =
    typeof body.slug === "string"
      ? body.slug
      : body.slug?.current ?? undefined

  await recordInboundWebhookLogWorkflow(req.scope).run({
    input: {
      provider: "sanity",
      operation: `webhook.${body.event ?? "publish"}`,
      entity_type: docType,
      entity_id: docId,
      status: "success",
      error_message: null,
      payload: {
        webhook_event: body.event ?? "publish",
        document_type: docType,
        slug: slugVal ?? null,
      },
    },
  })

  const revalidation = await dispatchStorefrontRevalidation(req.scope, {
    source_event: `sanity.${docType}.updated`,
    tags: [docType, ...(slugVal ? [`content:${slugVal}`] : [])],
    paths: ["/", ...(slugVal ? [`/${slugVal}`] : [])],
    entity_id: docId,
  })

  res.json({
    received: true,
    document_id: docId,
    document_type: docType,
    revalidated: revalidation.sent,
  })
}
