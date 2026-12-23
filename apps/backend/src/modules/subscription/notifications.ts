import type {
  MedusaContainer,
  RemoteQueryFunction,
} from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { INTEGRATION_MODULE } from "../integration"
import {
  dispatchHaldenEmail,
  resolveStorefrontBaseUrl,
} from "../integration/email-dispatcher"
import { sendResendEmail } from "../integration/resend-client"
import type IntegrationModuleService from "../integration/service"
import { renderHaldenEmailTemplate } from "../notification-resend/templates"

export type PaymentFailureEmailInput = {
  subscription_id: string
  customer_id: string
  customer_email: string | null | undefined
  status: "past_due" | "cancelled"
  retry_count: number
  next_retry_at: Date | null
  amount: number
  currency_code: string
  reason: string
}

export type PaymentFailureEmailResult = {
  sent: boolean
  provider: "resend"
  recipient: string | null
  message_id: string | null
  update_payment_url: string
  attempts?: number
  skipped_reason?: string
  error?: string
}

export type EmailSenderFn = (
  input: PaymentFailureEmailInput
) => Promise<PaymentFailureEmailResult>

export type ResendFetchLike = (
  input: string,
  init?: RequestInit
) => Promise<Response>

/**
 * Formats minor/major currency amounts cleanly for customer billing emails.
 */
function formatBillingAmount(amount: number, currencyCode: string): string {
  const upper = currencyCode.toUpperCase()
  return `${upper} ${amount.toFixed(2)}`
}

/**
 * Builds the account subscription payment-method update URL.
 */
export function buildUpdatePaymentMethodUrl(subscriptionId: string): string {
  const storefrontUrl = (
    process.env.STOREFRONT_URL ??
    process.env.STORE_CORS?.split(",")[0] ??
    "http://localhost:8000"
  )
    .trim()
    .replace(/\/+$/, "")

  return `${storefrontUrl}/account/subscriptions/${encodeURIComponent(
    subscriptionId
  )}?action=update-payment`
}

/**
 * Resolves the safe target recipient (supporting RESEND_TEST_OVERRIDE_TO so staging
 * never emails real external addresses).
 */
function resolveSafeRecipient(
  customerEmail: string | null | undefined
): string | null {
  const override = (process.env.RESEND_TEST_OVERRIDE_TO ?? "").trim()
  if (override) {
    return override
  }
  const clean = (customerEmail ?? "").trim()
  return clean.length > 0 ? clean : null
}

/**
 * Persists an email dispatch outcome in IntegrationLog when the integration module is available.
 */
async function logResendEmailOutcome(
  container: MedusaContainer,
  input: PaymentFailureEmailInput,
  res: PaymentFailureEmailResult
): Promise<void> {
  try {
    const integration = container.resolve<IntegrationModuleService>(
      INTEGRATION_MODULE,
      { allowUnregistered: true }
    )
    if (!integration) {
      return
    }
    await integration.createIntegrationLogs({
      provider: "resend",
      operation: "subscription.update_payment_email",
      entity_type: "subscription",
      entity_id: input.subscription_id,
      status: res.sent ? "success" : res.skipped_reason ? "skipped" : "failed",
      attempts: res.attempts ?? 1,
      error_message: res.error ?? res.skipped_reason ?? null,
      payload: {
        recipient: res.recipient,
        subscription_status: input.status,
        retry_count: input.retry_count,
        next_retry_at: input.next_retry_at?.toISOString() ?? null,
        update_payment_url: res.update_payment_url,
        message_id: res.message_id,
      },
      synced_at: new Date(),
    })
  } catch {
    // Non-fatal: logging failure must never disrupt renewal retry state transitions
  }
}

/**
 * Sends a payment-failure / update-payment-method email via Resend when RESEND_API_KEY
 * is configured, or logs a skipped record when running unconfigured locally.
 */
