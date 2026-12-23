import { defineLink } from "@medusajs/framework/utils"
import ProductModule from "@medusajs/medusa/product"
import ScienceModule from "../modules/science"

/**
 * Many-to-many link associating Medusa products with Halden health goals.
 */
export default defineLink(
  {
    linkable: ProductModule.linkable.product,
    isList: true,
  },
  {
    linkable: ScienceModule.linkable.goal,
    isList: true,
  }
)
