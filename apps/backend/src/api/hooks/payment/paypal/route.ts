import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ingestVerifiedPaymentWebhook } from "../../../../modules/integration/payment-webhooks"

/**
 * Receives PayPal webhooks, verifies PayPal transmission signature headers, stores the
 * event idempotently keyed on event ID, and queues background processing.
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const rawBody =
    (req as MedusaRequest & { rawBody?: Buffer }).rawBody ??
    JSON.stringify(req.body ?? {})

  const result = await ingestVerifiedPaymentWebhook(req.scope, {
    provider: "paypal",
    rawBody,
    body: (req.body ?? {}) as Record<string, unknown>,
    headers: req.headers as Record<string, string | string[] | undefined>,
  })

  if (!result.accepted) {
    res.status(result.status_code).json({ error: result.error })
    return
  }

  res.status(result.status_code).json(result)
}
