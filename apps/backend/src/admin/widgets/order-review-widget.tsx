import { defineWidgetConfig } from "@medusajs/admin-sdk"
import type { AdminOrder, DetailWidgetProps } from "@medusajs/framework/types"
import { Badge, Button, Container, Heading, Text, toast } from "@medusajs/ui"
import { useCallback, useEffect, useState } from "react"
import {
  adminReviewFetch,
  type AdminOrderReviewStatus,
} from "../_lib/reviews-api"

const STATUS_LABELS: Record<
  AdminOrderReviewStatus["status"],
  { label: string; color: "grey" | "blue" | "orange" | "green" }
> = {
  not_sent: { label: "Not sent", color: "grey" },
  sent: { label: "Sent", color: "blue" },
  reminder_sent: { label: "Reminder sent", color: "orange" },
  completed: { label: "Completed", color: "green" },
}

/**
 * Order detail widget displaying post-delivery review request email status
 * and an action button to send or resend the tokenized review link.
 */
const OrderReviewWidget = ({ data }: DetailWidgetProps<AdminOrder>) => {
  const [statusData, setStatusData] = useState<AdminOrderReviewStatus | null>(
    null
  )
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)

  /**
   * Loads the review request tracking record for this order.
   */
  const loadStatus = useCallback(async () => {
    setLoading(true)
    try {
      const payload = await adminReviewFetch<AdminOrderReviewStatus>(
        `/admin/orders/${encodeURIComponent(data.id)}/review-request`
      )
      setStatusData(payload)
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Failed to load order review request status"
      )
    } finally {
      setLoading(false)
    }
  }, [data.id])

  useEffect(() => {
    void loadStatus()
  }, [loadStatus])

  /**
   * Triggers `send-review-request` workflow for this order from Medusa Admin.
   */
  const sendRequest = async () => {
    setSending(true)
    try {
      const result = await adminReviewFetch<{
        sent: boolean
        skipped_reason?: string
        error?: string
      }>(`/admin/orders/${encodeURIComponent(data.id)}/review-request`, {
        method: "POST",
        body: JSON.stringify({
          reminder: statusData?.status === "sent",
        }),
      })

      if (result.sent) {
        toast.success("Review request email sent.")
      } else {
        toast.info(
          result.skipped_reason ??
            result.error ??
            "Review request recorded (email delivery skipped locally)."
        )
      }
      await loadStatus()
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to send review request"
      )
    } finally {
      setSending(false)
    }
  }

  const badgeSpec = statusData
    ? STATUS_LABELS[statusData.status]
    : STATUS_LABELS.not_sent

  return (
    <Container className="p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Heading level="h2">Verified Buyer Review</Heading>
            <Badge color={badgeSpec.color}>{badgeSpec.label}</Badge>
          </div>
          {loading ? (
            <Text size="small" className="text-ui-fg-subtle mt-1">
              Loading status...
            </Text>
          ) : (
            <Text size="small" className="text-ui-fg-subtle mt-1">
              {statusData?.submitted_reviews_count ?? 0} product review(s)
              submitted
              {statusData?.review_request?.sent_at
                ? ` · Initial sent ${new Date(
                    statusData.review_request.sent_at
                  ).toLocaleDateString()}`
                : ""}
              {statusData?.review_request?.reminder_sent_at
                ? ` · Reminder sent ${new Date(
                    statusData.review_request.reminder_sent_at
                  ).toLocaleDateString()}`
                : ""}
            </Text>
          )}
        </div>

        <Button
          size="small"
          variant="secondary"
          disabled={sending || statusData?.status === "completed"}
          onClick={() => void sendRequest()}
        >
          {sending
            ? "Sending..."
            : statusData?.status === "not_sent"
              ? "Send review request"
              : "Resend review request"}
        </Button>
      </div>
    </Container>
  )
}

export const config = defineWidgetConfig({
  zone: "order.details.after",
})

export default OrderReviewWidget
