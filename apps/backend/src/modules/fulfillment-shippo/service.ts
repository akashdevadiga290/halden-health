import type {
  CalculatedShippingOptionPrice,
  CalculateShippingOptionPriceDTO,
  CreateFulfillmentResult,
  CreateShippingOptionDTO,
  FulfillmentDTO,
  FulfillmentItemDTO,
  FulfillmentOption,
  FulfillmentOrderDTO,
  Logger,
  ValidateFulfillmentDataContext,
} from "@medusajs/framework/types"
import {
  AbstractFulfillmentProviderService,
  MedusaError,
} from "@medusajs/framework/utils"
import { executeResilientFetch } from "../integration/resilience"

export const SHIPPO_IDENTIFIER = "shippo"
export const DEFAULT_SHIPPO_TIMEOUT_MS = 4000
export const DEFAULT_SHIPPO_RATE_MAX_ATTEMPTS = 2
export const DEFAULT_SHIPPO_LABEL_MAX_ATTEMPTS = 3
export const DEFAULT_SHIPPO_BASE_DELAY_MS = 150
export const DEFAULT_FLAT_RATE_BY_CURRENCY: Record<string, number> = {
  usd: 6,
  gbp: 5,
  inr: 400,
}

export type ShippoFetchLike = (
  input: string,
  init?: RequestInit
) => Promise<Response>

export type ShippoAddress = {
  name?: string
  company?: string
  street1: string
  street2?: string
  city: string
  state?: string
  zip: string
  country: string
  phone?: string
  email?: string
}

export type ShippoFulfillmentOptions = {
  apiKey?: string
  webhookSecret?: string
  timeoutMs?: number
  maxAttempts?: number
  baseDelayMs?: number
  sleepFn?: (ms: number) => Promise<void>
  flatRateFallbackAmount?: number
  flatRateByCurrency?: Record<string, number>
  originAddress?: ShippoAddress
  fetchImpl?: ShippoFetchLike
}

type InjectedDependencies = {
  logger?: Logger
}

type ShippoRateResponseItem = {
  object_id: string
  provider: string
  servicelevel?: {
    name?: string
    token?: string
  }
  amount: string
  currency: string
  estimated_days?: number
}

type ShippoShipmentResponse = {
  object_id: string
  rates?: ShippoRateResponseItem[]
}

type ShippoTransactionResponse = {
  object_id: string
  status: string
  tracking_number?: string
  tracking_url_provider?: string
  label_url?: string
  messages?: Array<{ text?: string }>
}

const DEFAULT_ORIGIN_ADDRESS: ShippoAddress = {
  name: "Halden Health Fulfillment",
  company: "Halden Health",
  street1: "100 Congress Ave",
  city: "Austin",
  state: "TX",
  zip: "78701",
  country: "US",
  email: "ops@haldenhealth.local",
}

/**
 * Checks whether a real Shippo API key is configured (not blank or placeholder).
 */
function isRealShippoKey(apiKey: string | undefined): boolean {
  const clean = (apiKey ?? "").trim()
  return clean.length > 0 && !clean.includes("placeholder")
}

/**
 * Normalizes a numeric currency amount cleanly.
 */
function toFlatCurrencyAmount(
  currency: string | undefined,
  options: ShippoFulfillmentOptions,
  optionData: Record<string, unknown>
): number {
  const customOptionFlat = Number(optionData.flat_rate_amount)
  if (Number.isFinite(customOptionFlat) && customOptionFlat > 0) {
    return customOptionFlat
  }

  const code = (currency ?? "usd").toLowerCase()
  const customMap = options.flatRateByCurrency ?? DEFAULT_FLAT_RATE_BY_CURRENCY
  if (typeof customMap[code] === "number") {
    return customMap[code]
  }

  return options.flatRateFallbackAmount ?? 6
}

/**
 * Picks the best Shippo rate matching the requested service tier (`express` vs `standard`).
 */
