import type {
  MedusaContainer,
  RemoteQueryFunction,
} from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { SUBSCRIPTION_MODULE } from "../modules/subscription"
import { resolveClockDate } from "../modules/subscription/clock"
import { sendSubscriptionRenewalReminderEmail } from "../modules/subscription/notifications"
import type SubscriptionModuleService from "../modules/subscription/service"

const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000
export const DEFAULT_REMINDER_BATCH_SIZE = 25

export type RunRenewalReminderJobSummary = {
  now: string
  scanned: number
  sent: number
  skipped: number
}

/**
 * Scans active/skipped subscriptions renewing within the next 3 days (72 hours),
 * sends the branded reminder email with box contents and edit link once per renewal cycle,
 * and records `renewal_reminder_sent` SubscriptionEvents.
 */
export async function runSubscriptionRenewalReminderJob(
  container: MedusaContainer,
  options: { now?: Date | string | number; batchSize?: number } = {}
): Promise<RunRenewalReminderJobSummary> {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const subscriptionService =
    container.resolve<SubscriptionModuleService>(SUBSCRIPTION_MODULE)
  const query = container.resolve<RemoteQueryFunction>(
    ContainerRegistrationKeys.QUERY,
    { allowUnregistered: true }
  )

  const now = resolveClockDate(options.now)
  const windowEnd = new Date(now.getTime() + THREE_DAYS_MS)
  const batchSize = Math.max(1, options.batchSize ?? DEFAULT_REMINDER_BATCH_SIZE)

  let scanned = 0
  let sent = 0
  let skipped = 0
  const seenIds = new Set<string>()

  while (true) {
    const batch = await subscriptionService.listSubscriptions(
      {
        status: ["active", "skipped"],
        next_renewal_at: { $gt: now, $lte: windowEnd },
        ...(seenIds.size > 0
          ? { id: { $nin: Array.from(seenIds) } }
          : {}),
      },
      {
        relations: ["items"],
        take: batchSize,
        order: { next_renewal_at: "ASC" },
      }
    )

    const unseen = batch.filter((s) => !seenIds.has(s.id))
    if (unseen.length === 0) {
      break
    }

    for (const sub of unseen) {
      seenIds.add(sub.id)
      scanned += 1

      if (sub.prepaid_until && new Date(sub.prepaid_until).getTime() > now.getTime()) {
        skipped += 1
        continue
      }

      const renewalDate = new Date(sub.next_renewal_at)
      const renewalIso = renewalDate.toISOString()
      const meta = (sub.metadata as Record<string, unknown> | null) ?? {}
      if (meta.last_reminder_for_renewal_at === renewalIso) {
        skipped += 1
        continue
      }

      let customerEmail =
        typeof meta.customer_email === "string" ? meta.customer_email : null
      if (!customerEmail && query?.graph) {
        try {
          const { data } = await query.graph({
            entity: "customer",
            fields: ["id", "email"],
            filters: { id: sub.customer_id },
          })
          customerEmail =
            (data[0] as { email?: string } | undefined)?.email ?? null
        } catch {
          customerEmail = null
        }
      }

      const items = (sub.items ?? []).map((item) => ({
        title: item.title,
        sku: item.sku ?? null,
        quantity: Math.max(1, Number(item.quantity ?? 1)),
        unit_price: Number(
          (item.price_rule as { unit_price?: unknown } | null)?.unit_price ?? 0
        ),
      }))
      const estimatedTotal = items.reduce(
        (sum, item) => sum + item.unit_price * item.quantity,
        0
      )

      const outcome = await sendSubscriptionRenewalReminderEmail(container, {
        subscription_id: sub.id,
        customer_id: sub.customer_id,
        customer_email: customerEmail,
        next_renewal_at: renewalDate,
        amount: estimatedTotal,
        currency_code: sub.currency_code,
        items: items.map(({ title, sku, quantity }) => ({
          title,
          sku,
          quantity,
        })),
      })

      await subscriptionService.updateSubscriptions({
        id: sub.id,
        metadata: {
          ...meta,
          last_reminder_for_renewal_at: renewalIso,
          last_reminder_sent_at: now.toISOString(),
        },
      })

      await subscriptionService.createSubscriptionEvents({
        subscription_id: sub.id,
        event_type: "renewal_reminder_sent",
        actor_type: "system",
        actor_id: null,
        occurred_at: now,
        payload: {
          next_renewal_at: renewalIso,
          sent: outcome.sent,
          skipped_reason: outcome.skipped_reason ?? null,
        },
      })

      if (outcome.sent) {
        sent += 1
      } else {
        skipped += 1
        logger.info(
          `[RenewalReminder] Reminder processed for ${sub.id} (${
            outcome.skipped_reason ?? "queued locally"
          }).`
        )
      }
    }

    if (batch.length < batchSize) {
      break
    }
  }

  return {
    now: now.toISOString(),
    scanned,
    sent,
    skipped,
  }
}

/**
 * Daily scheduled Medusa job sending 3-day upcoming subscription renewal reminders.
 */
export default async function subscriptionRenewalRemindersJob(
  container: MedusaContainer
) {
  return runSubscriptionRenewalReminderJob(container)
}

export const config = {
  name: "subscription-renewal-reminders",
  schedule: "0 9 * * *",
}
