import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { INTEGRATION_MODULE } from "../../../modules/integration"
import {
  buildSanityStudioDocumentUrl,
  resolveSanityBackendConfig,
} from "../../../modules/integration/sanity-client"
import type IntegrationModuleService from "../../../modules/integration/service"
import { buildIntegrationsStatusReport } from "../../../modules/integration/status"
import {
  PAYMENT_ADAPTER_PROVIDER_IDS,
  type ToggleablePaymentAdapterId,
} from "../../../modules/subscription/payment-options"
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

  const queryRunner = req.scope.resolve(ContainerRegistrationKeys.QUERY)

  const [logs, count, allSanityLogs, adapters, regionsResult] =
    await Promise.all([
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
      queryRunner.graph({
        entity: "region",
        fields: ["id", "payment_providers.id"],
      }),
    ])

  const paymentProviderToggles: Record<ToggleablePaymentAdapterId, boolean> = {
    stripe: false,
    paypal: false,
    razorpay: false,
  }
  const regionRows = (regionsResult.data ?? []) as Array<{
    payment_providers?: Array<{ id?: string | null } | null>
  }>
  for (const region of regionRows) {
    const ids = (region.payment_providers ?? [])
      .map((p) => p?.id)
      .filter((id): id is string => Boolean(id))
    for (const [adapterId, providerId] of Object.entries(
      PAYMENT_ADAPTER_PROVIDER_IDS
    ) as Array<[ToggleablePaymentAdapterId, string]>) {
      if (ids.includes(providerId)) {
        paymentProviderToggles[adapterId] = true
      }
    }
  }

  const counts = {
    success: allSanityLogs.filter((l) => l.status === "success").length,
    failed: allSanityLogs.filter((l) => l.status === "failed").length,
    skipped: allSanityLogs.filter((l) => l.status === "skipped").length,
  }

  const sanityConfig = resolveSanityBackendConfig()

  res.json({
    adapters,
    payment_provider_toggles: paymentProviderToggles,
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
