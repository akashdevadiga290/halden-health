import type { ExecArgs } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { syncAllMeilisearchIndexes } from "../modules/meilisearch"

/**
 * Rebuilds and populates Halden Health Meilisearch indexes (products, ingredients, goals)
 * from the active Medusa database. Run with `pnpm exec medusa exec ./src/scripts/sync-meilisearch.ts`.
 */
export default async function syncMeilisearchScript({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const startedAt = Date.now()

  const summary = await syncAllMeilisearchIndexes(container, {
    waitForCompletion: true,
  })

  if (!summary) {
    logger.warn("Meilisearch is not configured (MEILISEARCH_HOST unset).")
    return
  }

  const elapsedMs = Date.now() - startedAt
  logger.info(
    `Meilisearch sync completed in ${elapsedMs}ms: ${summary.products} products, ${summary.ingredients} ingredients, ${summary.goals} goals.`
  )
}
