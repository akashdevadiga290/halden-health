import type {
  MedusaContainer,
  RemoteQueryFunction,
} from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import type { ScienceChangedEventPayload } from "../meilisearch/types"
import { SCIENCE_MODULE } from "../science"
import type ScienceModuleService from "../science/service"
import { INTEGRATION_MODULE } from "./index"
import type IntegrationModuleService from "./service"

export type StorefrontRevalidationPayload = {
  source_event: string
  tags: string[]
  paths: string[]
  entity_id?: string | null
}

export type StorefrontRevalidationResult = {
  sent: boolean
  skipped_reason?: string
  status_code?: number
  attempts: number
  error?: string
  tags: string[]
  paths: string[]
}

export type RevalidationFetchLike = (
  input: string,
  init?: RequestInit
) => Promise<Response>

/**
 * Sleeps for the requested milliseconds between outbound revalidation retries.
 */
async function sleepMs(ms: number): Promise<void> {
  if (ms <= 0) {
    return
  }
  await new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Extracts entity IDs from single or array Medusa event payloads.
 */
function extractEventEntityIds(data: unknown): string[] {
  const list = Array.isArray(data) ? data : [data]
  return list
    .map((entry) => (entry as { id?: string } | undefined)?.id)
    .filter((id): id is string => Boolean(id))
}

/**
 * Computes Next.js cache tags and paths to revalidate when a Medusa product, variant/price,
 * inventory level, or Science record changes.
 */
export async function resolveStorefrontRevalidationPayload(
  container: MedusaContainer,
  eventName: string,
  eventData: unknown
): Promise<StorefrontRevalidationPayload> {
  const tags = new Set<string>()
  const paths = new Set<string>(["/"])
  const ids = extractEventEntityIds(eventData)
  const entityId = ids[0] ?? null

  if (eventName === "science.changed") {
    const sciencePayload = (eventData ?? {}) as ScienceChangedEventPayload & {
      goal_slug?: string
      ingredient_slug?: string
    }
    tags.add("science")
    tags.add("goals")
    tags.add("ingredients")
    tags.add("content:science")
    paths.add("/science")
    paths.add("/science/how-we-grade")
    paths.add("/ingredients")
    paths.add("/shop")

    let resolvedGoalSlug = sciencePayload.goal_slug
    let resolvedIngredientSlug = sciencePayload.ingredient_slug

    if (
      (!resolvedGoalSlug && sciencePayload.goal_id) ||
      (!resolvedIngredientSlug && sciencePayload.ingredient_id)
    ) {
      try {
        const scienceService = container.resolve<ScienceModuleService>(
          SCIENCE_MODULE,
          { allowUnregistered: true }
        )
        if (scienceService) {
          if (!resolvedGoalSlug && sciencePayload.goal_id) {
            const goal = await scienceService.retrieveGoal(
              sciencePayload.goal_id
            )
            resolvedGoalSlug = goal?.slug
          }
          if (!resolvedIngredientSlug && sciencePayload.ingredient_id) {
            const ingredient = await scienceService.retrieveIngredient(
              sciencePayload.ingredient_id
            )
            resolvedIngredientSlug = ingredient?.slug
          }
        }
      } catch {
        // Non-fatal fallback to broad science tags
      }
    }

    if (resolvedGoalSlug) {
      tags.add(`goal:${resolvedGoalSlug}`)
      paths.add(`/goals/${resolvedGoalSlug}`)
    }
    if (resolvedIngredientSlug) {
      tags.add(`ingredient:${resolvedIngredientSlug}`)
      paths.add(`/ingredients/${resolvedIngredientSlug}`)
    }
    if (sciencePayload.product_id) {
      try {
        const query = container.resolve<RemoteQueryFunction>(
          ContainerRegistrationKeys.QUERY,
          { allowUnregistered: true }
        )
        if (query?.graph) {
          const { data } = await query.graph({
            entity: "product",
            fields: ["handle"],
            filters: { id: sciencePayload.product_id },
          })
          const handle = (data[0] as { handle?: string } | undefined)?.handle
          if (handle) {
            tags.add(`product:${handle}`)
            paths.add(`/products/${handle}`)
          }
        }
      } catch {
        // Non-fatal fallback to broad science tags
      }
      tags.add("products")
    }

    return {
      source_event: eventName,
      tags: Array.from(tags),
      paths: Array.from(paths),
      entity_id:
        sciencePayload.id ??
        sciencePayload.product_id ??
        sciencePayload.ingredient_id ??
        sciencePayload.goal_id ??
        entityId,
    }
  }

  if (eventName.startsWith("price-list") || eventName.startsWith("pricing.")) {
    tags.add("products")
    paths.add("/shop")
    return {
      source_event: eventName,
      tags: Array.from(tags),
      paths: Array.from(paths),
      entity_id: entityId,
    }
  }

  if (eventName.startsWith("inventory")) {
    tags.add("products")
    paths.add("/shop")
    return {
      source_event: eventName,
      tags: Array.from(tags),
      paths: Array.from(paths),
      entity_id: entityId,
    }
  }

  // Product or product-variant events
  tags.add("products")
  tags.add("science")
  paths.add("/shop")

  if (ids.length > 0) {
    try {
      const query = container.resolve<RemoteQueryFunction>(
        ContainerRegistrationKeys.QUERY,
        { allowUnregistered: true }
      )

      if (query?.graph) {
        const isVariant = eventName.includes("product-variant")
        if (isVariant) {
          const { data } = await query.graph({
            entity: "product_variant",
            fields: ["product.handle"],
            filters: { id: ids },
            withDeleted: true,
          })
          for (const row of data as Array<{
            product?: { handle?: string } | null
          }>) {
            const handle = row.product?.handle
            if (handle) {
              tags.add(`product:${handle}`)
              paths.add(`/products/${handle}`)
            }
          }
        } else {
          const { data } = await query.graph({
            entity: "product",
            fields: ["handle"],
            filters: { id: ids },
            withDeleted: true,
          })
          for (const row of data as Array<{ handle?: string }>) {
            if (row.handle) {
              tags.add(`product:${row.handle}`)
              paths.add(`/products/${row.handle}`)
            }
          }
        }
      }
    } catch {
      // Non-fatal fallback to generic product tags
    }
  }

  return {
    source_event: eventName,
    tags: Array.from(tags),
    paths: Array.from(paths),
    entity_id: entityId,
  }
}

/**
 * Logs outbound storefront revalidation attempts to IntegrationLog when available.
 */
async function logRevalidationOutcome(
  container: MedusaContainer,
  payload: StorefrontRevalidationPayload,
  result: StorefrontRevalidationResult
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
      provider: "storefront_revalidate",
      operation: payload.source_event,
      entity_type: "revalidation",
      entity_id: payload.entity_id ?? payload.source_event,
      status: result.sent
        ? "success"
        : result.skipped_reason
          ? "skipped"
          : "failed",
      attempts: result.attempts,
      error_message: result.error ?? result.skipped_reason ?? null,
      payload: {
        tags: result.tags,
        paths: result.paths,
        status_code: result.status_code ?? null,
      },
      synced_at: new Date(),
    })
  } catch {
    // Non-fatal: logging failure must never abort event subscribers
  }
}

