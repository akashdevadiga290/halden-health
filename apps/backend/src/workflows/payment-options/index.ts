import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils"
import {
  StepResponse,
  WorkflowResponse,
  createStep,
  createWorkflow,
} from "@medusajs/framework/workflows-sdk"
import { updateRegionsWorkflow } from "@medusajs/medusa/core-flows"
import { INTEGRATION_MODULE } from "../../modules/integration"
import type IntegrationModuleService from "../../modules/integration/service"
import {
  PAYMENT_ADAPTER_PROVIDER_IDS,
  buildCartPaymentOptions,
  type CartPaymentOptionsResult,
  type ToggleablePaymentAdapterId,
} from "../../modules/subscription/payment-options"

type CartPaymentOptionsInput = {
  cart_id: string
}

/**
 * Step that loads cart region, linked payment providers, and line item metadata
 * to return filtered payment methods for the checkout picker.
 */
const resolveCartPaymentOptionsStep = createStep(
  "resolve-cart-payment-options",
  async (
    input: CartPaymentOptionsInput,
    { container }
  ): Promise<StepResponse<CartPaymentOptionsResult>> => {
    const query = container.resolve(ContainerRegistrationKeys.QUERY)

    const { data: carts } = await query.graph({
      entity: "cart",
      fields: [
        "id",
        "currency_code",
        "region.id",
        "region.name",
        "region.currency_code",
        "region.countries.iso_2",
        "region.payment_providers.id",
        "items.id",
        "items.metadata",
      ],
      filters: { id: input.cart_id },
    })

    const cart = carts[0] as
      | {
          id: string
          currency_code?: string | null
          region?: {
            id?: string
            name?: string | null
            currency_code?: string | null
            countries?: Array<{ iso_2?: string | null } | null>
            payment_providers?: Array<{ id?: string | null } | null>
          } | null
          items?: Array<{ metadata?: Record<string, unknown> | null } | null>
        }
      | undefined

    if (!cart) {
      throw new MedusaError(
        MedusaError.Types.NOT_FOUND,
        `Cart '${input.cart_id}' was not found.`
      )
    }

    const result = buildCartPaymentOptions({
      cart_id: cart.id,
      region_id: cart.region?.id ?? null,
      region_name: cart.region?.name ?? null,
      currency_code: cart.region?.currency_code ?? cart.currency_code ?? "usd",
      country_codes: (cart.region?.countries ?? [])
        .map((c) => c?.iso_2)
        .filter((iso): iso is string => Boolean(iso)),
      region_payment_providers: (cart.region?.payment_providers ?? [])
        .map((p) => p?.id)
        .filter((id): id is string => Boolean(id)),
      items: cart.items ?? [],
    })

    return new StepResponse(result)
  }
)

/**
 * Workflow computing region-specific and subscription-filtered payment methods for a cart.
 */
export const getCartPaymentOptionsWorkflow = createWorkflow(
  "get-cart-payment-options",
  function (input: CartPaymentOptionsInput) {
    const options = resolveCartPaymentOptionsStep(input)
    return new WorkflowResponse(options)
  }
)

type TogglePaymentProviderInput = {
  provider: ToggleablePaymentAdapterId
  enabled: boolean
}

type TogglePaymentProviderResult = {
  provider: ToggleablePaymentAdapterId
  provider_id: string
  enabled: boolean
  regions_updated: number
  payment_provider_toggles: Record<ToggleablePaymentAdapterId, boolean>
}

/**
 * Step that links or unlinks a payment provider across all Medusa regions and records
 * an audit entry in the integration log.
 */
const togglePaymentProviderStep = createStep(
  "toggle-payment-provider",
  async (
    input: TogglePaymentProviderInput,
    { container }
  ): Promise<StepResponse<TogglePaymentProviderResult>> => {
    const providerId = PAYMENT_ADAPTER_PROVIDER_IDS[input.provider]
    const query = container.resolve(ContainerRegistrationKeys.QUERY)
    const integration = container.resolve<IntegrationModuleService>(
      INTEGRATION_MODULE
    )

    const { data } = await query.graph({
      entity: "region",
      fields: ["id", "name", "payment_providers.id"],
    })

    const regions = (data ?? []) as Array<{
      id: string
      name?: string | null
      payment_providers?: Array<{ id?: string | null } | null>
    }>
    if (regions.length === 0) {
      throw new MedusaError(
        MedusaError.Types.NOT_FOUND,
        "No regions exist to update payment provider availability."
      )
    }

    let updatedCount = 0
    const nextToggles: Record<ToggleablePaymentAdapterId, boolean> = {
      stripe: false,
      paypal: false,
      razorpay: false,
    }

    for (const region of regions) {
      const currentIds = Array.from(
        new Set(
          (region.payment_providers ?? [])
            .map((p) => p?.id)
            .filter((id): id is string => Boolean(id))
        )
      )
      const hasProvider = currentIds.includes(providerId)

      let nextIds = currentIds
      if (input.enabled && !hasProvider) {
        nextIds = [...currentIds, providerId]
      } else if (!input.enabled && hasProvider) {
        nextIds = currentIds.filter((id) => id !== providerId)
      }

      if (nextIds.length !== currentIds.length) {
        await updateRegionsWorkflow(container).run({
          input: {
            selector: { id: region.id },
            update: { payment_providers: nextIds },
          },
        })
        updatedCount += 1
      }

      for (const [adapterId, id] of Object.entries(
        PAYMENT_ADAPTER_PROVIDER_IDS
      ) as Array<[ToggleablePaymentAdapterId, string]>) {
        if (nextIds.includes(id)) {
          nextToggles[adapterId] = true
        }
      }
    }

    await integration.createIntegrationLogs({
      provider: input.provider,
      operation: "toggle_provider",
      entity_type: "payment_provider",
      entity_id: providerId,
      status: "success",
      attempts: 1,
      payload: {
        enabled: input.enabled,
        regions_updated: updatedCount,
      },
      synced_at: new Date(),
    })

    return new StepResponse({
      provider: input.provider,
      provider_id: providerId,
      enabled: input.enabled,
      regions_updated: updatedCount,
      payment_provider_toggles: nextToggles,
    })
  }
)

/**
 * Workflow enabling or disabling a payment gateway globally across every Medusa region.
 */
export const togglePaymentProviderWorkflow = createWorkflow(
  "toggle-payment-provider",
  function (input: TogglePaymentProviderInput) {
    const result = togglePaymentProviderStep(input)
    return new WorkflowResponse(result)
  }
)
