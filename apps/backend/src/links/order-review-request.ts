import { defineLink } from "@medusajs/framework/utils"
import OrderModule from "@medusajs/medusa/order"
import ReviewModule from "../modules/review"

/**
 * One-to-one link associating a Medusa order with its post-delivery review request tracking record.
 */
export default defineLink(OrderModule.linkable.order, {
  linkable: ReviewModule.linkable.reviewRequest,
})
