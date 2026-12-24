import { MedusaError } from "@medusajs/framework/utils"
import { executeResilientFetch } from "../integration/resilience"
import type { MeiliIndexNames } from "./types"

export const DEFAULT_MEILISEARCH_TIMEOUT_MS = 4000
export const DEFAULT_MEILISEARCH_MAX_ATTEMPTS = 3
export const DEFAULT_MEILISEARCH_BASE_DELAY_MS = 150

export type MeilisearchConfig = {
  host: string
  apiKey: string
  indexNames: MeiliIndexNames
}

export type MeilisearchTaskEnqueueResponse = {
  taskUid: number
  indexUid?: string
  status: string
  type: string
}

export type MeilisearchSearchParams = {
  q: string
  filter?: string | string[]
  sort?: string[]
  limit?: number
  offset?: number
}

export type MeilisearchSearchResponse<T> = {
  hits: T[]
  query: string
  processingTimeMs: number
  limit: number
  offset: number
  estimatedTotalHits: number
}

export type MeilisearchMultiSearchQuery = {
  indexUid: string
  q: string
  filter?: string | string[]
  sort?: string[]
  limit?: number
  offset?: number
}

export type MeilisearchKeyRecord = {
  uid: string
  key: string
  name: string | null
  description: string | null
  actions: string[]
  indexes: string[]
  expiresAt: string | null
}

/**
 * Resolves the prefixed Meilisearch index names for products, ingredients, and goals.
 */
export function resolveMeilisearchIndexNames(prefix = ""): MeiliIndexNames {
  const cleanPrefix = prefix.trim()
  return {
    products: `${cleanPrefix}products`,
    ingredients: `${cleanPrefix}ingredients`,
    goals: `${cleanPrefix}goals`,
  }
}

/**
 * Reads Meilisearch host and API key configuration from environment variables.
 */
export function resolveMeilisearchConfig(): MeilisearchConfig | null {
  if (process.env.MEILISEARCH_ENABLED === "false") {
    return null
  }

  const host = (process.env.MEILISEARCH_HOST ?? "").trim().replace(/\/+$/, "")
  const apiKey = (process.env.MEILISEARCH_API_KEY ?? "").trim()
  if (!host) {
    return null
  }

  const indexPrefix = process.env.MEILISEARCH_INDEX_PREFIX ?? ""

  return {
    host,
    apiKey,
    indexNames: resolveMeilisearchIndexNames(indexPrefix),
  }
}

export type FetchLike = (
  input: string,
  init?: RequestInit
) => Promise<Response>

/**
 * Lightweight typed REST client for Meilisearch v1.x using Node native fetch.
 */
export class MeilisearchClient {
  readonly host: string
  private readonly apiKey: string
  private readonly fetchImpl: FetchLike
  private readonly timeoutMs: number
  private readonly maxAttempts: number
  private readonly baseDelayMs: number
  private readonly sleepFn?: (ms: number) => Promise<void>

  constructor(opts: {
    host: string
    apiKey: string
    fetchImpl?: FetchLike
    timeoutMs?: number
    maxAttempts?: number
    baseDelayMs?: number
    sleepFn?: (ms: number) => Promise<void>
  }) {
    this.host = opts.host.replace(/\/+$/, "")
    this.apiKey = opts.apiKey
    this.fetchImpl = opts.fetchImpl ?? ((input, init) => fetch(input, init))
    this.timeoutMs = opts.timeoutMs ?? DEFAULT_MEILISEARCH_TIMEOUT_MS
    this.maxAttempts = opts.maxAttempts ?? DEFAULT_MEILISEARCH_MAX_ATTEMPTS
    this.baseDelayMs = opts.baseDelayMs ?? DEFAULT_MEILISEARCH_BASE_DELAY_MS
    this.sleepFn = opts.sleepFn
  }

