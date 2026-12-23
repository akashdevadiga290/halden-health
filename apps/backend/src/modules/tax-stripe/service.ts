import type {
  ItemTaxCalculationLine,
  ItemTaxLineDTO,
  Logger,
  ShippingTaxCalculationLine,
  ShippingTaxLineDTO,
  TaxCalculationContext,
  ITaxProvider,
} from "@medusajs/framework/types"
import { MedusaError } from "@medusajs/framework/utils"
import { executeResilientFetch } from "../integration/resilience"

export const STRIPE_TAX_IDENTIFIER = "stripe-tax"
export const DEFAULT_STRIPE_TAX_TIMEOUT_MS = 4000
export const DEFAULT_STRIPE_TAX_MAX_ATTEMPTS = 2
export const DEFAULT_STRIPE_TAX_BASE_DELAY_MS = 150
// Stripe Tax product code for Vitamins & Supplements (General Tangible Goods fallback: txcd_99999999)
export const DEFAULT_SUPPLEMENT_TAX_CODE = "txcd_32010001"

export type StripeTaxFetchLike = (
  input: string,
  init?: RequestInit
) => Promise<Response>

export type StripeTaxProviderOptions = {
  apiKey?: string
  timeoutMs?: number
  maxAttempts?: number
  baseDelayMs?: number
  sleepFn?: (ms: number) => Promise<void>
  defaultTaxCode?: string
  fetchImpl?: StripeTaxFetchLike
}

type InjectedDependencies = {
  logger?: Logger
}

type StripeTaxBreakdownItem = {
  amount: number
  taxability_reason?: string
  tax_rate_details?: {
    display_name?: string
    percentage_decimal?: string
    country?: string
    tax_type?: string
  }
}

type StripeTaxCalculationResponse = {
  id: string
  currency: string
  tax_amount_exclusive: number
  tax_amount_inclusive: number
  line_items?: {
    data: Array<{
      id?: string
      reference?: string
      amount: number
      amount_tax: number
      tax_breakdown?: StripeTaxBreakdownItem[]
    }>
  }
  shipping_cost?: {
    amount: number
    amount_tax: number
    tax_breakdown?: StripeTaxBreakdownItem[]
  } | null
}

/**
 * Resolves numeric unit price from Medusa BigNumberInput safely.
 */
function toNumericAmount(value: unknown): number {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0
  }
  if (value && typeof value === "object" && "value" in value) {
    const num = Number((value as { value: unknown }).value)
    return Number.isFinite(num) ? num : 0
  }
  const num = Number(value ?? 0)
  return Number.isFinite(num) ? num : 0
}

/**
 * Returns default human-readable tax label and code for US sales tax, UK VAT, or India GST.
 */
function resolveRegionalTaxLabel(countryCode: string): {
  name: string
  code: string
} {
  const iso = countryCode.trim().toLowerCase()
  if (iso === "gb") {
    return { name: "UK VAT", code: "GB_VAT" }
  }
  if (iso === "in") {
    return { name: "India GST", code: "IN_GST" }
  }
  return { name: "US Sales Tax", code: "US_SALES_TAX" }
}

/**
 * Checks whether a configured Stripe API key is present and not a dev placeholder.
 */
function isRealStripeApiKey(apiKey: string | undefined): boolean {
  const clean = (apiKey ?? "").trim()
  return clean.length > 0 && !clean.includes("placeholder")
}

/**
 * Encodes a Stripe Tax `/v1/tax/calculations` form-urlencoded request body.
 */
export function buildStripeTaxRequestParams(params: {
  currency: string
  address: TaxCalculationContext["address"]
  itemLines: ItemTaxCalculationLine[]
  shippingLines: ShippingTaxCalculationLine[]
  defaultTaxCode: string
}): URLSearchParams {
  const form = new URLSearchParams()
  form.set("currency", params.currency.toLowerCase())
  form.set(
    "customer_details[address][country]",
    params.address.country_code.toUpperCase()
  )
  form.set("customer_details[address_source]", "shipping")

  if (params.address.province_code) {
    form.set(
      "customer_details[address][state]",
      params.address.province_code.toUpperCase()
    )
  }
  if (params.address.postal_code) {
    form.set("customer_details[address][postal_code]", params.address.postal_code)
  }
  if (params.address.city) {
    form.set("customer_details[address][city]", params.address.city)
  }
  if (params.address.address_1) {
    form.set("customer_details[address][line1]", params.address.address_1)
  }

  form.set("expand[]", "line_items")

  params.itemLines.forEach((entry, index) => {
    const qty = Math.max(1, toNumericAmount(entry.line_item.quantity ?? 1))
    const unitPriceMajor = toNumericAmount(entry.line_item.unit_price ?? 0)
    const minorAmount = Math.max(0, Math.round(unitPriceMajor * qty * 100))

    form.set(`line_items[${index}][amount]`, String(minorAmount))
    form.set(`line_items[${index}][quantity]`, String(qty))
    form.set(`line_items[${index}][reference]`, entry.line_item.id)
    form.set(`line_items[${index}][tax_code]`, params.defaultTaxCode)
    form.set(`line_items[${index}][tax_behavior]`, "exclusive")
  })

  if (params.shippingLines.length > 0) {
    const totalShippingMinor = params.shippingLines.reduce((sum, entry) => {
      const unitPriceMajor = toNumericAmount(entry.shipping_line.unit_price ?? 0)
      return sum + Math.max(0, Math.round(unitPriceMajor * 100))
    }, 0)
    form.set("shipping_cost[amount]", String(totalShippingMinor))
    form.set("shipping_cost[tax_behavior]", "exclusive")
  }

  return form
}

