import {
  executeResilientFetch,
  type AdapterFetchLike,
} from "./resilience"

export const DEFAULT_RESEND_TIMEOUT_MS = 5000
export const DEFAULT_RESEND_MAX_ATTEMPTS = 3
export const DEFAULT_RESEND_BASE_DELAY_MS = 200

export type ResendSendParams = {
  to: string[]
  subject: string
  text: string
  html: string
  from?: string
}

export type ResendSendOutcome = {
  sent: boolean
  message_id: string | null
  attempts: number
  skipped_reason?: string
  error?: string
}

/**
 * Dispatches a transactional email through Resend REST API `/emails` with bounded
 * timeout and exponential backoff retries, returning a non-throwing structured outcome.
 */
export async function sendResendEmail(
  params: ResendSendParams,
  opts: {
    apiKey?: string
    timeoutMs?: number
    maxAttempts?: number
    baseDelayMs?: number
    sleepFn?: (ms: number) => Promise<void>
    fetchImpl?: AdapterFetchLike
  } = {}
): Promise<ResendSendOutcome> {
  const apiKey = (opts.apiKey ?? process.env.RESEND_API_KEY ?? "").trim()
  if (!apiKey) {
    return {
      sent: false,
      message_id: null,
      attempts: 0,
      skipped_reason: "RESEND_API_KEY is not configured.",
    }
  }

  const fromAddress = (
    params.from ??
    process.env.EMAIL_FROM ??
    "Halden Health <no-reply@haldenhealth.local>"
  ).trim()
  const fetchImpl = opts.fetchImpl ?? ((url, init) => fetch(url, init))

  try {
    const res = await executeResilientFetch(
      fetchImpl,
      "https://api.resend.com/emails",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          from: fromAddress,
          to: params.to,
          subject: params.subject,
          text: params.text,
          html: params.html,
        }),
      },
      {
        provider: "resend",
        timeoutMs: opts.timeoutMs ?? DEFAULT_RESEND_TIMEOUT_MS,
        maxAttempts: opts.maxAttempts ?? DEFAULT_RESEND_MAX_ATTEMPTS,
        baseDelayMs: opts.baseDelayMs ?? DEFAULT_RESEND_BASE_DELAY_MS,
        sleepFn: opts.sleepFn,
      }
    )

    const parsed = res.value.text
      ? (JSON.parse(res.value.text) as { id?: string; message?: string })
      : {}

    return {
      sent: true,
      message_id: parsed.id ?? null,
      attempts: res.attempts,
    }
  } catch (err) {
    const attempts =
      err && typeof err === "object" && "attempts" in err
        ? Number((err as { attempts?: unknown }).attempts) || 1
        : opts.maxAttempts ?? DEFAULT_RESEND_MAX_ATTEMPTS
    return {
      sent: false,
      message_id: null,
      attempts,
      error: err instanceof Error ? err.message : String(err),
    }
  }
}
