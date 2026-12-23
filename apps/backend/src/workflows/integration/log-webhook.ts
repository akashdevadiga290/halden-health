import {
  StepResponse,
  WorkflowResponse,
  createStep,
  createWorkflow,
} from "@medusajs/framework/workflows-sdk"
import { INTEGRATION_MODULE } from "../../modules/integration"
import type IntegrationModuleService from "../../modules/integration/service"

export type RecordInboundWebhookLogInput = {
  provider: string
  operation: string
  entity_type: string
  entity_id: string
  status: "success" | "failed" | "skipped"
  error_message?: string | null
  payload?: Record<string, unknown> | null
}

const recordInboundWebhookLogStep = createStep(
  "record-inbound-webhook-log",
  async (input: RecordInboundWebhookLogInput, { container }) => {
    const integration = container.resolve<IntegrationModuleService>(
      INTEGRATION_MODULE,
      { allowUnregistered: true }
    )
    if (!integration) {
      return new StepResponse({ logged: false })
    }

    await integration.createIntegrationLogs({
      provider: input.provider,
      operation: input.operation,
      entity_type: input.entity_type,
      entity_id: input.entity_id,
      status: input.status,
      attempts: 1,
      error_message: input.error_message ?? null,
      payload: input.payload ?? null,
      synced_at: new Date(),
    })

    return new StepResponse({ logged: true })
  }
)

/**
 * Records an inbound integration webhook receipt in IntegrationLog inside a workflow step.
 */
export const recordInboundWebhookLogWorkflow = createWorkflow(
  "record-inbound-webhook-log",
  function (input: RecordInboundWebhookLogInput) {
    const result = recordInboundWebhookLogStep(input)
    return new WorkflowResponse(result)
  }
)