/**
 * Medusa Tax Provider calling Stripe Tax Calculations API for US sales tax, UK VAT,
 * and India GST, with timeouts and fallback to configured regional rates on error.
 */
export default class StripeTaxProviderService implements ITaxProvider {
  static identifier = STRIPE_TAX_IDENTIFIER

  protected logger_: Logger | undefined
  protected options_: StripeTaxProviderOptions

  constructor(
    { logger }: InjectedDependencies,
    options: StripeTaxProviderOptions = {}
  ) {
    this.logger_ = logger
    this.options_ = options
  }

  /**
   * Returns Medusa's registered identifier suffix (`stripe-tax` -> `tp_stripe-tax_stripe-tax`).
   */
  getIdentifier(): string {
    return StripeTaxProviderService.identifier
  }

  /**
   * Computes fallback tax lines from Medusa's stored regional/default tax rates when
   * Stripe Tax is unconfigured locally or times out.
   */
  private computeConfiguredRateFallback(
    itemLines: ItemTaxCalculationLine[],
    shippingLines: ShippingTaxCalculationLine[]
  ): (ItemTaxLineDTO | ShippingTaxLineDTO)[] {
    const itemTaxes: ItemTaxLineDTO[] = itemLines.flatMap((line) =>
      line.rates.map((rate) => ({
        rate_id: rate.id,
        rate: rate.rate ?? 0,
        name: rate.name,
        code: rate.code ?? rate.name,
        line_item_id: line.line_item.id,
        provider_id: this.getIdentifier(),
      }))
    )

    const shippingTaxes: ShippingTaxLineDTO[] = shippingLines.flatMap((line) =>
      line.rates.map((rate) => ({
        rate_id: rate.id,
        rate: rate.rate ?? 0,
        name: rate.name,
        code: rate.code ?? rate.name,
        shipping_line_id: line.shipping_line.id,
        provider_id: this.getIdentifier(),
      }))
    )

    return [...itemTaxes, ...shippingTaxes]
  }

