import { model } from "@medusajs/framework/utils"
import ReviewImage from "./review-image"

/**
 * Verified customer or demo seed product review with rating, body, tags, moderation status,
 * staff reply, helpful count, and soft delete support (30-day restore window).
 */
const Review = model
  .define(
    { name: "review", tableName: "review" },
    {
    id: model.id({ prefix: "rev" }).primaryKey(),
    product_id: model.text(),
    order_id: model.text().nullable(),
    line_item_id: model.text().nullable(),
    customer_id: model.text().nullable(),
    email: model.text().nullable(),
    display_name: model.text(),
    rating: model.number(),
    title: model.text(),
    body: model.text(),
    tags: model.json().default([] as unknown as Record<string, unknown>),
    status: model.enum(["published", "draft"]).default("published"),
    source: model.enum(["pdp", "email"]).default("pdp"),
    helpful_count: model.number().default(0),
    reply: model.text().nullable(),
    reply_updated_at: model.dateTime().nullable(),
    subscribed_months: model.number().nullable(),
    is_demo_data: model.boolean().default(false),
    reviewed_at: model.dateTime().nullable(),
      images: model.hasMany(() => ReviewImage, {
        mappedBy: "review",
      }),
    }
  )
  .indexes([
    {
      on: ["order_id", "product_id"],
      unique: true,
    },
    {
      on: ["product_id", "status"],
    },
    {
      on: ["customer_id"],
    },
    {
      on: ["status"],
    },
  ])

export default Review
