import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { INTEGRATION_MODULE } from "../../../modules/integration"
import {
  buildSanityStudioDocumentUrl,
  resolveSanityBackendConfig,
} from "../../../modules/integration/sanity-client"
import type IntegrationModuleService from "../../../modules/integration/service"
import { buildIntegrationsStatusReport } from "../../../modules/integration/status"
import {
  AdminIntegrationsListQuerySchema,
  type AdminIntegrationsListQuery,
} from "./validators"

/**
 * Returns status for all 9 external integrations (including last received webhook,
 * resilience configuration, and optional live connectivity probes) plus Sanity sync logs.
 */
export async function GET(
  req: MedusaRequest<unknown, AdminIntegrationsListQuery>,
  res: MedusaResponse
) {
  const integration = req.scope.resolve<IntegrationModuleService>(
    INTEGRATION_MODULE
  )
  const query =
    req.validatedQuery ?? AdminIntegrationsListQuerySchema.parse(req.query ?? {})

  const filters: Record<string, unknown> = {
    ...(query.provider ? { provider: query.provider } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.product_id ? { entity_id: query.product_id } : {}),
  }

  const [logs, count, allSanityLogs, adapters] = await Promise.all([
    integration.listIntegrationLogs(filters, {
      take: query.limit,
      skip: query.offset,
      order: { synced_at: "DESC" },
    }),
    integration
      .listAndCountIntegrationLogs(filters, { take: 1 })
      .then(([, c]) => c),
    integration.listIntegrationLogs({ provider: "sanity" }, { take: 500 }),
    buildIntegrationsStatusReport(integration, {
      probe: Boolean(query.probe),
    }),
  ])

  const counts = {
    success: allSanityLogs.filter((l) => l.status === "success").length,
    failed: allSanityLogs.filter((l) => l.status === "failed").length,
    skipped: allSanityLogs.filter((l) => l.status === "skipped").length,
  }

  const sanityConfig = resolveSanityBackendConfig()

  res.json({
    adapters,
    integrations: {
      sanity: {
        configured: sanityConfig.configured,
        project_id: sanityConfig.projectId || null,
        dataset: sanityConfig.dataset,
        api_version: sanityConfig.apiVersion,
        has_write_token: sanityConfig.hasWriteToken,
        studio_url: sanityConfig.studioUrl,
        product_studio_url_example: buildSanityStudioDocumentUrl(
          sanityConfig.studioUrl,
          query.product_id ?? "prod_example"
        ),
        counts,
      },
    },
    logs,
    count,
    limit: query.limit,
    offset: query.offset,
  })
}
