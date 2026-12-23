import {
  executeResilientFetch,
  type AdapterFetchLike,
} from "./resilience"

export const DEFAULT_PLACES_TIMEOUT_MS = 3000
export const DEFAULT_PLACES_MAX_ATTEMPTS = 2
export const DEFAULT_PLACES_BASE_DELAY_MS = 150

export type PlacesPrediction = {
  place_id: string
  description: string
  main_text: string
  secondary_text: string
}

export type PlacesAutocompleteResult = {
  predictions: PlacesPrediction[]
  provider: "places"
  attempts: number
  fallback_used: boolean
  fallback_reason?: string
}

export type NormalizedPostalAddress = {
  address_1: string
  address_2?: string | null
  city: string
  province?: string | null
  postal_code: string
  country_code: string
  formatted_address?: string
}

export type AddressValidationResult = {
  valid: boolean
  normalized: NormalizedPostalAddress
  issues: string[]
  source: "places" | "structural_fallback"
  fallback_used: boolean
  fallback_reason?: string
  attempts: number
}

const COUNTRY_POSTAL_REGEX: Record<string, RegExp> = {
  us: /^\d{5}(-\d{4})?$/,
  gb: /^[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2}$/i,
  in: /^\d{6}$/,
}

/**
 * Resolves Google Places API configuration without returning secrets to callers.
 */
export function resolvePlacesConfig(overrideKey?: string): {
  configured: boolean
  apiKey: string
  endpoint: string
} {
  const apiKey = (
    overrideKey ??
    process.env.GOOGLE_PLACES_API_KEY ??
    process.env.GOOGLE_PLACES_RESTRICTED_KEY ??
    ""
  ).trim()

  return {
    configured: Boolean(apiKey && !apiKey.includes("placeholder")),
    apiKey,
    endpoint: "https://places.googleapis.com/v1",
  }
}

/**
 * Validates address structure and country-specific postal formats locally as the
 * documented fallback when Google Places is unconfigured or unavailable.
 */
export function validateAddressStructurally(
  address: NormalizedPostalAddress
): { valid: boolean; issues: string[]; normalized: NormalizedPostalAddress } {
  const normalized: NormalizedPostalAddress = {
    address_1: address.address_1.trim(),
    address_2: address.address_2?.trim() || null,
    city: address.city.trim(),
    province: address.province?.trim() || null,
    postal_code: address.postal_code.trim(),
    country_code: address.country_code.trim().toLowerCase(),
  }

  const issues: string[] = []
  if (normalized.address_1.length < 3) {
    issues.push("Street address must be at least 3 characters.")
  }
  if (normalized.city.length < 2) {
    issues.push("City is required.")
  }
  if (!/^[a-z]{2}$/.test(normalized.country_code)) {
    issues.push("Country code must be a 2-letter ISO code (e.g. us, gb, in).")
  } else {
    const postalRegex = COUNTRY_POSTAL_REGEX[normalized.country_code]
    if (postalRegex && !postalRegex.test(normalized.postal_code)) {
      issues.push(
        `Postal code '${normalized.postal_code}' does not match expected format for ${normalized.country_code.toUpperCase()}.`
      )
    } else if (!normalized.postal_code) {
      issues.push("Postal code is required.")
    }
  }

  return {
    valid: issues.length === 0,
    issues,
    normalized,
  }
}

/**
 * Queries Google Places Autocomplete v1 with timeout + exponential backoff retries,
 * falling back cleanly to empty predictions so checkout never blocks manual address entry.
 */
export async function autocompletePlacesAddresses(
  params: {
    input: string
    country_code?: string
    session_token?: string
  },
  opts: {
    apiKey?: string
    timeoutMs?: number
    maxAttempts?: number
    baseDelayMs?: number
    sleepFn?: (ms: number) => Promise<void>
    fetchImpl?: AdapterFetchLike
  } = {}
): Promise<PlacesAutocompleteResult> {
  const cfg = resolvePlacesConfig(opts.apiKey)
  const cleanQuery = params.input.trim()

  if (cleanQuery.length < 3) {
    return {
      predictions: [],
      provider: "places",
      attempts: 0,
      fallback_used: false,
    }
  }

  if (!cfg.configured) {
    return {
      predictions: [],
      provider: "places",
      attempts: 0,
      fallback_used: true,
      fallback_reason:
        "GOOGLE_PLACES_API_KEY is not configured; using manual address entry.",
    }
  }

  const fetchImpl = opts.fetchImpl ?? ((url, init) => fetch(url, init))

  try {
    const outcome = await executeResilientFetch(
      fetchImpl,
      `${cfg.endpoint}/places:autocomplete`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": cfg.apiKey,
        },
        body: JSON.stringify({
          input: cleanQuery,
          ...(params.country_code
            ? { includedRegionCodes: [params.country_code.toUpperCase()] }
            : {}),
          ...(params.session_token ? { sessionToken: params.session_token } : {}),
        }),
      },
      {
        provider: "places",
        timeoutMs: opts.timeoutMs ?? DEFAULT_PLACES_TIMEOUT_MS,
        maxAttempts: opts.maxAttempts ?? DEFAULT_PLACES_MAX_ATTEMPTS,
        baseDelayMs: opts.baseDelayMs ?? DEFAULT_PLACES_BASE_DELAY_MS,
        sleepFn: opts.sleepFn,
      }
    )

    const parsed = outcome.value.text
      ? (JSON.parse(outcome.value.text) as {
          suggestions?: Array<{
            placePrediction?: {
              placeId?: string
              text?: { text?: string }
              structuredFormat?: {
                mainText?: { text?: string }
                secondaryText?: { text?: string }
              }
            }
          }>
        })
      : {}

    const predictions: PlacesPrediction[] = (parsed.suggestions ?? [])
      .map((s) => s.placePrediction)
      .filter((p): p is NonNullable<typeof p> => Boolean(p?.placeId))
      .map((p) => ({
        place_id: p.placeId ?? "",
        description: p.text?.text ?? "",
        main_text: p.structuredFormat?.mainText?.text ?? p.text?.text ?? "",
        secondary_text: p.structuredFormat?.secondaryText?.text ?? "",
      }))

    return {
      predictions,
      provider: "places",
      attempts: outcome.attempts,
      fallback_used: false,
    }
  } catch (err) {
    return {
      predictions: [],
      provider: "places",
      attempts: opts.maxAttempts ?? DEFAULT_PLACES_MAX_ATTEMPTS,
      fallback_used: true,
      fallback_reason: err instanceof Error ? err.message : String(err),
    }
  }
}

