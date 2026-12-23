import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import {
  buildPayPalSdkScriptUrl,
  PaymentMethodPicker,
  type CartPaymentOptionsResponse,
} from "@/components/checkout"

const MOCK_SUBSCRIPTION_OPTIONS: CartPaymentOptionsResponse = {
  cart_id: "cart_sub_1",
  region_id: "reg_us",
  region_name: "United States",
  currency_code: "usd",
  country_codes: ["us"],
  region_providers: ["pp_stripe_stripe", "pp_paypal_paypal"],
  has_subscription: true,
  methods: [
    {
      id: "stripe_card",
      provider_id: "pp_stripe_stripe",
      gateway: "stripe",
      label: "Credit or debit card",
      description: "Visa, Mastercard, Amex (3D Secure supported)",
      flow_type: "payment_element",
      supports_subscription: true,
      requires_consent: true,
      consent_text: "Save my card with Stripe for recurring renewals.",
      available: true,
      hidden_reason: null,
    },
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
      consent_text: "Vault my PayPal account for recurring renewals.",
      available: true,
      hidden_reason: null,
    },
  ],
  hidden_methods: [
    {
      id: "stripe_klarna",
      provider_id: "pp_stripe_stripe",
      gateway: "stripe",
      label: "Klarna",
      description: "Pay in 3 or 4 instalments",
      flow_type: "payment_element",
      supports_subscription: false,
      requires_consent: false,
      consent_text: null,
      available: false,
      hidden_reason:
        "Klarna instalment financing is only available for one-time orders.",
    },
  ],
  all_methods: [],
}

describe("Storefront PaymentMethodPicker & lazy PayPalButtons", () => {
  it("renders methods from /payment-options, explains hidden methods, keeps cart on failed payment, and loads PayPal SDK only on selection", async () => {
    const fetchMock = vi.fn(async () => {
      return new Response(JSON.stringify(MOCK_SUBSCRIPTION_OPTIONS), {
        status: 200,
      })
    })
    const sdkLoaderSpy = vi.fn(async () => ({}))
    const selectSpy = vi.fn()
    const clearErrSpy = vi.fn()

    render(
      <PaymentMethodPicker
        cartId="cart_sub_1"
        paymentError="Your card was declined."
        fetchImpl={fetchMock as unknown as typeof fetch}
        onSelectMethod={selectSpy}
        onClearError={clearErrSpy}
        paypalClientId="paypal_client_demo"
        loadPayPalSdkScript={sdkLoaderSpy}
      />
    )

    await waitFor(() => {
      expect(screen.getByTestId("payment-method-picker")).toBeInTheDocument()
    })

    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:9000/store/carts/cart_sub_1/payment-options",
      expect.objectContaining({ cache: "no-store" })
    )

    // Hidden non-renewal Klarna reason shown clearly
    expect(screen.getByTestId("hidden-payment-methods")).toHaveTextContent(
      /Klarna instalment financing is only available for one-time orders/i
    )

    // Failed payment alert keeps cart intact and allows switching method
    expect(screen.getByTestId("payment-failure-recovery")).toHaveTextContent(
      /Your cart and delivery schedule are still saved/i
    )

    // PayPal SDK is NOT loaded while card is selected
    expect(sdkLoaderSpy).not.toHaveBeenCalled()

    // Select PayPal -> error clears so customer can try another method AND PayPal SDK loads lazily
    fireEvent.click(screen.getByRole("radio", { name: /PayPal/i }))
    expect(clearErrSpy).toHaveBeenCalled()
    expect(selectSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: "paypal_wallet" })
    )

    await waitFor(() => {
      expect(sdkLoaderSpy).toHaveBeenCalledWith(
        buildPayPalSdkScriptUrl({
          clientId: "paypal_client_demo",
          currencyCode: "usd",
          storeInVault: true,
          fundingSource: "paypal",
        })
      )
    })
  })
})
