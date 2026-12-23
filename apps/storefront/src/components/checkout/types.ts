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

export type CartPaymentOptionsResponse = {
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
