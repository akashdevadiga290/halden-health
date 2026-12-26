import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils"
import {
  StepResponse,
  WorkflowResponse,
  createStep,
  createWorkflow,
} from "@medusajs/framework/workflows-sdk"
import {
  buildCartPaymentOptions,
  type CartPaymentOptionsResult,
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