export async function sendSubscriptionPaymentFailedEmail(
  container: MedusaContainer,
  input: PaymentFailureEmailInput,
  opts: {
    fetchImpl?: ResendFetchLike
    apiKey?: string
    timeoutMs?: number
    maxAttempts?: number
    baseDelayMs?: number
    sleepFn?: (ms: number) => Promise<void>
  } = {}
): Promise<PaymentFailureEmailResult> {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const updateUrl = buildUpdatePaymentMethodUrl(input.subscription_id)
  const recipient = resolveSafeRecipient(input.customer_email)

  if (!recipient) {
    const skipped: PaymentFailureEmailResult = {
      sent: false,
      provider: "resend",
      recipient: null,
      message_id: null,
      update_payment_url: updateUrl,
      attempts: 0,
      skipped_reason: "Customer email address is missing.",
    }
    await logResendEmailOutcome(container, input, skipped)
    return skipped
  }

  const rendered = renderHaldenEmailTemplate("subscription-payment-failed", {
    subscription_id: input.subscription_id,
    status: input.status,
    amount: input.amount,
    currency_code: input.currency_code,
    reason: input.reason,
    next_retry_at: input.next_retry_at?.toUTCString() ?? null,
    update_payment_url: updateUrl,
  })

  if (!opts.fetchImpl && !opts.apiKey) {
    const dispatched = await dispatchHaldenEmail(container, {
      to: recipient,
      template: "subscription-payment-failed",
      operation: "subscription.update_payment_email",
      entity_type: "subscription",
      entity_id: input.subscription_id,
      data: {
        subscription_id: input.subscription_id,
        status: input.status,
        amount: input.amount,
        currency_code: input.currency_code,
        reason: input.reason,
        next_retry_at: input.next_retry_at?.toUTCString() ?? null,
        update_payment_url: updateUrl,
      },
    })
    return {
      sent: dispatched.sent,
      provider: "resend",
      recipient: dispatched.recipient,
      message_id: dispatched.notification_id,
      update_payment_url: updateUrl,
      attempts: 1,
      ...(dispatched.skipped_reason
        ? { skipped_reason: dispatched.skipped_reason }
        : {}),
      ...(dispatched.error ? { error: dispatched.error } : {}),
    }
  }

  const resendOutcome = await sendResendEmail(
    {
      to: [recipient],
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    },
    {
      apiKey: opts.apiKey,
      fetchImpl: opts.fetchImpl,
      timeoutMs: opts.timeoutMs,
      maxAttempts: opts.maxAttempts,
      baseDelayMs: opts.baseDelayMs,
      sleepFn: opts.sleepFn,
    }
  )

  if (resendOutcome.skipped_reason) {
    const skipped: PaymentFailureEmailResult = {
      sent: false,
      provider: "resend",
      recipient,
      message_id: null,
      update_payment_url: updateUrl,
      attempts: 0,
      skipped_reason:
        "RESEND_API_KEY is not configured; update-payment email skipped in local mode.",
    }
    logger.info(
      `[Resend skipped] Update-payment email prepared for ${recipient} (${input.subscription_id}): ${updateUrl}`
    )
    await logResendEmailOutcome(container, input, skipped)
    return skipped
  }

  if (!resendOutcome.sent) {
    const failed: PaymentFailureEmailResult = {
      sent: false,
      provider: "resend",
      recipient,
      message_id: null,
      update_payment_url: updateUrl,
      attempts: resendOutcome.attempts,
      error: resendOutcome.error ?? "Resend delivery failed",
    }
    logger.error(
      `Resend email failed for ${input.subscription_id}: ${failed.error}`
    )
    await logResendEmailOutcome(container, input, failed)
    return failed
  }

  const success: PaymentFailureEmailResult = {
    sent: true,
    provider: "resend",
    recipient,
    message_id: resendOutcome.message_id,
    update_payment_url: updateUrl,
    attempts: resendOutcome.attempts,
  }
  await logResendEmailOutcome(container, input, success)
  return success
}

export type RenewalReminderEmailInput = {
  subscription_id: string
  customer_id: string
  customer_email?: string | null
  next_renewal_at: Date
  amount: number
  currency_code: string
  items: Array<{
    title: string
    sku?: string | null
    quantity: number
  }>
}

export type SubscriptionLifecycleEmailInput = {
  event: "paused" | "resumed" | "cancelled"
  subscription_id: string
  customer_id: string
  customer_email?: string | null
  pause_until?: Date | string | null
  next_renewal_at?: Date | string | null
  reason?: string | null
}