  /**
   * Calculates item and shipping tax lines via Stripe Tax (`/v1/tax/calculations`)
   * with timeout protection and graceful fallback to configured Medusa tax rates.
   */
  async getTaxLines(
    itemLines: ItemTaxCalculationLine[],
    shippingLines: ShippingTaxCalculationLine[],
    context: TaxCalculationContext
  ): Promise<(ItemTaxLineDTO | ShippingTaxLineDTO)[]> {
    if (itemLines.length === 0 && shippingLines.length === 0) {
      return []
    }

    const countryCode = context.address?.country_code?.toLowerCase() ?? ""
    if (!countryCode) {
      return this.computeConfiguredRateFallback(itemLines, shippingLines)
    }

    const apiKey = (this.options_.apiKey ?? process.env.STRIPE_API_KEY ?? "").trim()
    if (!isRealStripeApiKey(apiKey)) {
      this.logger_?.warn(
        `[StripeTax] STRIPE_API_KEY not configured; falling back to regional tax rates for ${countryCode.toUpperCase()}.`
      )
      return this.computeConfiguredRateFallback(itemLines, shippingLines)
    }

    const currency =
      itemLines[0]?.line_item.currency_code ??
      shippingLines[0]?.shipping_line.currency_code ??
      (countryCode === "gb" ? "gbp" : countryCode === "in" ? "inr" : "usd")

    const timeoutMs = this.options_.timeoutMs ?? DEFAULT_STRIPE_TAX_TIMEOUT_MS
    const defaultTaxCode =
      this.options_.defaultTaxCode ?? DEFAULT_SUPPLEMENT_TAX_CODE
    const fetchImpl: StripeTaxFetchLike =
      this.options_.fetchImpl ?? ((url, init) => fetch(url, init))

    const body = buildStripeTaxRequestParams({
      currency,
      address: context.address,
      itemLines,
      shippingLines,
      defaultTaxCode,
    })

    try {
      const outcome = await executeResilientFetch(
        fetchImpl,
        "https://api.stripe.com/v1/tax/calculations",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: body.toString(),
        },
        {
          provider: "stripe-tax",
          timeoutMs,
          maxAttempts:
            this.options_.maxAttempts ?? DEFAULT_STRIPE_TAX_MAX_ATTEMPTS,
          baseDelayMs:
            this.options_.baseDelayMs ?? DEFAULT_STRIPE_TAX_BASE_DELAY_MS,
          sleepFn: this.options_.sleepFn,
        }
      )

      const calc = JSON.parse(outcome.value.text) as StripeTaxCalculationResponse
      const fallbackLabel = resolveRegionalTaxLabel(countryCode)
      const results: (ItemTaxLineDTO | ShippingTaxLineDTO)[] = []

      for (const stripeItem of calc.line_items?.data ?? []) {
        const matchedMedusaLine =
          itemLines.find((l) => l.line_item.id === stripeItem.reference) ??
          itemLines[0]
        if (!matchedMedusaLine) {
          continue
        }

        const matchedRate = matchedMedusaLine.rates[0]
        const breakdown = stripeItem.tax_breakdown ?? []

        if (breakdown.length > 0) {
          for (const part of breakdown) {
            const pctDecimal = Number(
              part.tax_rate_details?.percentage_decimal ?? "NaN"
            )
            const computedPct = Number.isFinite(pctDecimal)
              ? pctDecimal
              : stripeItem.amount > 0
                ? Math.round((part.amount / stripeItem.amount) * 10000) / 100
                : 0

            results.push({
              ...(matchedRate?.id ? { rate_id: matchedRate.id } : {}),
              rate: computedPct,
              name:
                part.tax_rate_details?.display_name ??
                matchedRate?.name ??
                fallbackLabel.name,
              code:
                part.tax_rate_details?.tax_type?.toUpperCase() ??
                matchedRate?.code ??
                fallbackLabel.code,
              line_item_id: matchedMedusaLine.line_item.id,
              provider_id: this.getIdentifier(),
            })
          }
        } else {
          const pct =
            stripeItem.amount > 0
              ? Math.round((stripeItem.amount_tax / stripeItem.amount) * 10000) /
                100
              : 0
          results.push({
            ...(matchedRate?.id ? { rate_id: matchedRate.id } : {}),
            rate: pct,
            name: matchedRate?.name ?? fallbackLabel.name,
            code: matchedRate?.code ?? fallbackLabel.code,
            line_item_id: matchedMedusaLine.line_item.id,
            provider_id: this.getIdentifier(),
          })
        }
      }

      if (shippingLines.length > 0 && calc.shipping_cost) {
        const shipLine = shippingLines[0]
        const matchedShipRate = shipLine.rates[0]
        const shipBreakdown = calc.shipping_cost.tax_breakdown ?? []
        const firstPart = shipBreakdown[0]
        const shipPctDecimal = Number(
          firstPart?.tax_rate_details?.percentage_decimal ?? "NaN"
        )
        const shipPct = Number.isFinite(shipPctDecimal)
          ? shipPctDecimal
          : calc.shipping_cost.amount > 0
            ? Math.round(
                (calc.shipping_cost.amount_tax / calc.shipping_cost.amount) *
                  10000
              ) / 100
            : 0

        results.push({
          ...(matchedShipRate?.id ? { rate_id: matchedShipRate.id } : {}),
          rate: shipPct,
          name:
            firstPart?.tax_rate_details?.display_name ??
            matchedShipRate?.name ??
            fallbackLabel.name,
          code:
            firstPart?.tax_rate_details?.tax_type?.toUpperCase() ??
            matchedShipRate?.code ??
            fallbackLabel.code,
          shipping_line_id: shipLine.shipping_line.id,
          provider_id: this.getIdentifier(),
        })
      }

      return results
    } catch (err) {
      this.logger_?.warn(
        `[StripeTax] Calculation failed for ${countryCode.toUpperCase()}, falling back to configured rates: ${
          err instanceof Error ? err.message : String(err)
        }`
      )
      return this.computeConfiguredRateFallback(itemLines, shippingLines)
    }
  }
}
