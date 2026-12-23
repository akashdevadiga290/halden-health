import type {
  MedusaContainer,
  RemoteQueryFunction,
} from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { REVIEW_MODULE } from "../modules/review"
import type ReviewModuleService from "../modules/review/service"
import { resolveClockDate } from "../modules/subscription/clock"
import { executeSendReviewRequest } from "../workflows/review"

const DAY_MS = 24 * 60 * 60 * 1000
const DEFAULT_DELIVERED_DELAY_DAYS = Number(
  process.env.REVIEW_REQUEST_DELAY_DAYS ?? 14
)
const DEFAULT_SHIPPED_FALLBACK_DAYS = 21
const REMINDER_DELAY_DAYS = 7

export type RunReviewRequestJobSummary = {
  now: string
  scanned_orders: number
  initial_sent: number
  reminders_sent: number
  skipped: number
}

type OrderScanRow = {
  id: string
  status?: string | null
  canceled_at?: string | Date | null
  fulfillments?: Array<{
    delivered_at?: string | Date | null
    shipped_at?: string | Date | null
    canceled_at?: string | Date | null
  }> | null
}

/**
 * Daily review request scheduler (runs 10:00 store time):
 * 1) Sends initial review email 14 days after delivery (or 21 days after shipping if undated),
 *    respecting customer opt-out and the 180-day per-product repeat rule.
 * 2) Sends one reminder 7 days after the initial send when products remain unreviewed.
 */
export async function runReviewRequestsJob(
  container: MedusaContainer,
  options: { now?: Date | string | number } = {}
): Promise<RunReviewRequestJobSummary> {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER, {
    allowUnregistered: true,
  }) as { info?: (msg: string) => void; warn?: (msg: string) => void } | undefined
  const query = container.resolve<RemoteQueryFunction>(
    ContainerRegistrationKeys.QUERY
  )
  const reviewService = container.resolve<ReviewModuleService>(REVIEW_MODULE)

  const now = resolveClockDate(options.now)
  const deliveredCutoffMs =
    now.getTime() - DEFAULT_DELIVERED_DELAY_DAYS * DAY_MS
  const shippedCutoffMs =
    now.getTime() - DEFAULT_SHIPPED_FALLBACK_DAYS * DAY_MS
  const reminderCutoffMs = now.getTime() - REMINDER_DELAY_DAYS * DAY_MS

  let scannedOrders = 0
  let initialSent = 0
  let remindersSent = 0
  let skipped = 0

  const existingRequests = await reviewService.listReviewRequests(
    {},
    { take: 5000 }
  )
  const requestsByOrderId = new Map(
    existingRequests.map((req) => [req.order_id, req] as const)
  )

  const { data: orders } = await query.graph({
    entity: "order",
    fields: [
      "id",
      "status",
      "canceled_at",
      "fulfillments.delivered_at",
      "fulfillments.shipped_at",
      "fulfillments.canceled_at",
    ],
    filters: {},
  })

  for (const order of orders as OrderScanRow[]) {
    scannedOrders += 1
    if (order.status === "canceled" || order.canceled_at) {
      continue
    }
    if (requestsByOrderId.has(order.id)) {
      continue
    }

    const activeFulfillments = (order.fulfillments ?? []).filter(
      (f) => !f.canceled_at
    )
    const eligibleToSend = activeFulfillments.some((f) => {
      if (f.delivered_at) {
        return new Date(f.delivered_at).getTime() <= deliveredCutoffMs
      }
      if (f.shipped_at) {
        return new Date(f.shipped_at).getTime() <= shippedCutoffMs
      }
      return false
    })

    if (!eligibleToSend) {
      continue
    }

    try {
      const result = await executeSendReviewRequest(container, {
        order_id: order.id,
        reminder: false,
        now,
      })
      if (result.sent) {
        initialSent += 1
      } else {
        skipped += 1
      }
    } catch (err) {
      skipped += 1
      logger?.warn?.(
        `[ReviewRequestsJob] Failed initial send for ${order.id}: ${
          err instanceof Error ? err.message : String(err)
        }`
      )
    }
  }

  for (const reqRow of existingRequests) {
    if (
      reqRow.completed_at ||
      reqRow.reminder_sent_at ||
      !reqRow.sent_at ||
      new Date(reqRow.expires_at).getTime() <= now.getTime()
    ) {
      continue
    }

    if (new Date(reqRow.sent_at).getTime() > reminderCutoffMs) {
      continue
    }

    try {
      const result = await executeSendReviewRequest(container, {
        order_id: reqRow.order_id,
        reminder: true,
        now,
      })
      if (result.sent) {
        remindersSent += 1
      } else {
        skipped += 1
      }
    } catch (err) {
      skipped += 1
      logger?.warn?.(
        `[ReviewRequestsJob] Failed reminder send for ${reqRow.order_id}: ${
          err instanceof Error ? err.message : String(err)
        }`
      )
    }
  }

  return {
    now: now.toISOString(),
    scanned_orders: scannedOrders,
    initial_sent: initialSent,
    reminders_sent: remindersSent,
    skipped,
  }
}

/**
 * Scheduled daily job at 10:00 sending eligible post-delivery review requests and 7-day reminders.
 */
export default async function reviewRequestsJob(container: MedusaContainer) {
  return runReviewRequestsJob(container)
}

export const config = {
  name: "review-requests",
  schedule: "0 10 * * *",
}
