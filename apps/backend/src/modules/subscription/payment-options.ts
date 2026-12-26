export type CheckoutPaymentMethodId =
  | "stripe_card"
  | "stripe_apple_pay"
  | "stripe_google_pay"
  | "stripe_link"
  | "stripe_klarna"
  | "paypal_wallet"
  | "paypal_paylater"
  | "razorpay_card"
  | "razorpay_upi"
  | "razorpay_netbanking"
  | "system_default"

export type CheckoutPaymentOption = {
  id: CheckoutPaymentMethodId
  provider_id: string
  gateway: "stripe" | "paypal" | "razorpay" | "system"
  label: string
  description: string
  flow_type: "payment_element" | "paypal_buttons" | "razorpay_checkout" | "manual"
  funding_source?: string
  supports_subscription: boolean
  requires_consent: boolean
  consent_text: string | null
  available: boolean
  hidden_reason: string | null
}

export type CartPaymentOptionsResult = {
  cart_id: string
  region_id: string | null
  region_name: string | null
  currency_code: string
  country_codes: string[]
  region_providers: string[]
  has_subscription: boolean
  methods: CheckoutPaymentOption[]
  hidden_methods: CheckoutPaymentOption[]
  all_methods: CheckoutPaymentOption[]
}

type PaymentMethodDefinition = Omit<
  CheckoutPaymentOption,
  "available" | "hidden_reason"
> & {
  non_subscription_reason: string | null
}

const STRIPE_METHODS: PaymentMethodDefinition[] = [
  {
    id: "stripe_card",
    provider_id: "pp_stripe_stripe",
    gateway: "stripe",
    label: "Credit or debit card",
    description: "Visa, Mastercard, Amex (3D Secure supported)",
    flow_type: "payment_element",
    supports_subscription: true,
    requires_consent: true,
    consent_text:
      "Save my card with Stripe for recurring subscription renewals until cancelled.",
    non_subscription_reason: null,
  },
  {
    id: "stripe_apple_pay",
    provider_id: "pp_stripe_stripe",
    gateway: "stripe",
    label: "Apple Pay",
    description: "Express wallet via Stripe Payment Element",
    flow_type: "payment_element",
    supports_subscription: true,
    requires_consent: true,
    consent_text:
      "Authorize Apple Pay token storage for recurring renewals.",
    non_subscription_reason: null,
  },
  {
    id: "stripe_google_pay",
    provider_id: "pp_stripe_stripe",
    gateway: "stripe",
    label: "Google Pay",
    description: "Express wallet via Stripe Payment Element",
    flow_type: "payment_element",
    supports_subscription: true,
    requires_consent: true,
    consent_text:
      "Authorize Google Pay token storage for recurring renewals.",
    non_subscription_reason: null,
  },
  {
    id: "stripe_link",
    provider_id: "pp_stripe_stripe",
    gateway: "stripe",
    label: "Link by Stripe",
    description: "1-click saved checkout with Stripe Link",
    flow_type: "payment_element",
    supports_subscription: true,
    requires_consent: true,
    consent_text:
      "Save my Link payment method for recurring subscription deliveries.",
    non_subscription_reason: null,
  },
  {
    id: "stripe_klarna",
    provider_id: "pp_stripe_stripe",
    gateway: "stripe",
    label: "Klarna",
    description: "Pay in 3 or 4 interest-free instalments",
    flow_type: "payment_element",
    supports_subscription: false,
    requires_consent: false,
    consent_text: null,
    non_subscription_reason:
      "Klarna instalment financing is only available for one-time orders because it does not support recurring subscription renewals.",
  },
]

const PAYPAL_METHODS: PaymentMethodDefinition[] = [
  {
    id: "paypal_wallet",
    provider_id: "pp_paypal_paypal",
    gateway: "paypal",
    label: "PayPal",
    description: "Checkout and vault your PayPal account for renewals",
    flow_type: "paypal_buttons",
    funding_source: "paypal",
    supports_subscription: true,
    requires_consent: true,
    consent_text:
      "Vault my PayPal account with PayPal to pay for automatic subscription renewals.",
    non_subscription_reason: null,
  },
  {
    id: "paypal_paylater",
    provider_id: "pp_paypal_paypal",
    gateway: "paypal",
    label: "PayPal Pay Later",
    description: "Split your one-time order into PayPal instalments",
    flow_type: "paypal_buttons",
    funding_source: "paylater",
    supports_subscription: false,
    requires_consent: false,
    consent_text: null,
    non_subscription_reason:
      "PayPal Pay Later is limited to one-time purchases and cannot be vaulted for automatic subscription renewals.",
  },
]

const RAZORPAY_METHODS: PaymentMethodDefinition[] = [
  {
    id: "razorpay_card",
    provider_id: "pp_razorpay_razorpay",
    gateway: "razorpay",
    label: "Card (Razorpay)",
    description: "Domestic and international Visa, Mastercard, RuPay cards",
    flow_type: "razorpay_checkout",
    supports_subscription: true,
    requires_consent: true,
    consent_text:
      "Save my payment token with Razorpay for recurring subscription billing.",
    non_subscription_reason: null,
  },
  {
    id: "razorpay_upi",
    provider_id: "pp_razorpay_razorpay",
    gateway: "razorpay",
    label: "UPI",
    description: "Instant payment via UPI ID or QR app",
    flow_type: "razorpay_checkout",
    supports_subscription: false,
    requires_consent: false,
    consent_text: null,
    non_subscription_reason:
      "Standard UPI is only available for one-time orders because instant UPI transfers do not support automatic off-session subscription renewals.",
  },
  {
    id: "razorpay_netbanking",
    provider_id: "pp_razorpay_razorpay",
    gateway: "razorpay",
    label: "Net Banking",
    description: "Pay directly through supported Indian banks",
    flow_type: "razorpay_checkout",
    supports_subscription: false,
    requires_consent: false,
    consent_text: null,
    non_subscription_reason:
      "Net banking is a one-time bank redirect flow and cannot be billed automatically for subscription renewals.",
  },
]

