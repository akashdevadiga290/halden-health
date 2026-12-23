import type { MedusaContainer } from "@medusajs/framework/types"
import {
  ContainerRegistrationKeys,
  MedusaError,
} from "@medusajs/framework/utils"
import { INTEGRATION_MODULE } from "./index"
import {
  SanityMutationClient,
  SanitySyncError,
  createSanityMutationClientFromEnv,
  resolveSanityBackendConfig,
  withExponentialBackoff,
  type RetryBackoffOptions,
  type SanityProductSyncPayload,
} from "./sanity-client"
import type IntegrationModuleService from "./service"

type RawProductForSanity = {
  id: string
  title?: string | null
  handle?: string | null
  thumbnail?: string | null
  status?: string | null
  variants?: Array<{
    id: string
    title?: string | null
    sku?: string | null
  } | null> | null
}

export type SanitySyncRunSummary = {
  configured: boolean
  synced: number
  deleted: number
  failed: number
  skipped: number
  errors: Array<{ entity_id: string; error: string; attempts: number }>
}

export type SanitySyncExecutionOptions = {
  client?: SanityMutationClient | null
  retryOptions?: RetryBackoffOptions
  recordSkippedWhenUnconfigured?: boolean
}

/**
 * Resolves the Integration module service safely if registered in the container.
 */
function resolveIntegrationService(
  container: MedusaContainer
): IntegrationModuleService | null {
  try {
    return container.resolve<IntegrationModuleService>(INTEGRATION_MODULE)
  } catch {
    return null
  }
}

/**
 * Maps a Medusa Product record to the read-only Sanity document payload.
 */
export function toSanityProductSyncPayload(
  product: RawProductForSanity
): SanityProductSyncPayload {
  const variants = (product.variants ?? [])
    .filter((v): v is NonNullable<typeof v> => Boolean(v?.id))
    .map((variant) => ({
      _key: variant.id,
      medusaId: variant.id,
      title: variant.title ?? "Default",
      sku: variant.sku ?? null,
    }))

  return {
    medusaId: product.id,
    title: product.title ?? product.handle ?? product.id,
    handle: product.handle ?? product.id,
    thumbnail: product.thumbnail ?? null,
    variants,
    lastSyncedAt: new Date().toISOString(),
  }
}

/**
 * Persists a Sanity sync outcome in the IntegrationLog table when available.
 */
async function recordSyncLog(
  container: MedusaContainer,
  entry: {
    operation: string
    entity_id: string
    status: "success" | "failed" | "skipped"
    attempts: number
    error_message?: string | null
    payload?: Record<string, unknown> | null
  }
): Promise<void> {
  const integration = resolveIntegrationService(container)
  if (!integration) {
    return
  }

  try {
    await integration.createIntegrationLogs({
      provider: "sanity",
      operation: entry.operation,
      entity_type: "product",
      entity_id: entry.entity_id,
      status: entry.status,
      attempts: entry.attempts,
      error_message: entry.error_message ?? null,
      payload: entry.payload ?? null,
      synced_at: new Date(),
    })
  } catch {
    // Non-fatal: logging failure must never mask or crash product mutations
  }
}

/**
 * Syncs one, many, or all Medusa products to Sanity with exponential backoff retries
 * and persistent failure logging.
 */
