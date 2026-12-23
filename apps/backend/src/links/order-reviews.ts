import { defineLink } from "@medusajs/framework/utils"
import OrderModule from "@medusajs/medusa/order"
import ReviewModule from "../modules/review"

/**
 * One-to-many link associating a Medusa order with submitted verified buyer reviews.
 */
export default defineLink(OrderModule.linkable.order, {
  linkable: ReviewModule.linkable.review,
  isList: true,
})