const SYSTEM_DEFAULT_METHOD: PaymentMethodDefinition = {
  id: "system_default",
  provider_id: "pp_system_default",
  gateway: "system",
  label: "Test Manual Payment",
  description: "Local development fallback provider",
  flow_type: "manual",
  supports_subscription: true,
  requires_consent: true,
  consent_text: "Authorize recurring test charges in local development.",
  non_subscription_reason: null,
}

export const PAYMENT_ADAPTER_PROVIDER_IDS = {
  stripe: "pp_stripe_stripe",
  paypal: "pp_paypal_paypal",
  razorpay: "pp_razorpay_razorpay",
} as const

export type ToggleablePaymentAdapterId = keyof typeof PAYMENT_ADAPTER_PROVIDER_IDS

const KNOWN_GATEWAY_PROVIDER_IDS: readonly string[] = [
  PAYMENT_ADAPTER_PROVIDER_IDS.stripe,
  PAYMENT_ADAPTER_PROVIDER_IDS.paypal,
  PAYMENT_ADAPTER_PROVIDER_IDS.razorpay,
]

/**
 * Resolves enabled payment provider IDs for a region. Whenever non-system providers are
 * linked on the region (controlled globally from Admin Integrations toggles), every linked
 * gateway is returned regardless of country or currency. Falls back to regional defaults only
 * when a region has no linked non-system providers.
 */
export function resolveExpectedRegionProviders(input: {
  currency_code?: string | null
  country_codes?: string[]
  region_payment_providers?: string[]
}): string[] {
  const configured = Array.from(
    new Set((input.region_payment_providers ?? []).filter(Boolean))
  )
  const configuredNonSystem = configured.filter(
    (id) => id !== "pp_system_default"
  )

  if (configuredNonSystem.length > 0) {
    const orderedKnown = KNOWN_GATEWAY_PROVIDER_IDS.filter((id) =>
      configuredNonSystem.includes(id)
    )
    const extras = configuredNonSystem.filter(
      (id) => !KNOWN_GATEWAY_PROVIDER_IDS.includes(id)
    )
    return [...orderedKnown, ...extras]
  }

  const currency = (input.currency_code ?? "usd").toLowerCase()
  const countries = (input.country_codes ?? []).map((c) => c.toLowerCase())
  if (currency === "inr" || countries.includes("in")) {
    return [PAYMENT_ADAPTER_PROVIDER_IDS.razorpay]
  }
  return [
    PAYMENT_ADAPTER_PROVIDER_IDS.stripe,
    PAYMENT_ADAPTER_PROVIDER_IDS.paypal,
  ]
}

/**
 * Resolves available and hidden checkout payment methods for a cart given its region,
 * linked providers, and whether the cart contains any recurring subscription lines.
 */
export function buildCartPaymentOptions(input: {
  cart_id: string
  region_id?: string | null
  region_name?: string | null
  currency_code?: string | null
  country_codes?: string[]
  region_payment_providers?: string[]
  items?: Array<{ metadata?: Record<string, unknown> | null } | null>
}): CartPaymentOptionsResult {
  const currencyCode = (input.currency_code ?? "usd").toLowerCase()
  const countryCodes = (input.country_codes ?? []).map((c) => c.toLowerCase())
  const regionProviders = resolveExpectedRegionProviders({
    currency_code: currencyCode,
    country_codes: countryCodes,
    region_payment_providers: input.region_payment_providers,
  })

  const hasSubscription = (input.items ?? []).some((item) => {
    const meta = item?.metadata
    if (!meta) {
      return false
    }
    return (
      meta.purchase_type === "subscription" ||
      meta.is_subscription === true ||
      meta.billing_plan === "prepaid_3m"
    )
  })

  const definitions: PaymentMethodDefinition[] = []
  if (regionProviders.includes("pp_stripe_stripe")) {
    definitions.push(...STRIPE_METHODS)
  }
  if (regionProviders.includes("pp_paypal_paypal")) {
    definitions.push(...PAYPAL_METHODS)
  }
  if (regionProviders.includes("pp_razorpay_razorpay")) {
    definitions.push(...RAZORPAY_METHODS)
  }
  if (
    definitions.length === 0 ||
    input.region_payment_providers?.includes("pp_system_default")
  ) {
    if (definitions.length === 0) {
      definitions.push(SYSTEM_DEFAULT_METHOD)
    }
  }

  const allMethods: CheckoutPaymentOption[] = definitions.map((def) => {
    const isHidden = hasSubscription && !def.supports_subscription
    return {
      id: def.id,
      provider_id: def.provider_id,
      gateway: def.gateway,
      label: def.label,
      description: def.description,
      flow_type: def.flow_type,
      ...(def.funding_source ? { funding_source: def.funding_source } : {}),
      supports_subscription: def.supports_subscription,
      requires_consent: def.requires_consent,
      consent_text: def.consent_text,
      available: !isHidden,
      hidden_reason: isHidden
        ? def.non_subscription_reason ??
          "This payment method does not support recurring subscription renewals."
        : null,
    }
  })

  return {
    cart_id: input.cart_id,
    region_id: input.region_id ?? null,
    region_name: input.region_name ?? null,
    currency_code: currencyCode,
    country_codes: countryCodes,
    region_providers: regionProviders,
    has_subscription: hasSubscription,
    methods: allMethods.filter((m) => m.available),
    hidden_methods: allMethods.filter((m) => !m.available),
    all_methods: allMethods,
  }
}
