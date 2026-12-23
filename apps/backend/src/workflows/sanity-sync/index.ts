import {
  StepResponse,
  WorkflowResponse,
  createStep,
  createWorkflow,
} from "@medusajs/framework/workflows-sdk"
import {
  retrySanityLogById,
  syncProductsToSanity,
  type SanitySyncRunSummary,
} from "../../modules/integration/sanity-sync"

export type SyncSanityProductsInput = {
  product_ids?: string[]
}

export type RetrySanityLogInput = {
  log_id: string
}

/**
 * Step that executes Medusa-to-Sanity product sync (backfill or targeted IDs) with backoff retries.
 */
const syncSanityProductsStep = createStep(
  "sync-sanity-products",
  async (input: SyncSanityProductsInput, { container }) => {
    const summary = await syncProductsToSanity(
      container,
      input.product_ids?.length ? input.product_ids : undefined,
      { recordSkippedWhenUnconfigured: true }
    )
    return new StepResponse(summary)
  }
)

/**
 * Workflow that syncs all or specified Medusa products into Sanity.
 */
export const syncSanityProductsWorkflow = createWorkflow(
  "sync-sanity-products",
  function (input: SyncSanityProductsInput) {
    const summary = syncSanityProductsStep(input)
    return new WorkflowResponse<SanitySyncRunSummary>(summary)
  }
)

/**
 * Step that retries a previously failed Sanity sync log entry by ID.
 */
const retrySanityLogStep = createStep(
  "retry-sanity-log",
  async (input: RetrySanityLogInput, { container }) => {
    const summary = await retrySanityLogById(container, input.log_id)
    return new StepResponse(summary)
  }
)

/**
 * Workflow that retries a failed Sanity sync entry from the Integrations dashboard.
 */
export const retrySanityLogWorkflow = createWorkflow(
  "retry-sanity-log",
  function (input: RetrySanityLogInput) {
    const summary = retrySanityLogStep(input)
    return new WorkflowResponse<SanitySyncRunSummary>(summary)
  }
)
