import { MedusaError } from "@medusajs/framework/utils"

export type SanityBackendConfig = {
  projectId: string
  dataset: string
  apiVersion: string
  writeToken: string
  studioUrl: string
}

export type SanityProductVariantSync = {
  _key: string
  medusaId: string
  title: string
  sku: string | null
}

export type SanityProductSyncPayload = {
  medusaId: string
  title: string
  handle: string
  thumbnail: string | null
  variants: SanityProductVariantSync[]
  lastSyncedAt: string
}

export type SanityFetchLike = (
  input: string,
  init?: RequestInit
) => Promise<Response>

export type RetryBackoffOptions = {
  maxAttempts?: number
  baseDelayMs?: number
  sleepFn?: (ms: number) => Promise<void>
}

export type RetryExecutionResult<T> = {
  value: T
  attempts: number
}

/**
 * Resolves Sanity credentials and Studio deep-link base URL strictly from environment
 * variables so each environment/developer can bind their own Sanity project.
 */
export function resolveSanityBackendConfig(): {
  configured: boolean
  projectId: string
  dataset: string
  apiVersion: string
  hasWriteToken: boolean
  writeToken: string
  studioUrl: string
} {
  const projectId = (
    process.env.SANITY_PROJECT_ID ??
    process.env.NEXT_PUBLIC_SANITY_PROJECT_ID ??
    ""
  ).trim()
  const dataset = (
    process.env.SANITY_DATASET ??
    process.env.NEXT_PUBLIC_SANITY_DATASET ??
    "production"
  ).trim()
  const apiVersion = (
    process.env.SANITY_API_VERSION ??
    process.env.NEXT_PUBLIC_SANITY_API_VERSION ??
    "2026-01-01"
  ).trim()
  const writeToken = (process.env.SANITY_API_WRITE_TOKEN ?? "").trim()
  const storefrontUrl = (
    process.env.STOREFRONT_URL ??
    process.env.STORE_CORS?.split(",")[0] ??
    "http://localhost:8000"
  )
    .trim()
    .replace(/\/+$/, "")
  const studioUrl = (
    process.env.SANITY_STUDIO_URL ?? `${storefrontUrl}/studio`
  )
    .trim()
    .replace(/\/+$/, "")

  return {
    configured: Boolean(projectId && writeToken),
    projectId,
    dataset,
    apiVersion,
    hasWriteToken: Boolean(writeToken),
    writeToken,
    studioUrl,
  }
}

/**
 * Builds the deterministic Sanity document ID used for one-way Medusa product sync.
 */
export function toSanityProductDocumentId(medusaProductId: string): string {
  return `product-${medusaProductId}`
}

/**
 * Builds the direct Sanity Studio URL opening a Medusa product's editorial document.
 */
export function buildSanityStudioDocumentUrl(
  studioUrl: string,
  medusaProductId: string
): string {
  const cleanBase = studioUrl.replace(/\/+$/, "")
  return `${cleanBase}/structure/product;${encodeURIComponent(
    toSanityProductDocumentId(medusaProductId)
  )}`
}

/**
 * Error class preserving HTTP retryability and attempt count for sync failure logs.
 */
export class SanitySyncError extends MedusaError {
  readonly statusCode?: number
  readonly retryable: boolean
  attempts: number

  constructor(
    message: string,
    opts: { statusCode?: number; retryable?: boolean; attempts?: number } = {}
  ) {
    super(MedusaError.Types.UNEXPECTED_STATE, message)
    this.statusCode = opts.statusCode
    this.retryable = opts.retryable ?? true
    this.attempts = opts.attempts ?? 1
  }
}

/**
 * Executes an async operation with exponential backoff retries on transient errors.
 */
export async function withExponentialBackoff<T>(
  operation: (attempt: number) => Promise<T>,
  options: RetryBackoffOptions = {}
): Promise<RetryExecutionResult<T>> {
  const maxAttempts = Math.max(1, options.maxAttempts ?? 4)
  const baseDelayMs = Math.max(0, options.baseDelayMs ?? 250)
  const sleep =
    options.sleepFn ??
    ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)))

  let lastError: unknown

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const value = await operation(attempt)
      return { value, attempts: attempt }
    } catch (err) {
      lastError = err
      const isRetryable =
        err instanceof SanitySyncError ? err.retryable : true

      if (!isRetryable || attempt >= maxAttempts) {
        if (err instanceof SanitySyncError) {
          err.attempts = attempt
          throw err
        }
        throw new SanitySyncError(
          err instanceof Error ? err.message : String(err),
          { attempts: attempt, retryable: isRetryable }
        )
      }

      const delayMs = baseDelayMs * Math.pow(2, attempt - 1)
      if (delayMs > 0) {
        await sleep(delayMs)
      }
    }
  }

  throw lastError
}