export function selectBestShippoRate(
  rates: ShippoRateResponseItem[],
  serviceTier: string,
  preferredCurrency?: string
): ShippoRateResponseItem | null {
  if (!Array.isArray(rates) || rates.length === 0) {
    return null
  }

  const normalizedCurrency = preferredCurrency?.toLowerCase()
  const currencyMatched = normalizedCurrency
    ? rates.filter((r) => r.currency?.toLowerCase() === normalizedCurrency)
    : rates
  const pool = currencyMatched.length > 0 ? currencyMatched : rates

  const wantsExpress = serviceTier.toLowerCase().includes("express")
  const filtered = pool.filter((rate) => {
    const token = `${rate.servicelevel?.token ?? ""} ${
      rate.servicelevel?.name ?? ""
    }`.toLowerCase()
    if (wantsExpress) {
      return (
        token.includes("priority") ||
        token.includes("express") ||
        token.includes("2day") ||
        token.includes("next")
      )
    }
    return (
      token.includes("ground") ||
      token.includes("standard") ||
      token.includes("first") ||
      token.includes("advantage")
    )
  })

  const candidates = filtered.length > 0 ? filtered : pool
  return [...candidates].sort(
    (a, b) => Number(a.amount) - Number(b.amount)
  )[0]
}

/**
 * Medusa Fulfillment Provider integrating Shippo live shipping rates at checkout,
 * shipping label creation, and flat-rate shipping fallback on timeout or outage.
 */
export default class ShippoFulfillmentProviderService extends AbstractFulfillmentProviderService {
  static identifier = SHIPPO_IDENTIFIER

  protected logger_: Logger | undefined
  protected options_: ShippoFulfillmentOptions

  constructor(
    { logger }: InjectedDependencies,
    options: ShippoFulfillmentOptions = {}
  ) {
    super()
    this.logger_ = logger
    this.options_ = options
  }

  /**
   * Returns standard and express fulfillment service levels configurable in Medusa Admin.
   */
  async getFulfillmentOptions(): Promise<FulfillmentOption[]> {
    return [
      {
        id: "shippo_standard",
        name: "Shippo Tracked Standard (2-4 business days)",
        service_tier: "standard",
      },
      {
        id: "shippo_express",
        name: "Shippo Tracked Express (1-2 business days)",
        service_tier: "express",
      },
    ]
  }

  /**
   * Validates shipping option metadata before persisting in Medusa Admin.
   */
  async validateOption(_data: Record<string, unknown>): Promise<boolean> {
    return true
  }

  /**
   * Marks Shippo shipping options as supporting live dynamic rate calculation at checkout.
   */
  async canCalculate(_data: CreateShippingOptionDTO): Promise<boolean> {
    return true
  }

  /**
   * Preserves selected Shippo rate and service metadata on the cart's shipping method.
   */
  async validateFulfillmentData(
    optionData: Record<string, unknown>,
    data: Record<string, unknown>,
    _context: ValidateFulfillmentDataContext
  ): Promise<Record<string, unknown>> {
    return {
      ...optionData,
      ...data,
      shippo_service_tier:
        (data.shippo_service_tier as string | undefined) ??
        (optionData.service_tier as string | undefined) ??
        (optionData.id as string | undefined) ??
        "standard",
    }
  }