/**
 * Validates and enriches a checkout shipping address via Google Places Details when a
 * `place_id` and API key are provided, falling back to structural validation on error/timeout.
 */
export async function validateCheckoutAddressWithPlaces(
  params: {
    place_id?: string
    address: NormalizedPostalAddress
  },
  opts: {
    apiKey?: string
    timeoutMs?: number
    maxAttempts?: number
    baseDelayMs?: number
    sleepFn?: (ms: number) => Promise<void>
    fetchImpl?: AdapterFetchLike
  } = {}
): Promise<AddressValidationResult> {
  const cfg = resolvePlacesConfig(opts.apiKey)
  const structural = validateAddressStructurally(params.address)

  if (!cfg.configured || !params.place_id?.trim()) {
    return {
      valid: structural.valid,
      normalized: structural.normalized,
      issues: structural.issues,
      source: "structural_fallback",
      fallback_used: Boolean(params.place_id && !cfg.configured),
      fallback_reason:
        params.place_id && !cfg.configured
          ? "GOOGLE_PLACES_API_KEY not configured; validated structurally."
          : undefined,
      attempts: 0,
    }
  }

  const fetchImpl = opts.fetchImpl ?? ((url, init) => fetch(url, init))

  try {
    const outcome = await executeResilientFetch(
      fetchImpl,
      `${cfg.endpoint}/places/${encodeURIComponent(params.place_id.trim())}`,
      {
        method: "GET",
        headers: {
          "X-Goog-Api-Key": cfg.apiKey,
          "X-Goog-FieldMask": "id,formattedAddress,addressComponents",
        },
      },
      {
        provider: "places",
        timeoutMs: opts.timeoutMs ?? DEFAULT_PLACES_TIMEOUT_MS,
        maxAttempts: opts.maxAttempts ?? DEFAULT_PLACES_MAX_ATTEMPTS,
        baseDelayMs: opts.baseDelayMs ?? DEFAULT_PLACES_BASE_DELAY_MS,
        sleepFn: opts.sleepFn,
      }
    )

    const parsed = outcome.value.text
      ? (JSON.parse(outcome.value.text) as {
          formattedAddress?: string
          addressComponents?: Array<{
            longText?: string
            shortText?: string
            types?: string[]
          }>
        })
      : {}

    const components = parsed.addressComponents ?? []
    const findComponent = (type: string, short = false): string | undefined => {
      const hit = components.find((c) => c.types?.includes(type))
      return short ? hit?.shortText : hit?.longText
    }

    const streetNumber = findComponent("street_number")
    const route = findComponent("route")
    const resolvedAddress1 =
      [streetNumber, route].filter(Boolean).join(" ").trim() ||
      structural.normalized.address_1
    const resolvedCity =
      findComponent("locality") ??
      findComponent("postal_town") ??
      structural.normalized.city
    const resolvedProvince =
      findComponent("administrative_area_level_1", true) ??
      structural.normalized.province
    const resolvedPostal =
      findComponent("postal_code") ?? structural.normalized.postal_code
    const resolvedCountry =
      findComponent("country", true)?.toLowerCase() ??
      structural.normalized.country_code

    const enriched = validateAddressStructurally({
      ...structural.normalized,
      address_1: resolvedAddress1,
      city: resolvedCity,
      province: resolvedProvince,
      postal_code: resolvedPostal,
      country_code: resolvedCountry,
      formatted_address: parsed.formattedAddress,
    })

    return {
      valid: enriched.valid,
      normalized: {
        ...enriched.normalized,
        ...(parsed.formattedAddress
          ? { formatted_address: parsed.formattedAddress }
          : {}),
      },
      issues: enriched.issues,
      source: "places",
      fallback_used: false,
      attempts: outcome.attempts,
    }
  } catch (err) {
    return {
      valid: structural.valid,
      normalized: structural.normalized,
      issues: structural.issues,
      source: "structural_fallback",
      fallback_used: true,
      fallback_reason: err instanceof Error ? err.message : String(err),
      attempts: opts.maxAttempts ?? DEFAULT_PLACES_MAX_ATTEMPTS,
    }
  }
}
