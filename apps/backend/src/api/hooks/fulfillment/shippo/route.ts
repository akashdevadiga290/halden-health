import { createHmac, timingSafeEqual } from "crypto"
import type {
  IFulfillmentModuleService,
  MedusaContainer,
} from "@medusajs/framework/types"
import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { INTEGRATION_MODULE } from "../../../../modules/integration"
import type IntegrationModuleService from "../../../../modules/integration/service"
import { recordPrivacyAuditLog } from "../../../../modules/privacy"

type ShippoTrackingWebhookPayload = {
  event?: string
  test?: boolean
  data?: {
    tracking_number?: string
    tracking_url_provider?: string
    eta?: string | null
    metadata?: string | Record<string, unknown> | null
    tracking_status?: {
      status?: string
      status_details?: string
      status_date?: string
      location?: Record<string, unknown> | null
    } | null
  } | null
}

/**
 * Verifies Shippo webhook authenticity when SHIPPO_WEBHOOK_SECRET is configured,
 * supporting HMAC-SHA256 (`x-shippo-signature`) or shared bearer/header token.
 */
export function verifyShippoWebhookSignature(
  rawBody: Buffer | string | undefined,
  headers: Record<string, string | string[] | undefined>,
  secret = (process.env.SHIPPO_WEBHOOK_SECRET ?? "").trim()
): boolean {
  if (!secret) {
    return true
  }

  const sigHeader = String(
    headers["x-shippo-signature"] ?? headers["x-shippo-hmac-sha256"] ?? ""
  ).trim()
  if (!sigHeader) {
    return false
  }

  const normalizedSig = sigHeader.replace(/^sha256=/i, "")
  if (rawBody !== undefined) {
    const expectedHmac = createHmac("sha256", secret)
      .update(rawBody)
      .digest("hex")
    const a = Buffer.from(normalizedSig)
    const b = Buffer.from(expectedHmac)
    if (a.length === b.length && timingSafeEqual(a, b)) {
      return true
    }
  }

  const rawBuf = Buffer.from(normalizedSig)
  const secretBuf = Buffer.from(secret)
  return rawBuf.length === secretBuf.length && timingSafeEqual(rawBuf, secretBuf)
}

/**
 * Parses fulfillment_id cleanly from Shippo metadata string or object.
 */
function extractFulfillmentIdFromMetadata(
  metadata: string | Record<string, unknown> | null | undefined
): string | null {
  if (!metadata) {
    return null
  }
  if (typeof metadata === "object") {
    const id = metadata.fulfillment_id
    return typeof id === "string" && id.trim() ? id.trim() : null
  }
  try {
    const parsed = JSON.parse(metadata) as { fulfillment_id?: unknown }
    return typeof parsed.fulfillment_id === "string" && parsed.fulfillment_id.trim()
      ? parsed.fulfillment_id.trim()
      : null
  } catch {
    return null
  }
}

/**
 * Processes an inbound Shippo tracking event, updating matching Medusa fulfillment
 * timestamps/metadata idempotently and writing IntegrationLog + Privacy AuditLog records.
 */