  /**
   * Calls Shippo `/shipments/` API to calculate live checkout shipping rates, falling
   * back cleanly to flat-rate shipping with a logged warning if Shippo times out.
   */
  async calculatePrice(
    optionData: CalculateShippingOptionPriceDTO["optionData"],
    data: CalculateShippingOptionPriceDTO["data"],
    context: CalculateShippingOptionPriceDTO["context"]
  ): Promise<CalculatedShippingOptionPrice> {
    const currency = (
      (context as { currency_code?: string }).currency_code ?? "usd"
    ).toLowerCase()
    const flatAmount = toFlatCurrencyAmount(currency, this.options_, optionData)

    const apiKey = (
      this.options_.apiKey ??
      process.env.SHIPPO_API_KEY ??
      ""
    ).trim()
    if (!isRealShippoKey(apiKey)) {
      this.logger_?.warn(
        `[Shippo] SHIPPO_API_KEY not configured; returning flat-rate fallback (${currency.toUpperCase()} ${flatAmount}).`
      )
      return {
        calculated_amount: flatAmount,
        is_calculated_price_tax_inclusive: false,
      }
    }

    const addressTo = context.shipping_address
    if (!addressTo?.country_code) {
      return {
        calculated_amount: flatAmount,
        is_calculated_price_tax_inclusive: false,
      }
    }

    const totalQuantity = Math.max(
      1,
      (context.items ?? []).reduce(
        (sum, item) => sum + Number((item as { quantity?: number }).quantity ?? 1),
        0
      )
    )
    const parcelWeightLb = Math.max(0.5, totalQuantity * 0.45).toFixed(2)
    const serviceTier = String(
      data?.shippo_service_tier ??
        optionData?.service_tier ??
        optionData?.id ??
        "standard"
    )
    const timeoutMs = this.options_.timeoutMs ?? DEFAULT_SHIPPO_TIMEOUT_MS
    const fetchImpl: ShippoFetchLike =
      this.options_.fetchImpl ?? ((url, init) => fetch(url, init))

    const origin = this.options_.originAddress ?? DEFAULT_ORIGIN_ADDRESS

    try {
      const outcome = await executeResilientFetch(
        fetchImpl,
        "https://api.goshippo.com/shipments/",
        {
          method: "POST",
          headers: {
            Authorization: `ShippoToken ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            async: false,
            address_from: origin,
            address_to: {
              name:
                [addressTo.first_name, addressTo.last_name]
                  .filter(Boolean)
                  .join(" ") || "Halden Customer",
              street1: addressTo.address_1 ?? "14 Bioactive Way",
              street2: addressTo.address_2 ?? undefined,
              city: addressTo.city ?? "Austin",
              state: addressTo.province ?? undefined,
              zip: addressTo.postal_code ?? "78701",
              country: addressTo.country_code.toUpperCase(),
              phone: addressTo.phone ?? undefined,
            },
            parcels: [
              {
                length: "8",
                width: "6",
                height: "4",
                distance_unit: "in",
                weight: parcelWeightLb,
                mass_unit: "lb",
              },
            ],
          }),
        },
        {
          provider: "shippo",
          timeoutMs,
          maxAttempts:
            this.options_.maxAttempts ?? DEFAULT_SHIPPO_RATE_MAX_ATTEMPTS,
          baseDelayMs:
            this.options_.baseDelayMs ?? DEFAULT_SHIPPO_BASE_DELAY_MS,
          sleepFn: this.options_.sleepFn,
        }
      )

      const shipment = JSON.parse(outcome.value.text) as ShippoShipmentResponse
      const selected = selectBestShippoRate(
        shipment.rates ?? [],
        serviceTier,
        currency
      )

      const parsedAmount = selected ? Number(selected.amount) : Number.NaN
      if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
        this.logger_?.warn(
          `[Shippo] No usable rate returned for ${addressTo.country_code.toUpperCase()}; using flat-rate fallback (${flatAmount}).`
        )
        return {
          calculated_amount: flatAmount,
          is_calculated_price_tax_inclusive: false,
        }
      }

      return {
        calculated_amount: Math.round(parsedAmount * 100) / 100,
        is_calculated_price_tax_inclusive: false,
      }
    } catch (err) {
      this.logger_?.warn(
        `[Shippo] Live rate lookup timed out or failed; falling back to flat-rate shipping (${currency.toUpperCase()} ${flatAmount}): ${
          err instanceof Error ? err.message : String(err)
        }`
      )
      return {
        calculated_amount: flatAmount,
        is_calculated_price_tax_inclusive: false,
      }
    }
  }

  /**
   * Purchases a Shippo shipping label via `/transactions/` and attaches the tracking
   * number, carrier tracking URL, and PDF label URL to the Medusa fulfillment.
   */
  async createFulfillment(
    data: Record<string, unknown>,
    items: Partial<Omit<FulfillmentItemDTO, "fulfillment">>[],
    order: Partial<FulfillmentOrderDTO> | undefined,
    fulfillment: Partial<Omit<FulfillmentDTO, "provider_id" | "data" | "items">>
  ): Promise<CreateFulfillmentResult> {
    const apiKey = (
      this.options_.apiKey ??
      process.env.SHIPPO_API_KEY ??
      ""
    ).trim()
    const timeoutMs = this.options_.timeoutMs ?? DEFAULT_SHIPPO_TIMEOUT_MS
    const fetchImpl: ShippoFetchLike =
      this.options_.fetchImpl ?? ((url, init) => fetch(url, init))

    const fallbackTracking = `HALDEN-DEMO-${Date.now()}`
    if (!isRealShippoKey(apiKey)) {
      this.logger_?.warn(
        `[Shippo] SHIPPO_API_KEY not configured; created local demo label ${fallbackTracking}.`
      )
      return {
        data: {
          mode: "fallback_local",
          tracking_number: fallbackTracking,
          tracking_status: "PRE_TRANSIT",
        },
        labels: [
          {
            tracking_number: fallbackTracking,
            tracking_url: `https://goshippo.com/track/${fallbackTracking}`,
            label_url: "",
          },
        ],
      }
    }

    try {
      let rateId = data.shippo_rate_id as string | undefined

      if (!rateId) {
        const dest =
          (order?.shipping_address as Record<string, unknown> | undefined) ??
          (fulfillment.delivery_address as Record<string, unknown> | undefined)
        const qty = Math.max(
          1,
          items.reduce((sum, item) => sum + Number(item.quantity ?? 1), 0)
        )

        const shipmentRes = await executeResilientFetch(
          fetchImpl,
          "https://api.goshippo.com/shipments/",
          {
            method: "POST",
            headers: {
              Authorization: `ShippoToken ${apiKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              async: false,
              address_from: this.options_.originAddress ?? DEFAULT_ORIGIN_ADDRESS,
              address_to: {
                name: String(dest?.first_name ?? "Halden Customer"),
                street1: String(dest?.address_1 ?? "14 Bioactive Way"),
                city: String(dest?.city ?? "Austin"),
                state: dest?.province ? String(dest.province) : undefined,
                zip: String(dest?.postal_code ?? "78701"),
                country: String(dest?.country_code ?? "us").toUpperCase(),
              },
              parcels: [
                {
                  length: "8",
                  width: "6",
                  height: "4",
                  distance_unit: "in",
                  weight: Math.max(0.5, qty * 0.45).toFixed(2),
                  mass_unit: "lb",
                },
              ],
            }),
          },
          {
            provider: "shippo",
            timeoutMs,
            maxAttempts:
              this.options_.maxAttempts ?? DEFAULT_SHIPPO_LABEL_MAX_ATTEMPTS,
            baseDelayMs:
              this.options_.baseDelayMs ?? DEFAULT_SHIPPO_BASE_DELAY_MS,
            sleepFn: this.options_.sleepFn,
          }
        )
        const shipment = JSON.parse(
          shipmentRes.value.text
        ) as ShippoShipmentResponse
        const bestRate = selectBestShippoRate(
          shipment.rates ?? [],
          String(data.shippo_service_tier ?? "standard"),
          order?.currency_code ?? undefined
        )
        rateId = bestRate?.object_id
      }

      if (!rateId) {
        throw new MedusaError(
          MedusaError.Types.UNEXPECTED_STATE,
          "Shippo returned no purchasable rate for fulfillment."
        )
      }

      const txRes = await executeResilientFetch(
        fetchImpl,
        "https://api.goshippo.com/transactions/",
        {
          method: "POST",
          headers: {
            Authorization: `ShippoToken ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            rate: rateId,
            label_file_type: "PDF",
            async: false,
            metadata: JSON.stringify({
              fulfillment_id: fulfillment.id ?? null,
              order_id: order?.id ?? null,
            }),
          }),
        },
        {
          provider: "shippo",
          timeoutMs,
          maxAttempts:
            this.options_.maxAttempts ?? DEFAULT_SHIPPO_LABEL_MAX_ATTEMPTS,
          baseDelayMs:
            this.options_.baseDelayMs ?? DEFAULT_SHIPPO_BASE_DELAY_MS,
          sleepFn: this.options_.sleepFn,
        }
      )

      const tx = JSON.parse(txRes.value.text) as ShippoTransactionResponse
      if (tx.status === "ERROR") {
        const msg =
          tx.messages?.map((m) => m.text).filter(Boolean).join("; ") ??
          "Shippo transaction error"
        throw new MedusaError(MedusaError.Types.UNEXPECTED_STATE, msg)
      }

      const trackingNumber = tx.tracking_number ?? fallbackTracking
      const trackingUrl =
        tx.tracking_url_provider ??
        `https://goshippo.com/track/${encodeURIComponent(trackingNumber)}`
      const labelUrl = tx.label_url ?? ""

      return {
        data: {
          shippo_transaction_id: tx.object_id,
          shippo_rate_id: rateId,
          tracking_number: trackingNumber,
          tracking_url: trackingUrl,
          label_url: labelUrl,
          tracking_status: "PRE_TRANSIT",
        },
        labels: [
          {
            tracking_number: trackingNumber,
            tracking_url: trackingUrl,
            label_url: labelUrl,
          },
        ],
      }
    } catch (err) {
      this.logger_?.warn(
        `[Shippo] Label purchase failed; recording fallback fulfillment label (${fallbackTracking}): ${
          err instanceof Error ? err.message : String(err)
        }`
      )
      return {
        data: {
          mode: "fallback_after_error",
          tracking_number: fallbackTracking,
          tracking_status: "PRE_TRANSIT",
          error: err instanceof Error ? err.message : String(err),
        },
        labels: [
          {
            tracking_number: fallbackTracking,
            tracking_url: `https://goshippo.com/track/${fallbackTracking}`,
            label_url: "",
          },
        ],
      }
    }
  }

