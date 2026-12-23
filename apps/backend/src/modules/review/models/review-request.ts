import { model } from "@medusajs/framework/utils"

/**
 * Tracks one post-delivery review request per order using a SHA-256 hash of a 32-byte token.
 */
const ReviewRequest = model
  .define("review_request", {
    id: model.id({ prefix: "rreq" }).primaryKey(),
    order_id: model.text().unique(),
    customer_id: model.text().nullable(),
    email: model.text(),
    token_hash: model.text().unique(),
    sent_at: model.dateTime().nullable(),
    reminder_sent_at: model.dateTime().nullable(),
    expires_at: model.dateTime(),
    completed_at: model.dateTime().nullable(),
  })
  .indexes([
    {
      on: ["sent_at"],
    },
    {
      on: ["expires_at"],
    },
  ])

export default ReviewRequest
