import { model } from "@medusajs/framework/utils"

/**
 * Deduplicated payment gateway webhook event inbox ensuring verified Stripe, PayPal,
 * and Razorpay callbacks are persisted first and processed exactly once by a background job.
 */
const PaymentWebhookEvent = model
  .define(
    { name: "payment_webhook_event", tableName: "integration_payment_webhook_event" },
    {
      id: model.id({ prefix: "pwh" }).primaryKey(),
      provider: model.enum(["stripe", "paypal", "razorpay"]),
      external_event_id: model.text(),
      event_type: model.text(),
      normalized_action: model.enum([
        "succeeded",
        "failed",
        "refunded",
        "disputed",
        "ignored",
      ]),
      status: model
        .enum(["pending", "processing", "processed", "failed"])
        .default("pending"),
      attempts: model.number().default(0),
      signature_verified: model.boolean().default(true),
      payment_session_id: model.text().nullable(),
      external_payment_id: model.text().nullable(),
      subscription_id: model.text().nullable(),
      amount: model.float().nullable(),
      currency_code: model.text().nullable(),
      payload: model.json(),
      last_error: model.text().nullable(),
      received_at: model.dateTime(),
      processed_at: model.dateTime().nullable(),
    }
  )
  .indexes([
    {
      on: ["provider", "external_event_id"],
      unique: true,
    },
    {
      on: ["status", "received_at"],
    },
  ])

export default PaymentWebhookEvent