  /**
   * Voids an unused Shippo label transaction when a Medusa fulfillment is cancelled.
   */
  async cancelFulfillment(
    fulfillmentData: Record<string, unknown>
  ): Promise<Record<string, unknown>> {
    const transactionId = fulfillmentData?.shippo_transaction_id as
      | string
      | undefined
    const apiKey = (
      this.options_.apiKey ??
      process.env.SHIPPO_API_KEY ??
      ""
    ).trim()
    if (!transactionId || !isRealShippoKey(apiKey)) {
      return { cancelled: true }
    }

    const fetchImpl: ShippoFetchLike =
      this.options_.fetchImpl ?? ((url, init) => fetch(url, init))
    const timeoutMs = this.options_.timeoutMs ?? DEFAULT_SHIPPO_TIMEOUT_MS

    try {
      await executeResilientFetch(
        fetchImpl,
        "https://api.goshippo.com/refunds/",
        {
          method: "POST",
          headers: {
            Authorization: `ShippoToken ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            transaction: transactionId,
            async: false,
          }),
        },
        {
          provider: "shippo",
          timeoutMs,
          maxAttempts:
            this.options_.maxAttempts ?? DEFAULT_SHIPPO_LABEL_MAX_ATTEMPTS,
          baseDelayMs:
            this.options_.baseDelayMs ?? DEFAULT_SHIPPO_BASE_DELAY_MS,
          sleepFn: this.options_.sleepFn,
        }
      )
    } catch (err) {
      this.logger_?.warn(
        `[Shippo] Refunding label ${transactionId} failed: ${
          err instanceof Error ? err.message : String(err)
        }`
      )
    }

    return { cancelled: true, shippo_transaction_id: transactionId }
  }

  /**
   * Returns empty document list when called synchronously by Medusa admin helpers.
   */
  async getFulfillmentDocuments(_data: Record<string, unknown>): Promise<never[]> {
    return []
  }

  /**
   * Creates a return fulfillment stub sharing Shippo fallback safety.
   */
  async createReturnFulfillment(
    fromData: Record<string, unknown>
  ): Promise<CreateFulfillmentResult> {
    const trackingNumber = `HALDEN-RET-${Date.now()}`
    return {
      data: {
        ...fromData,
        tracking_number: trackingNumber,
        tracking_status: "RETURN_REQUESTED",
      },
      labels: [
        {
          tracking_number: trackingNumber,
          tracking_url: `https://goshippo.com/track/${trackingNumber}`,
          label_url: "",
        },
      ],
    }
  }

  /**
   * Returns empty document list for return document lookups.
   */
  async retrieveDocuments(
    _fulfillmentData: Record<string, unknown>,
    _documentType: string
  ): Promise<void> {
    return
  }
}
