import { PRODUCTS_DATA } from "./products"

export type ReviewFixture = {
  product_sku: string
  author_label: string
  rating: number
  title: string
  body: string
  reviewed_at: string
  is_demo_data: true
}

const CLINICAL_DOSE_TEMPLATES: Array<{
  rating: number
  title: string
  bodyTemplate: (productTitle: string, format: string, timing: string) => string
}> = [
  {
    rating: 5,
    title: "Clear dosing and zero proprietary blends",
    bodyTemplate: (productTitle, format) =>
      `Picked ${productTitle} because every milligram and excipient is printed clearly on the panel. The ${format.toLowerCase()} format fits easily into my daily routine.`,
  },
  {
    rating: 5,
    title: "Easy to stay consistent week after week",
    bodyTemplate: (productTitle, _format, timing) =>
      `Taking ${productTitle} during my ${timing.replace("-", " ")} routine has been straightforward and gentle on digestion over the past month.`,
  },
  {
    rating: 4,
    title: "Appreciate the batch certificate lookup",
    bodyTemplate: (productTitle) =>
      `Checked the batch code on my ${productTitle} pack before starting. Good to see measured potency numbers alongside the study-dose benchmark.`,
  },
  {
    rating: 5,
    title: "Clean label without unnecessary fillers",
    bodyTemplate: (productTitle, format) =>
      `No artificial dyes or mystery blends in ${productTitle}. The ${format.toLowerCase()} serving size matches the published study reference closely.`,
  },
  {
    rating: 4,
    title: "Thoughtful packaging and honest guidance",
    bodyTemplate: (productTitle) =>
      `${productTitle} arrived well sealed with clear timing notes and upper-limit reminders. Subtle, steady addition to baseline habits.`,
  },
  {
    rating: 5,
    title: "Well-tolerated daily staple",
    bodyTemplate: (productTitle, _format, timing) =>
      `Used ${productTitle} consistently (${timing.replace("-", " ")}) for six weeks alongside regular sleep and meals. Gentle and reliable quality.`,
  },
  {
    rating: 4,
    title: "Transparent form selection",
    bodyTemplate: (productTitle) =>
      `The explanation of why this specific ingredient form was chosen in ${productTitle} made comparing options much simpler.`,
  },
]

const UNDER_DOSED_TEMPLATES: Array<{
  rating: number
  title: string
  bodyTemplate: (productTitle: string) => string
}> = [
  {
    rating: 3,
    title: "Pleasant format, though per-serving dose is light",
    bodyTemplate: (productTitle) =>
      `${productTitle} is convenient to take, though the dose bar clearly notes the active amount sits below half the typical research dose.`,
  },
  {
    rating: 4,
    title: "Gentle entry point if you prefer a smaller serving",
    bodyTemplate: (productTitle) =>
      `Helpful that ${productTitle} flags the lower dose right on the formula table. Good mild option, though I may switch to a full study-dose capsule next.`,
  },
  {
    rating: 3,
    title: "Honest study-dose comparison helped set expectations",
    bodyTemplate: (productTitle) =>
      `Bought ${productTitle} for convenience. Appreciated the transparent comparison showing it delivers a lighter introductory amount per serving.`,
  },
  {
    rating: 4,
    title: "Easy to take daily",
    bodyTemplate: (productTitle) =>
      `Simple format and clean ingredient list on ${productTitle}, even with the modest active milligram level compared with standalone powders.`,
  },
]

/**
 * Generates 5-15 fictional demo reviews per product (~400 total) using strictly anonymized
 * buyer identifiers and structure/function routine observations.
 */
function buildReviewsData(): ReviewFixture[] {
  const reviews: ReviewFixture[] = []
  let globalCounter = 1001

  PRODUCTS_DATA.forEach((product, productIndex) => {
    const count = 5 + ((productIndex * 3) % 11) // Deterministic 5..15 reviews per SKU
    const isUnderDosedDemo = product.safety_tags.includes("under-dosed-demo")
    const templates = isUnderDosedDemo
      ? UNDER_DOSED_TEMPLATES
      : CLINICAL_DOSE_TEMPLATES

    for (let i = 0; i < count; i++) {
      const template = templates[(productIndex + i) % templates.length]
      const month = ((productIndex + i) % 10) + 1
      const day = ((productIndex * 2 + i * 3) % 26) + 1
      const reviewedAt = new Date(
        Date.UTC(2026, month - 1, day, 14, 15, 0)
      ).toISOString()

      reviews.push({
        product_sku: product.sku,
        author_label: `Verified Demo Buyer #${globalCounter++}`,
        rating: template.rating,
        title: template.title,
        body: template.bodyTemplate(
          product.title,
          product.format,
          product.daily_timing
        ),
        reviewed_at: reviewedAt,
        is_demo_data: true,
      })
    }
  })

  return reviews
}

export const REVIEWS_DATA: ReviewFixture[] = buildReviewsData()
