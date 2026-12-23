import { defineLink } from "@medusajs/framework/utils"
import ProductModule from "@medusajs/medusa/product"
import ReviewModule from "../modules/review"

/**
 * One-to-many link associating a Medusa product with its verified and demo product reviews.
 * Keeps reviews in admin (deleteCascade: false) if a product is deleted later.
 */
export default defineLink(ProductModule.linkable.product, {
  linkable: ReviewModule.linkable.review,
  isList: true,
  deleteCascade: false,
})
