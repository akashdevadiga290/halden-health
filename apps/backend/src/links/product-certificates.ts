import { defineLink } from "@medusajs/framework/utils"
import ProductModule from "@medusajs/medusa/product"
import ScienceModule from "../modules/science"

/**
 * One-to-many link associating a Medusa product with its batch test certificates.
 */
export default defineLink(ProductModule.linkable.product, {
  linkable: ScienceModule.linkable.certificate,
  isList: true,
  deleteCascade: true,
})