export async function syncProductsToSanity(
  container: MedusaContainer,
  productIds?: string[],
  options: SanitySyncExecutionOptions = {}
): Promise<SanitySyncRunSummary> {
  const client =
    options.client !== undefined
      ? options.client
      : createSanityMutationClientFromEnv()
  const config = resolveSanityBackendConfig()

  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data } = await query.graph({
    entity: "product",
    fields: [
      "id",
      "title",
      "handle",
      "thumbnail",
      "status",
      "variants.id",
      "variants.title",
      "variants.sku",
    ],
    ...(productIds && productIds.length > 0
      ? { filters: { id: Array.from(new Set(productIds)) } }
      : {}),
  })

  const products = data as RawProductForSanity[]

  if (!client) {
    const missingReason = !config.projectId
      ? "SANITY_PROJECT_ID is not configured."
      : "SANITY_API_WRITE_TOKEN is not configured."

    if (options.recordSkippedWhenUnconfigured) {
      await recordSyncLog(container, {
        operation: productIds?.length ? "product.sync" : "product.backfill",
        entity_id: productIds?.[0] ?? "catalog",
        status: "skipped",
        attempts: 1,
        error_message: missingReason,
      })
    }

    return {
      configured: false,
      synced: 0,
      deleted: 0,
      failed: 0,
      skipped: products.length || 1,
      errors: [],
    }
  }

  let synced = 0
  let deleted = 0
  let failed = 0
  const errors: SanitySyncRunSummary["errors"] = []

  for (const product of products) {
    const isPublished = product.status === "published"
    const operation = isPublished ? "product.upsert" : "product.delete"

    try {
      if (isPublished) {
        const payload = toSanityProductSyncPayload(product)
        const { attempts } = await withExponentialBackoff(
          () => client.upsertProduct(payload),
          options.retryOptions
        )
        synced += 1
        await recordSyncLog(container, {
          operation,
          entity_id: product.id,
          status: "success",
          attempts,
          payload: payload as unknown as Record<string, unknown>,
        })
      } else {
        const { attempts } = await withExponentialBackoff(
          () => client.deleteProduct(product.id),
          options.retryOptions
        )
        deleted += 1
        await recordSyncLog(container, {
          operation,
          entity_id: product.id,
          status: "success",
          attempts,
        })
      }
    } catch (err) {
      const attempts = err instanceof SanitySyncError ? err.attempts : 1
      const message = err instanceof Error ? err.message : String(err)
      failed += 1
      errors.push({ entity_id: product.id, error: message, attempts })

      await recordSyncLog(container, {
        operation,
        entity_id: product.id,
        status: "failed",
        attempts,
        error_message: message,
      })
    }
  }

  return {
    configured: true,
    synced,
    deleted,
    failed,
    skipped: 0,
    errors,
  }
}

/**
 * Deletes removed Medusa product IDs from Sanity with exponential backoff retries.
 */
export async function deleteProductsFromSanity(
  container: MedusaContainer,
  productIds: string[],
  options: SanitySyncExecutionOptions = {}
): Promise<SanitySyncRunSummary> {
  const uniqueIds = Array.from(new Set(productIds))
  const client =
    options.client !== undefined
      ? options.client
      : createSanityMutationClientFromEnv()

  if (!client || uniqueIds.length === 0) {
    return {
      configured: Boolean(client),
      synced: 0,
      deleted: 0,
      failed: 0,
      skipped: uniqueIds.length,
      errors: [],
    }
  }

  let deleted = 0
  let failed = 0
  const errors: SanitySyncRunSummary["errors"] = []

  for (const productId of uniqueIds) {
    try {
      const { attempts } = await withExponentialBackoff(
        () => client.deleteProduct(productId),
        options.retryOptions
      )
      deleted += 1
      await recordSyncLog(container, {
        operation: "product.delete",
        entity_id: productId,
        status: "success",
        attempts,
      })
    } catch (err) {
      const attempts = err instanceof SanitySyncError ? err.attempts : 1
      const message = err instanceof Error ? err.message : String(err)
      failed += 1
      errors.push({ entity_id: productId, error: message, attempts })

      await recordSyncLog(container, {
        operation: "product.delete",
        entity_id: productId,
        status: "failed",
        attempts,
        error_message: message,
      })
    }
  }

  return {
    configured: true,
    synced: 0,
    deleted,
    failed,
    skipped: 0,
    errors,
  }
}

/**
 * Retries a previously failed Sanity sync log entry by log ID.
 */
export async function retrySanityLogById(
  container: MedusaContainer,
  logId: string,
  options: SanitySyncExecutionOptions = {}
): Promise<SanitySyncRunSummary> {
  const integration = resolveIntegrationService(container)
  if (!integration) {
    throw new MedusaError(
      MedusaError.Types.UNEXPECTED_STATE,
      "Integration module is not registered."
    )
  }

  const log = await integration.retrieveIntegrationLog(logId)
  if (log.provider !== "sanity") {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      `Log "${logId}" belongs to provider "${log.provider}", not "sanity".`
    )
  }

  if (log.entity_id === "catalog" || log.operation === "product.backfill") {
    return syncProductsToSanity(container, undefined, {
      ...options,
      recordSkippedWhenUnconfigured: true,
    })
  }

  if (log.operation === "product.delete") {
    return deleteProductsFromSanity(container, [log.entity_id], options)
  }

  return syncProductsToSanity(container, [log.entity_id], {
    ...options,
    recordSkippedWhenUnconfigured: true,
  })
}