/**
 * Sends a signed POST request to the storefront `/api/revalidate` endpoint with retry
 * backoff, skipping gracefully when REVALIDATION_SECRET is unconfigured locally.
 */
export async function dispatchStorefrontRevalidation(
  container: MedusaContainer,
  payload: StorefrontRevalidationPayload,
  opts: {
    fetchImpl?: RevalidationFetchLike
    storefrontUrl?: string
    secret?: string
    maxAttempts?: number
    baseDelayMs?: number
  } = {}
): Promise<StorefrontRevalidationResult> {
  const secret = (opts.secret ?? process.env.REVALIDATION_SECRET ?? "").trim()
  const storefrontUrl = (
    opts.storefrontUrl ??
    process.env.STOREFRONT_URL ??
    "http://localhost:8000"
  )
    .trim()
    .replace(/\/+$/, "")

  if (!secret) {
    const skipped: StorefrontRevalidationResult = {
      sent: false,
      skipped_reason:
        "REVALIDATION_SECRET is not configured; outbound storefront revalidation skipped.",
      attempts: 0,
      tags: payload.tags,
      paths: payload.paths,
    }
    await logRevalidationOutcome(container, payload, skipped)
    return skipped
  }

  const maxAttempts = Math.max(1, opts.maxAttempts ?? 2)
  const baseDelayMs = opts.baseDelayMs ?? 150
  const fetchImpl: RevalidationFetchLike =
    opts.fetchImpl ?? ((url, init) => fetch(url, init))

  let lastError: string | undefined
  let lastStatus: number | undefined

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await fetchImpl(`${storefrontUrl}/api/revalidate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-revalidation-secret": secret,
        },
        body: JSON.stringify({
          source_event: payload.source_event,
          tags: payload.tags,
          paths: payload.paths,
        }),
        signal: AbortSignal.timeout(5000),
      })
      lastStatus = response.status

      if (response.ok) {
        const success: StorefrontRevalidationResult = {
          sent: true,
          status_code: response.status,
          attempts: attempt,
          tags: payload.tags,
          paths: payload.paths,
        }
        await logRevalidationOutcome(container, payload, success)
        return success
      }

      lastError = `Revalidate endpoint returned HTTP ${response.status}`
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err)
    }

    if (attempt < maxAttempts) {
      await sleepMs(baseDelayMs * Math.pow(2, attempt - 1))
    }
  }

  const failed: StorefrontRevalidationResult = {
    sent: false,
    status_code: lastStatus,
    attempts: maxAttempts,
    error: lastError ?? "Storefront revalidation failed",
    tags: payload.tags,
    paths: payload.paths,
  }
  await logRevalidationOutcome(container, payload, failed)
  return failed
}