/**
 * Resolves customer email via Query when callers did not pre-load customer email.
 */
async function lookupCustomerEmailForSubscription(
  container: MedusaContainer,
  customerId: string
): Promise<string | null> {
  try {
    const query = container.resolve<RemoteQueryFunction>(
      ContainerRegistrationKeys.QUERY,
      { allowUnregistered: true }
    )
    if (!query?.graph) {
      return null
    }
    const { data } = await query.graph({
      entity: "customer",
      fields: ["id", "email"],
      filters: { id: customerId },
    })
    return (data[0] as { email?: string } | undefined)?.email ?? null
  } catch {
    return null
  }
}

/**
 * Dispatches the 3-day upcoming renewal reminder email containing box contents and edit link.
 */
export async function sendSubscriptionRenewalReminderEmail(
  container: MedusaContainer,
  input: RenewalReminderEmailInput,
  opts: { fetchImpl?: ResendFetchLike; apiKey?: string } = {}
) {
  const email =
    input.customer_email ??
    (await lookupCustomerEmailForSubscription(container, input.customer_id))
  const recipient = resolveSafeRecipient(email)
  const storefrontUrl = resolveStorefrontBaseUrl()
  const editUrl = `${storefrontUrl}/account/subscriptions/${encodeURIComponent(
    input.subscription_id
  )}`

  if (!recipient) {
    return {
      sent: false,
      recipient: null,
      edit_url: editUrl,
      skipped_reason: "Customer email address is missing.",
    }
  }

  const res = await dispatchHaldenEmail(container, {
    to: recipient,
    template: "subscription-renewal-reminder",
    operation: "subscription.renewal_reminder_3d",
    entity_type: "subscription",
    entity_id: input.subscription_id,
    idempotency_key: `sub-reminder:${input.subscription_id}:${input.next_renewal_at.toISOString()}`,
    data: {
      subscription_id: input.subscription_id,
      next_renewal_at: input.next_renewal_at.toUTCString(),
      amount: input.amount,
      currency_code: input.currency_code,
      items: input.items,
      edit_url: editUrl,
    },
    apiKey: opts.apiKey,
    fetchImpl: opts.fetchImpl,
  })

  return {
    ...res,
    edit_url: editUrl,
  }
}

/**
 * Dispatches subscription lifecycle notifications for paused, resumed, or cancelled events.
 */
export async function sendSubscriptionLifecycleEmail(
  container: MedusaContainer,
  input: SubscriptionLifecycleEmailInput,
  opts: { fetchImpl?: ResendFetchLike; apiKey?: string } = {}
) {
  const email =
    input.customer_email ??
    (await lookupCustomerEmailForSubscription(container, input.customer_id))
  const recipient = resolveSafeRecipient(email)
  const storefrontUrl = resolveStorefrontBaseUrl()
  const manageUrl = `${storefrontUrl}/account/subscriptions/${encodeURIComponent(
    input.subscription_id
  )}`

  if (!recipient) {
    return {
      sent: false,
      recipient: null,
      manage_url: manageUrl,
      skipped_reason: "Customer email address is missing.",
    }
  }

  const templateMap = {
    paused: "subscription-paused",
    resumed: "subscription-resumed",
    cancelled: "subscription-cancelled",
  } as const

  const toDateText = (val: Date | string | null | undefined) => {
    if (!val) {
      return ""
    }
    const d = val instanceof Date ? val : new Date(val)
    return Number.isNaN(d.getTime()) ? String(val) : d.toUTCString()
  }

  const res = await dispatchHaldenEmail(container, {
    to: recipient,
    template: templateMap[input.event],
    operation: `subscription.${input.event}_email`,
    entity_type: "subscription",
    entity_id: input.subscription_id,
    data: {
      subscription_id: input.subscription_id,
      pause_until: toDateText(input.pause_until),
      next_renewal_at: toDateText(input.next_renewal_at),
      reason: input.reason ?? null,
      manage_url: manageUrl,
    },
    apiKey: opts.apiKey,
    fetchImpl: opts.fetchImpl,
  })

  return {
    ...res,
    manage_url: manageUrl,
  }
}