  /**
   * Executes an authenticated JSON request against the Meilisearch HTTP API with
   * bounded timeout and exponential backoff retries on transient failures.
   */
  private async request<T>(
    path: string,
    init: RequestInit = {},
    allowErrorCodes: string[] = []
  ): Promise<T> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...(this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {}),
    }

    const outcome = await executeResilientFetch(
      this.fetchImpl,
      `${this.host}${path}`,
      {
        ...init,
        headers: {
          ...headers,
          ...(init.headers as Record<string, string> | undefined),
        },
      },
      {
        provider: "meilisearch",
        timeoutMs: this.timeoutMs,
        maxAttempts: this.maxAttempts,
        baseDelayMs: this.baseDelayMs,
        allowStatusCodes: allowErrorCodes.length > 0 ? [400, 409] : [],
        sleepFn: this.sleepFn,
      }
    )

    const text = outcome.value.text
    const parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {}

    if (!outcome.value.ok) {
      const code = typeof parsed.code === "string" ? parsed.code : ""
      if (allowErrorCodes.includes(code)) {
        return parsed as T
      }
      const message =
        typeof parsed.message === "string"
          ? parsed.message
          : `Meilisearch HTTP ${outcome.value.status}`
      throw new MedusaError(
        MedusaError.Types.UNEXPECTED_STATE,
        `Meilisearch error (${outcome.value.status}): ${message}`
      )
    }

    return parsed as T
  }

  /**
   * Checks Meilisearch server readiness.
   */
  async health(): Promise<{ status: string }> {
    return this.request<{ status: string }>("/health", { method: "GET" })
  }

  /**
   * Creates an index if it does not already exist.
   */
  async ensureIndex(indexUid: string, primaryKey = "id"): Promise<void> {
    const res = await this.request<
      MeilisearchTaskEnqueueResponse & { code?: string }
    >(
      "/indexes",
      {
        method: "POST",
        body: JSON.stringify({ uid: indexUid, primaryKey }),
      },
      ["index_already_exists"]
    )

    if (res.taskUid !== undefined) {
      await this.waitForTask(res.taskUid, 15000, ["index_already_exists"])
    }
  }

  /**
   * Updates index settings (searchableAttributes, filterableAttributes, typoTolerance, etc.).
   */
  async updateSettings(
    indexUid: string,
    settings: Record<string, unknown>,
    waitForCompletion = true
  ): Promise<MeilisearchTaskEnqueueResponse> {
    const task = await this.request<MeilisearchTaskEnqueueResponse>(
      `/indexes/${encodeURIComponent(indexUid)}/settings`,
      {
        method: "PATCH",
        body: JSON.stringify(settings),
      }
    )

    if (waitForCompletion && task.taskUid !== undefined) {
      await this.waitForTask(task.taskUid)
    }

    return task
  }

  /**
   * Upserts a batch of documents into the target Meilisearch index.
   */
  async upsertDocuments<T extends Record<string, unknown>>(
    indexUid: string,
    documents: T[],
    waitForCompletion = false
  ): Promise<MeilisearchTaskEnqueueResponse | null> {
    if (documents.length === 0) {
      return null
    }

    const task = await this.request<MeilisearchTaskEnqueueResponse>(
      `/indexes/${encodeURIComponent(indexUid)}/documents?primaryKey=id`,
      {
        method: "POST",
        body: JSON.stringify(documents),
      }
    )

    if (waitForCompletion && task.taskUid !== undefined) {
      await this.waitForTask(task.taskUid)
    }

    return task
  }

  /**
   * Deletes documents by primary key IDs from the target Meilisearch index.
   */
  async deleteDocuments(
    indexUid: string,
    ids: string[],
    waitForCompletion = false
  ): Promise<MeilisearchTaskEnqueueResponse | null> {
    if (ids.length === 0) {
      return null
    }

    const task = await this.request<MeilisearchTaskEnqueueResponse>(
      `/indexes/${encodeURIComponent(indexUid)}/documents/delete-batch`,
      {
        method: "POST",
        body: JSON.stringify(ids),
      }
    )

    if (waitForCompletion && task.taskUid !== undefined) {
      await this.waitForTask(task.taskUid)
    }

    return task
  }

  /**
   * Executes a single-index search query.
   */
  async search<T>(
    indexUid: string,
    params: MeilisearchSearchParams
  ): Promise<MeilisearchSearchResponse<T>> {
    return this.request<MeilisearchSearchResponse<T>>(
      `/indexes/${encodeURIComponent(indexUid)}/search`,
      {
        method: "POST",
        body: JSON.stringify(params),
      }
    )
  }

  /**
   * Executes federated multi-index queries in a single Meilisearch HTTP request.
   */
  async multiSearch<T = Record<string, unknown>>(
    queries: MeilisearchMultiSearchQuery[]
  ): Promise<{ results: Array<MeilisearchSearchResponse<T> & { indexUid: string }> }> {
    return this.request<{
      results: Array<MeilisearchSearchResponse<T> & { indexUid: string }>
    }>("/multi-search", {
      method: "POST",
      body: JSON.stringify({ queries }),
    })
  }

  /**
   * Resolves or creates a search-only API key scoped to Halden storefront indexes.
   */
  async getOrCreateSearchOnlyKey(indexUids: string[]): Promise<string> {
    const listed = await this.request<{ results?: MeilisearchKeyRecord[] }>(
      "/keys?limit=50",
      { method: "GET" }
    )

    const targetName = "Halden Storefront Search Key"
    const existing = (listed.results ?? []).find(
      (key) =>
        key.name === targetName &&
        key.actions.includes("search") &&
        indexUids.every(
          (idx) => key.indexes.includes(idx) || key.indexes.includes("*")
        )
    )

    if (existing) {
      return existing.key
    }

    const created = await this.request<MeilisearchKeyRecord>("/keys", {
      method: "POST",
      body: JSON.stringify({
        name: targetName,
        description:
          "Browser-safe search-only key for Halden products, ingredients, and goals indexes",
        actions: ["search"],
        indexes: indexUids,
        expiresAt: null,
      }),
    })

    return created.key
  }

  /**
   * Polls a Meilisearch asynchronous indexing task until completion or failure.
   */
  async waitForTask(
    taskUid: number,
    timeoutMs = 15000,
    allowErrorCodes: string[] = []
  ): Promise<void> {
    const deadline = Date.now() + timeoutMs

    while (Date.now() < deadline) {
      const task = await this.request<{
        status: string
        error?: { code?: string; message?: string }
      }>(`/tasks/${taskUid}`, { method: "GET" })

      if (task.status === "succeeded") {
        return
      }

      if (task.status === "failed" || task.status === "canceled") {
        if (
          task.status === "failed" &&
          task.error?.code &&
          allowErrorCodes.includes(task.error.code)
        ) {
          return
        }
        throw new MedusaError(
          MedusaError.Types.UNEXPECTED_STATE,
          `Meilisearch task ${taskUid} ${task.status}: ${
            task.error?.message ?? "unknown error"
          }`
        )
      }

      await new Promise((resolve) => setTimeout(resolve, 25))
    }

    throw new MedusaError(
      MedusaError.Types.UNEXPECTED_STATE,
      `Meilisearch task ${taskUid} timed out after ${timeoutMs}ms`
    )
  }
}

/**
 * Instantiates a MeilisearchClient when MEILISEARCH_HOST is configured.
 */
export function createMeilisearchClientFromEnv(): {
  client: MeilisearchClient
  config: MeilisearchConfig
} | null {
  const config = resolveMeilisearchConfig()
  if (!config) {
    return null
  }

  return {
    client: new MeilisearchClient({
      host: config.host,
      apiKey: config.apiKey,
    }),
    config,
  }
}
