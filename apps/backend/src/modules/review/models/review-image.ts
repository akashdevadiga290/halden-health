import { model } from "@medusajs/framework/utils"
import Review from "./review"

/**
 * Uploaded buyer photo (up to 4 per review) stored through Medusa's File Module after EXIF stripping.
 */
const ReviewImage = model
  .define("review_image", {
    id: model.id({ prefix: "rimg" }).primaryKey(),
    review: model.belongsTo(() => Review, {
      mappedBy: "images",
    }),
    file_id: model.text(),
    url: model.text(),
    sort: model.number().default(0),
  })
  .indexes([
    {
      on: ["file_id"],
    },
  ])

export default ReviewImage
