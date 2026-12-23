import { MedusaError } from "@medusajs/framework/utils"

export type AdapterFetchLike = (
  input: string,
  init?: RequestInit
) => Promise<Response>

export type AdapterResiliencePolicy = {
  provider: string
  timeoutMs: number
  maxAttempts: number
  baseDelayMs: number
  maxDelayMs?: number
  allowStatusCodes?: number[]
  retryOnStatuses?: number[]
  sleepFn?: (ms: number) => Promise<void>
}

export type ResilientCallOutcome<T> = {
  value: T
  attempts: number
  durationMs: number
}

/**
 * Typed HTTP/network error carrying retryability, timeout status, and attempt count.
 */
export class AdapterResilienceError extends MedusaError {
  readonly provider: string
  readonly statusCode?: number
  readonly retryable: boolean
  readonly timedOut: boolean
  attempts: number

  constructor(
    provider: string,
    message: string,
    opts: {
      statusCode?: number
      retryable?: boolean
      timedOut?: boolean
      attempts?: number
      errorType?: string
    } = {}
  ) {
    super(opts.errorType ?? MedusaError.Types.UNEXPECTED_STATE, message)
    this.provider = provider
    this.statusCode = opts.statusCode
    this.retryable = opts.retryable ?? true
    this.timedOut = opts.timedOut ?? false
    this.attempts = opts.attempts ?? 1
  }
}

/**
 * Checks whether an HTTP status code represents a transient failure eligible for retry.
 */
export function isTransientHttpStatus(
  status: number,
  extraRetryStatuses: number[] = []
): boolean {
  return status === 429 || status >= 500 || extraRetryStatuses.includes(status)
}

/**
 * Checks whether an error object represents an Abort/Timeout failure or transient network error.
 */
function isTimeoutError(err: unknown): boolean {
  if (!(err instanceof Error)) {
    return false
  }
  return (
    err.name === "TimeoutError" ||
    err.name === "AbortError" ||
    /timed?\s*out|aborted/i.test(err.message)
  )
}

/**
 * Executes an async adapter operation with bounded exponential backoff retries on
 * transient network errors, timeouts, and 429/5xx HTTP errors.
 */
export async function withRetriesAndBackoff<T>(
  operation: (attempt: number) => Promise<T>,
  policy: Omit<AdapterResiliencePolicy, "timeoutMs" | "allowStatusCodes">
): Promise<ResilientCallOutcome<T>> {
  const maxAttempts = Math.max(1, policy.maxAttempts)
  const baseDelayMs = Math.max(0, policy.baseDelayMs)
  const maxDelayMs = Math.max(baseDelayMs, policy.maxDelayMs ?? 4000)
  const sleep =
    policy.sleepFn ??
    ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)))

  const startedAt = Date.now()
  let lastError: unknown

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const value = await operation(attempt)
      return {
        value,
        attempts: attempt,
        durationMs: Date.now() - startedAt,
      }
    } catch (err) {
      lastError = err
      const retryable =
        err instanceof AdapterResilienceError ? err.retryable : true

      if (!retryable || attempt >= maxAttempts) {
        if (err instanceof AdapterResilienceError) {
          err.attempts = attempt
          throw err
        }
        throw new AdapterResilienceError(
          policy.provider,
          err instanceof Error ? err.message : String(err),
          {
            retryable,
            timedOut: isTimeoutError(err),
            attempts: attempt,
          }
        )
      }

      const expDelay = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt - 1))
      if (expDelay > 0) {
        await sleep(expDelay)
      }
    }
  }

  throw lastError
}

/**
 * Executes an HTTP fetch request wrapped with a per-attempt AbortSignal timeout and
 * exponential backoff retries across transient HTTP/network failures.
 */
export async function executeResilientFetch(
  fetchImpl: AdapterFetchLike,
  url: string,
  init: RequestInit,
  policy: AdapterResiliencePolicy
): Promise<ResilientCallOutcome<{ status: number; text: string; ok: boolean }>> {
  const allowStatuses = new Set(policy.allowStatusCodes ?? [])

  return withRetriesAndBackoff(
    async () => {
      const controller = new AbortController()
      let timer: ReturnType<typeof setTimeout> | undefined

      const timeoutPromise = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          const timeoutErr = new AdapterResilienceError(
            policy.provider,
            `[${policy.provider}] Request timed out after ${policy.timeoutMs}ms`,
            { retryable: true, timedOut: true }
          )
          controller.abort(timeoutErr)
          reject(timeoutErr)
        }, Math.max(50, policy.timeoutMs))
      })

      let response: Response
      try {
        response = await Promise.race([
          fetchImpl(url, {
            ...init,
            signal: init.signal ?? controller.signal,
          }),
          timeoutPromise,
        ])
      } catch (err) {
        if (err instanceof AdapterResilienceError) {
          throw err
        }
        const timedOut = isTimeoutError(err)
        throw new AdapterResilienceError(
          policy.provider,
          timedOut
            ? `[${policy.provider}] Request timed out after ${policy.timeoutMs}ms`
            : `[${policy.provider}] Network error: ${
                err instanceof Error ? err.message : String(err)
              }`,
          {
            retryable: true,
            timedOut,
          }
        )
      } finally {
        if (timer) {
          clearTimeout(timer)
        }
      }

      const text = await response.text()

      if (!response.ok && !allowStatuses.has(response.status)) {
        const retryable = isTransientHttpStatus(
          response.status,
          policy.retryOnStatuses
        )
        throw new AdapterResilienceError(
          policy.provider,
          `[${policy.provider}] HTTP ${response.status}: ${text.slice(0, 300)}`,
          {
            statusCode: response.status,
            retryable,
            timedOut: response.status === 408 || response.status === 504,
          }
        )
      }

      return {
        status: response.status,
        text,
        ok: response.ok,
      }
    },
    {
      provider: policy.provider,
      maxAttempts: policy.maxAttempts,
      baseDelayMs: policy.baseDelayMs,
      maxDelayMs: policy.maxDelayMs,
      sleepFn: policy.sleepFn,
    }
  )
}
