import { asValue } from "@medusajs/framework/awilix"
import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { SUBSCRIPTION_MODULE } from "../modules/subscription"
import { resolveClockDate } from "../modules/subscription/clock"
import type { EmailSenderFn } from "../modules/subscription/notifications"
import type {
  OffSessionChargeInput,
  OffSessionChargeResult,
} from "../modules/subscription/providers"
import type SubscriptionModuleService from "../modules/subscription/service"
import {
  isSubscriptionDueForRenewal,
  type SubscriptionStatus,
} from "../modules/subscription/state-machine"
import {
  renewSubscriptionWorkflow,
  resumeSubscriptionWorkflow,
  SUBSCRIPTION_RENEWAL_HOOKS,
  type SubscriptionRenewalHooks,
} from "../workflows/subscription"

export const DEFAULT_RENEWAL_BATCH_SIZE = 25

export type RunSubscriptionRenewalOptions = {
  now?: Date | string | number
  batchSize?: number
  custom_charger?: (
    input: OffSessionChargeInput
  ) => Promise<OffSessionChargeResult>
  custom_email_sender?: EmailSenderFn
  custom_order_creator?: (input: Record<string, unknown>) => Promise<{ id: string }>
  custom_order_canceller?: (orderId: string) => Promise<void>
}

export type RunSubscriptionRenewalSummary = {
  now: string
  batches: number
  paused_resumed: number
  processed: number
  renewed: number
  failed: number
  skipped: number
}

/**
 * Yields control back to the Node event loop between renewal batches so
 * background processing never starves Store API requests.
 */
async function yieldToEventLoop(): Promise<void> {
  await new Promise<void>((resolve) => setImmediate(resolve))
}

/**
 * Processes due pause-resumes and subscription renewals in bounded, idempotent batches
 * using an optional virtual `now` clock for deterministic simulation tests.
 */
export async function runSubscriptionRenewalJob(
  container: MedusaContainer,
  options: RunSubscriptionRenewalOptions = {}
): Promise<RunSubscriptionRenewalSummary> {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const subscriptionService =
    container.resolve<SubscriptionModuleService>(SUBSCRIPTION_MODULE)
  const now = resolveClockDate(options.now)
  const batchSize = Math.max(1, options.batchSize ?? DEFAULT_RENEWAL_BATCH_SIZE)

  const hasCustomHooks = Boolean(
    options.custom_charger ||
      options.custom_email_sender ||
      options.custom_order_creator ||
      options.custom_order_canceller
  )
  const containerWithRegister = container as MedusaContainer & {
    register?: (registrations: Record<string, unknown>) => void
  }
  const previousHooks = hasCustomHooks
    ? ((container.resolve(SUBSCRIPTION_RENEWAL_HOOKS, {
        allowUnregistered: true,
      }) as SubscriptionRenewalHooks | null) ?? null)
    : null

  if (hasCustomHooks && typeof containerWithRegister.register === "function") {
    containerWithRegister.register({
      [SUBSCRIPTION_RENEWAL_HOOKS]: asValue<SubscriptionRenewalHooks>({
        charger: options.custom_charger,
        email_sender: options.custom_email_sender,
        order_creator: options.custom_order_creator,
        order_canceller: options.custom_order_canceller,
      }),
    })
  }

  let pausedResumed = 0
  let batches = 0
  let processed = 0
  let renewed = 0
  let failed = 0
  let skipped = 0

  try {

  // 1. Auto-resume paused subscriptions whose pause_until window has elapsed (in batches)
  const seenPausedIds = new Set<string>()
  while (true) {
    const pausedBatch = await subscriptionService.listSubscriptions(
      {
        status: "paused",
        pause_until: { $lte: now },
        ...(seenPausedIds.size > 0
          ? { id: { $nin: Array.from(seenPausedIds) } }
          : {}),
      },
      {
        take: batchSize,
        order: { pause_until: "ASC" },
      }
    )

    const unseenPaused = pausedBatch.filter((sub) => !seenPausedIds.has(sub.id))
    if (unseenPaused.length === 0) {
      break
    }

    for (const sub of unseenPaused) {
      seenPausedIds.add(sub.id)
      try {
        await resumeSubscriptionWorkflow(container).run({
          input: {
            subscription_id: sub.id,
            actor_type: "system",
            next_renewal_at: now,
            now,
          },
        })
        pausedResumed += 1
      } catch (err) {
        logger.error(
          `Failed auto-resume for subscription ${sub.id}: ${
            err instanceof Error ? err.message : String(err)
          }`
        )
      }
    }

    if (pausedBatch.length < batchSize) {
      break
    }
    await yieldToEventLoop()
  }

  // 2. Collect and process due active, skipped, and past_due subscriptions in bounded batches
  const seenRenewalIds = new Set<string>()
  while (true) {
    const candidates = await subscriptionService.listSubscriptions(
      {
        status: ["active", "skipped", "past_due"],
        next_renewal_at: { $lte: now },
        ...(seenRenewalIds.size > 0
          ? { id: { $nin: Array.from(seenRenewalIds) } }
          : {}),
      },
      {
        take: batchSize,
        order: { next_renewal_at: "ASC" },
      }
    )

    const unseenCandidates = candidates.filter(
      (sub) => !seenRenewalIds.has(sub.id)
    )
    if (unseenCandidates.length === 0) {
      break
    }

    batches += 1

    for (const sub of unseenCandidates) {
      seenRenewalIds.add(sub.id)

      if (
        !isSubscriptionDueForRenewal(
          {
            status: sub.status as SubscriptionStatus,
            next_renewal_at: sub.next_renewal_at,
            pause_until: sub.pause_until,
            prepaid_until: sub.prepaid_until,
          },
          now
        )
      ) {
        skipped += 1
        continue
      }

      processed += 1

      try {
        const { result } = await renewSubscriptionWorkflow(container).run({
          input: {
            subscription_id: sub.id,
            actor_type: "system",
            now,
            idempotent_skip_if_not_due: true,
          },
        })

        if (result.renewed) {
          renewed += 1
        } else if (result.already_processed) {
          skipped += 1
        } else {
          failed += 1
          logger.warn(
            `Subscription renewal deferred (${sub.id} -> ${result.status}): ${result.error}`
          )
        }
      } catch (err) {
        failed += 1
        const msg =
          err instanceof Error
            ? err.message
            : typeof err === "object" && err !== null && "message" in err
              ? String((err as { message: unknown }).message)
              : JSON.stringify(err)
        logger.error(`Error renewing subscription ${sub.id}: ${msg}`)
      }
    }

    if (candidates.length < batchSize) {
      break
    }
    await yieldToEventLoop()
  }

  return {
    now: now.toISOString(),
    batches,
    paused_resumed: pausedResumed,
    processed,
    renewed,
    failed,
    skipped,
  }
  } finally {
    if (
      hasCustomHooks &&
      typeof containerWithRegister.register === "function"
    ) {
      containerWithRegister.register({
        [SUBSCRIPTION_RENEWAL_HOOKS]: asValue(previousHooks),
      })
    }
  }
}

/**
 * Scheduled hourly Medusa job that runs bounded subscription renewals.
 */
export default async function renewSubscriptionsJob(
  container: MedusaContainer
) {
  return runSubscriptionRenewalJob(container)
}

export const config = {
  name: "renew-subscriptions",
  schedule: "0 * * * *",
}