export async function processShippoWebhookPayload(
  container: MedusaContainer,
  payload: ShippoTrackingWebhookPayload
) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const fulfillmentService = container.resolve<IFulfillmentModuleService>(
    Modules.FULFILLMENT
  )
  const integration = container.resolve<IntegrationModuleService>(
    INTEGRATION_MODULE,
    { allowUnregistered: true }
  )

  const eventName = payload.event ?? "track_updated"
  const trackingNumber = payload.data?.tracking_number?.trim() ?? null
  const trackingStatus = payload.data?.tracking_status?.status ?? "UNKNOWN"
  const statusDetails = payload.data?.tracking_status?.status_details ?? null
  const statusDateStr =
    payload.data?.tracking_status?.status_date ?? new Date().toISOString()

  let fulfillmentId = extractFulfillmentIdFromMetadata(payload.data?.metadata)
  let targetFulfillment: {
    id: string
    data?: Record<string, unknown> | null
    shipped_at?: Date | null
    delivered_at?: Date | null
    labels?: Array<{ tracking_number?: string }>
  } | null = null

  if (fulfillmentId) {
    try {
      targetFulfillment = await fulfillmentService.retrieveFulfillment(
        fulfillmentId,
        { relations: ["labels"] }
      )
    } catch {
      targetFulfillment = null
    }
  }

  if (!targetFulfillment && trackingNumber) {
    const candidates = await fulfillmentService.listFulfillments(
      {},
      { relations: ["labels"], take: 100 }
    )
    targetFulfillment =
      candidates.find(
        (f) =>
          f.labels?.some((l) => l.tracking_number === trackingNumber) ||
          (f.data as { tracking_number?: string } | null)?.tracking_number ===
            trackingNumber
      ) ?? null
    fulfillmentId = targetFulfillment?.id ?? null
  }

  let updatedStatus = false
  if (targetFulfillment) {
    const existingData = (targetFulfillment.data ?? {}) as Record<
      string,
      unknown
    >
    const previousKey = existingData.last_shippo_event_key as string | undefined
    const eventKey = `${trackingNumber ?? targetFulfillment.id}:${trackingStatus}:${statusDateStr}`

    if (previousKey !== eventKey) {
      const upper = trackingStatus.toUpperCase()
      const eventDate = new Date(statusDateStr)
      const validDate = Number.isNaN(eventDate.getTime())
        ? new Date()
        : eventDate

      await fulfillmentService.updateFulfillment(targetFulfillment.id, {
        ...(upper === "TRANSIT" && !targetFulfillment.shipped_at
          ? { shipped_at: validDate }
          : {}),
        ...(upper === "DELIVERED" && !targetFulfillment.delivered_at
          ? {
              ...(targetFulfillment.shipped_at ? {} : { shipped_at: validDate }),
              delivered_at: validDate,
            }
          : {}),
        data: {
          ...existingData,
          tracking_number: trackingNumber ?? existingData.tracking_number,
          tracking_status: upper,
          tracking_status_details: statusDetails,
          tracking_updated_at: validDate.toISOString(),
          last_shippo_event_key: eventKey,
        },
      })
      updatedStatus = true

      await recordPrivacyAuditLog(container, {
        actor_type: "webhook",
        actor_id: "shippo",
        action: "fulfillment.shippo_tracking_updated",
        entity_type: "fulfillment",
        entity_id: targetFulfillment.id,
        before_state: {
          tracking_status: existingData.tracking_status ?? null,
        },
        after_state: {
          tracking_status: upper,
          tracking_number: trackingNumber,
        },
        occurred_at: validDate,
      })
    }
  } else {
    logger.warn(
      `[Shippo] Tracking webhook received for unmatched tracking '${trackingNumber ?? "none"}'.`
    )
  }

  if (integration) {
    await integration.createIntegrationLogs({
      provider: "shippo",
      operation: eventName,
      entity_type: "fulfillment",
      entity_id: fulfillmentId ?? trackingNumber ?? "unknown",
      status: "success",
      attempts: 1,
      error_message: null,
      payload: {
        tracking_number: trackingNumber,
        tracking_status: trackingStatus,
        updated_fulfillment: updatedStatus,
      },
      synced_at: new Date(),
    })
  }

  return {
    received: true,
    fulfillment_id: fulfillmentId,
    tracking_number: trackingNumber,
    tracking_status: trackingStatus,
    updated: updatedStatus,
  }
}

/**
 * Receives Shippo fulfillment tracking webhooks, verifies signature when configured,
 * and updates the matching Medusa fulfillment status cleanly.
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const rawBody = (req as MedusaRequest & { rawBody?: Buffer }).rawBody
  if (
    !verifyShippoWebhookSignature(
      rawBody,
      req.headers as Record<string, string | string[] | undefined>
    )
  ) {
    res.status(401).json({ error: "Invalid Shippo webhook signature." })
    return
  }

  const payload = (req.body ?? {}) as ShippoTrackingWebhookPayload
  const result = await processShippoWebhookPayload(req.scope, payload)
  res.json(result)
}
