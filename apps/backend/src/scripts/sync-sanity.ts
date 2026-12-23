import type { ExecArgs } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { syncProductsToSanity } from "../modules/integration/sanity-sync"

/**
 * Backfills all Medusa products into Sanity (`title`, `handle`, `thumbnail`, `variants`).
 * Run with `pnpm exec medusa exec ./src/scripts/sync-sanity.ts`.
 */
export default async function syncSanityBackfillScript({
  container,
}: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const startedAt = Date.now()

  const summary = await syncProductsToSanity(container, undefined, {
    recordSkippedWhenUnconfigured: true,
  })

  const elapsedMs = Date.now() - startedAt

  if (!summary.configured) {
    logger.warn(
      `Sanity backfill skipped (${elapsedMs}ms): set SANITY_PROJECT_ID and SANITY_API_WRITE_TOKEN in apps/backend/.env to connect your Sanity project.`
    )
    return
  }

  logger.info(
    `Sanity backfill finished in ${elapsedMs}ms: synced=${summary.synced}, deleted=${summary.deleted}, failed=${summary.failed}.`
  )

  if (summary.errors.length > 0) {
    for (const err of summary.errors) {
      logger.error(
        `Sanity backfill error (${err.entity_id}, attempts=${err.attempts}): ${err.error}`
      )
    }
  }
}
