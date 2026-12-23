import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import {
  dispatchHaldenEmail,
  resolveStorefrontBaseUrl,
} from "../integration/email-dispatcher"
import { INTEGRATION_MODULE } from "../integration"
import { sendResendEmail } from "../integration/resend-client"
import type IntegrationModuleService from "../integration/service"
import { renderHaldenEmailTemplate } from "../notification-resend/templates"

export type QuizResumeEmailInput = {
  response_id: string
  recipient_email: string
  resume_token: string
  expires_at: Date
}

export type QuizPlanEmailInput = {
  response_id: string
  recipient_email: string
  headline_summary: string
  items: Array<{
    sku?: string | null
    title?: string
    quantity?: number
    daily_timing?: string
    reasons?: string[]
  }>
}

export type QuizPlanEmailResult = {
  sent: boolean
  provider: "resend" | "mailpit" | "notification_module"
  recipient: string | null
  message_id: string | null
  plan_url: string
  skipped_reason?: string
  error?: string
}

export type QuizResumeEmailResult = {
  sent: boolean
  provider: "resend"
  recipient: string | null
  message_id: string | null
  resume_url: string
  expires_at: string
  attempts?: number
  skipped_reason?: string
  error?: string
}

export type QuizResendFetchLike = (
  input: string,
  init?: RequestInit
) => Promise<Response>

/**
 * Builds the expiring save-and-resume URL pointing at the storefront quiz route.
 */
export function buildQuizResumeUrl(rawToken: string): string {
  const storefrontUrl = (
    process.env.STOREFRONT_URL ??
    process.env.STORE_CORS?.split(",")[0] ??
    "http://localhost:8000"
  )
    .trim()
    .replace(/\/+$/, "")

  return `${storefrontUrl}/quiz?resume=${encodeURIComponent(rawToken)}`
}

/**
 * Resolves the safe email target recipient (honoring RESEND_TEST_OVERRIDE_TO for staging).
 */
function resolveSafeRecipient(email: string | null | undefined): string | null {
  const override = (process.env.RESEND_TEST_OVERRIDE_TO ?? "").trim()
  if (override) {
    return override
  }
  const clean = (email ?? "").trim()
  return clean.length > 0 ? clean : null
}

/**
 * Persists a quiz resume email outcome to IntegrationLog without logging or storing any quiz answers.
 */
async function logQuizResumeEmailOutcome(
  container: MedusaContainer,
  input: QuizResumeEmailInput,
  result: QuizResumeEmailResult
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
      operation: "quiz.save_and_resume_email",
      entity_type: "quiz_response",
      entity_id: input.response_id,
      status: result.sent
        ? "success"
        : result.skipped_reason
        ? "skipped"
        : "failed",
      attempts: result.attempts ?? 1,
      error_message: result.error ?? result.skipped_reason ?? null,
      payload: {
        recipient: result.recipient,
        expires_at: result.expires_at,
        message_id: result.message_id,
      },
      synced_at: new Date(),
    })
  } catch {
    // Non-fatal: integration logging failure must never break quiz save-and-resume
  }
}

/**
 * Emails an expiring save-and-resume quiz link via Resend (without exposing any quiz answers
 * in logs or email bodies), skipping cleanly when RESEND_API_KEY is unset locally.
 */