export const DEFAULT_SANITY_TIMEOUT_MS = 5000

/**
 * Typed Sanity Content Lake mutation client supporting atomic non-destructive product upserts.
 */
export class SanityMutationClient {
  private readonly projectId: string
  private readonly dataset: string
  private readonly apiVersion: string
  private readonly writeToken: string
  private readonly fetchImpl: SanityFetchLike
  private readonly timeoutMs: number

  constructor(opts: {
    projectId: string
    dataset: string
    apiVersion?: string
    writeToken: string
    fetchImpl?: SanityFetchLike
    timeoutMs?: number
  }) {
    this.projectId = opts.projectId
    this.dataset = opts.dataset
    this.apiVersion = opts.apiVersion ?? "2026-01-01"
    this.writeToken = opts.writeToken
    this.fetchImpl = opts.fetchImpl ?? ((input, init) => fetch(input, init))
    this.timeoutMs = opts.timeoutMs ?? DEFAULT_SANITY_TIMEOUT_MS
  }

  /**
   * Sends a batch of atomic mutations to the Sanity HTTP Mutations API with timeout protection.
   */
  async mutate(mutations: Array<Record<string, unknown>>): Promise<unknown> {
    if (mutations.length === 0) {
      return { results: [] }
    }

    const url = `https://${this.projectId}.api.sanity.io/v${this.apiVersion}/data/mutate/${encodeURIComponent(
      this.dataset
    )}`

    let res: Response
    try {
      res = await this.fetchImpl(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.writeToken}`,
        },
        body: JSON.stringify({ mutations }),
        signal: AbortSignal.timeout(this.timeoutMs),
      })
    } catch (networkErr) {
      throw new SanitySyncError(
        `Sanity network error: ${
          networkErr instanceof Error ? networkErr.message : String(networkErr)
        }`,
        { retryable: true }
      )
    }

    const text = await res.text()
    if (!res.ok) {
      const retryable = res.status === 429 || res.status >= 500
      throw new SanitySyncError(
        `Sanity mutation HTTP ${res.status}: ${text.slice(0, 300)}`,
        {
          statusCode: res.status,
          retryable,
        }
      )
    }

    return text ? JSON.parse(text) : {}
  }

  /**
   * Upserts Medusa-owned read-only fields while preserving editor-authored fields
   * via atomic `createIfNotExists` + `patch.set`.
   */
  async upsertProduct(product: SanityProductSyncPayload): Promise<unknown> {
    const docId = toSanityProductDocumentId(product.medusaId)
    return this.mutate([
      {
        createIfNotExists: {
          _id: docId,
          _type: "product",
          medusaId: product.medusaId,
          title: product.title,
          handle: product.handle,
          thumbnail: product.thumbnail,
          variants: product.variants,
          lastSyncedAt: product.lastSyncedAt,
        },
      },
      {
        patch: {
          id: docId,
          set: {
            medusaId: product.medusaId,
            title: product.title,
            handle: product.handle,
            thumbnail: product.thumbnail,
            variants: product.variants,
            lastSyncedAt: product.lastSyncedAt,
          },
        },
      },
    ])
  }

  /**
   * Removes the synced product document from Sanity when deleted or unpublished in Medusa.
   */
  async deleteProduct(medusaProductId: string): Promise<unknown> {
    return this.mutate([
      {
        delete: {
          id: toSanityProductDocumentId(medusaProductId),
        },
      },
    ])
  }
}

/**
 * Instantiates a SanityMutationClient from environment variables when fully configured.
 */
export function createSanityMutationClientFromEnv(): SanityMutationClient | null {
  const cfg = resolveSanityBackendConfig()
  if (!cfg.configured) {
    return null
  }
  return new SanityMutationClient({
    projectId: cfg.projectId,
    dataset: cfg.dataset,
    apiVersion: cfg.apiVersion,
    writeToken: cfg.writeToken,
  })
}
