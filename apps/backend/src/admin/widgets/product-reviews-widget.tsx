import { defineWidgetConfig } from "@medusajs/admin-sdk"
import type { AdminProduct, DetailWidgetProps } from "@medusajs/framework/types"
import { Badge, Container, Heading, Text, toast } from "@medusajs/ui"
import { useEffect, useState } from "react"
import {
  adminReviewFetch,
  type AdminReviewRecord,
} from "../_lib/reviews-api"

/**
 * Product detail widget showing live average rating, total review count, and the
 * latest 5 reviews with a deep link to the filtered Admin Reviews page.
 */
const ProductReviewsWidget = ({ data }: DetailWidgetProps<AdminProduct>) => {
  const [reviews, setReviews] = useState<AdminReviewRecord[]>([])
  const [count, setCount] = useState(0)
  const [avgRating, setAvgRating] = useState(0)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    const load = async () => {
      setLoading(true)
      try {
        const res = await adminReviewFetch<{
          reviews: AdminReviewRecord[]
          count: number
        }>(`/admin/reviews?product_id=${encodeURIComponent(data.id)}&limit=50`)
        if (!active) {
          return
        }
        const published = (res.reviews ?? []).filter(
          (r) => r.status === "published"
        )
        const sum = published.reduce((acc, r) => acc + r.rating, 0)
        setAvgRating(
          published.length > 0
            ? Math.round((sum / published.length) * 10) / 10
            : 0
        )
        setCount(res.count ?? 0)
        setReviews((res.reviews ?? []).slice(0, 5))
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Failed to load product reviews"
        )
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [data.id])

  return (
    <Container className="p-6">
      <div className="mb-4 flex items-center justify-between gap-4">
        <div>
          <Heading level="h2">Verified Reviews</Heading>
          <Text size="small" className="text-ui-fg-subtle mt-1">
            Average {avgRating.toFixed(1)} / 5 across {count} review(s)
          </Text>
        </div>
        <a
          href={`/app/reviews?product_id=${encodeURIComponent(data.id)}`}
          className="text-ui-fg-interactive text-sm font-medium underline"
        >
          Manage in Reviews
        </a>
      </div>

      {loading ? (
        <Text size="small" className="text-ui-fg-subtle">
          Loading latest reviews...
        </Text>
      ) : reviews.length === 0 ? (
        <Text size="small" className="text-ui-fg-subtle">
          No reviews yet for this product.
        </Text>
      ) : (
        <div className="flex flex-col gap-3">
          {reviews.map((rev) => (
            <div key={rev.id} className="rounded border p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge color="green">{rev.rating} ★</Badge>
                  <Text size="small" weight="plus">
                    {rev.title}
                  </Text>
                </div>
                <Badge color={rev.status === "published" ? "green" : "grey"}>
                  {rev.status}
                </Badge>
              </div>
              <Text size="small" className="text-ui-fg-subtle mt-1">
                {rev.body}
              </Text>
              <Text size="xsmall" className="text-ui-fg-muted mt-1">
                {rev.display_name} · {rev.source.toUpperCase()}
              </Text>
            </div>
          ))}
        </div>
      )}
    </Container>
  )
}

export const config = defineWidgetConfig({
  zone: "product.details.after",
})

export default ProductReviewsWidget