export async function sendQuizResumeEmail(
  container: MedusaContainer,
  input: QuizResumeEmailInput,
  opts: {
    fetchImpl?: QuizResendFetchLike
    apiKey?: string
    timeoutMs?: number
    maxAttempts?: number
    baseDelayMs?: number
    sleepFn?: (ms: number) => Promise<void>
  } = {}
): Promise<QuizResumeEmailResult> {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const resumeUrl = buildQuizResumeUrl(input.resume_token)
  const recipient = resolveSafeRecipient(input.recipient_email)
  const expiresIso = input.expires_at.toISOString()

  if (!recipient) {
    const skipped: QuizResumeEmailResult = {
      sent: false,
      provider: "resend",
      recipient: null,
      message_id: null,
      resume_url: resumeUrl,
      expires_at: expiresIso,
      attempts: 0,
      skipped_reason: "Recipient email address is missing.",
    }
    await logQuizResumeEmailOutcome(container, input, skipped)
    return skipped
  }

  const rendered = renderHaldenEmailTemplate("quiz-resume", {
    resume_url: resumeUrl,
    expires_at: expiresIso,
  })

  // Route via Medusa Notification Module (Resend + Mailpit) unless an explicit test transport was injected
  if (!opts.fetchImpl && !opts.apiKey) {
    const dispatched = await dispatchHaldenEmail(container, {
      to: recipient,
      template: "quiz-resume",
      operation: "quiz.save_and_resume_email",
      entity_type: "quiz_response",
      entity_id: input.response_id,
      data: {
        resume_url: resumeUrl,
        expires_at: expiresIso,
      },
    })
    return {
      sent: dispatched.sent,
      provider: "resend",
      recipient: dispatched.recipient,
      message_id: dispatched.notification_id,
      resume_url: resumeUrl,
      expires_at: expiresIso,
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
      text: rendered.text,
      html: rendered.html,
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
    const skipped: QuizResumeEmailResult = {
      sent: false,
      provider: "resend",
      recipient,
      message_id: null,
      resume_url: resumeUrl,
      expires_at: expiresIso,
      attempts: 0,
      skipped_reason:
        "RESEND_API_KEY is not configured; quiz save-and-resume email skipped in local mode.",
    }
    logger.info(
      `[Resend skipped] Quiz resume link prepared for response ${input.response_id} (expires ${expiresIso}).`
    )
    await logQuizResumeEmailOutcome(container, input, skipped)
    return skipped
  }

  if (!resendOutcome.sent) {
    const failed: QuizResumeEmailResult = {
      sent: false,
      provider: "resend",
      recipient,
      message_id: null,
      resume_url: resumeUrl,
      expires_at: expiresIso,
      attempts: resendOutcome.attempts,
      error: resendOutcome.error ?? "Resend delivery failed",
    }
    logger.warn(
      `[Resend error] Failed sending quiz resume link for ${input.response_id}: ${failed.error}`
    )
    await logQuizResumeEmailOutcome(container, input, failed)
    return failed
  }

  const result: QuizResumeEmailResult = {
    sent: true,
    provider: "resend",
    recipient,
    message_id: resendOutcome.message_id,
    resume_url: resumeUrl,
    expires_at: expiresIso,
    attempts: resendOutcome.attempts,
  }
  await logQuizResumeEmailOutcome(container, input, result)
  return result
}

/**
 * Emails a customer their personalized supplement plan (regimen summary, recommended
 * daily timing items, and link to results) without exposing raw quiz answers.
 */
export async function sendQuizPlanEmail(
  container: MedusaContainer,
  input: QuizPlanEmailInput,
  opts: {
    fetchImpl?: QuizResendFetchLike
    apiKey?: string
  } = {}
): Promise<QuizPlanEmailResult> {
  const storefrontUrl = resolveStorefrontBaseUrl()
  const planUrl = `${storefrontUrl}/quiz/results?response_id=${encodeURIComponent(
    input.response_id
  )}`
  const recipient = resolveSafeRecipient(input.recipient_email)

  if (!recipient) {
    return {
      sent: false,
      provider: "resend",
      recipient: null,
      message_id: null,
      plan_url: planUrl,
      skipped_reason: "Recipient email address is missing.",
    }
  }

  const dispatched = await dispatchHaldenEmail(container, {
    to: recipient,
    template: "quiz-plan",
    operation: "quiz.plan_email",
    entity_type: "quiz_response",
    entity_id: input.response_id,
    data: {
      response_id: input.response_id,
      headline_summary: input.headline_summary,
      items: input.items,
      plan_url: planUrl,
    },
    apiKey: opts.apiKey,
    fetchImpl: opts.fetchImpl,
  })

  return {
    sent: dispatched.sent,
    provider: dispatched.provider,
    recipient: dispatched.recipient,
    message_id: dispatched.notification_id,
    plan_url: planUrl,
    ...(dispatched.skipped_reason
      ? { skipped_reason: dispatched.skipped_reason }
      : {}),
    ...(dispatched.error ? { error: dispatched.error } : {}),
  }
}
