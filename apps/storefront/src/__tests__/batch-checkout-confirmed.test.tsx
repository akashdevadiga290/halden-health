import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { BatchLookupClient } from "@/components/batch/batch-lookup-client"
import { CartProvider } from "@/components/cart"
import {
  CheckoutPageClient,
  OrderConfirmationClient,
} from "@/components/checkout"
import {
  buildCertificatePdfBytes,
  lookupBatchCertificate,
} from "@/lib/batch-lookup"
import { saveOrderConfirmationReceipt } from "@/lib/order-confirmation"

const routerPushMock = vi.fn()
const routerReplaceMock = vi.fn()

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: routerPushMock,
    replace: routerReplaceMock,
  }),
  usePathname: () => "/checkout",
}))

describe("Batch Lookup, Checkout, and Order Confirmation UI", () => {
  beforeEach(() => {
    window.localStorage.clear()
    window.sessionStorage.clear()
    routerPushMock.mockReset()
    routerReplaceMock.mockReset()
    vi.restoreAllMocks()
  })

  it("renders Batch Lookup COA, switches lots, generates PDF bytes, and handles Not Found state", async () => {
    const initialCert = await lookupBatchCertificate("HD-2412-07")
    expect(initialCert).not.toBeNull()

    const pdfBytes = buildCertificatePdfBytes(initialCert!)
    const pdfString = new TextDecoder().decode(pdfBytes)
    expect(pdfString.startsWith("%PDF-1.4")).toBe(true)
    expect(pdfString.includes("HD-2412-07")).toBe(true)
    expect(pdfString.trimEnd().endsWith("%%EOF")).toBe(true)

    render(
      <BatchLookupClient
        initialCode="HD-2412-07"
        initialCertificate={initialCert}
      />
    )

    expect(
      screen.getByRole("heading", { name: "Batch lookup" })
    ).toBeInTheDocument()
    expect(screen.getByText("Magnesium Glycinate")).toBeInTheDocument()
    expect(screen.getByText("ALL TESTS PASSED")).toBeInTheDocument()
    expect(
      screen.getByText("Passed · 204 mg per serving (102%)")
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "Download certificate (PDF)" })
    ).toBeInTheDocument()

    // Test sample chip lookup for HL-STR01-2601
    fireEvent.click(screen.getByRole("button", { name: "HL-STR01-2601" }))
    await waitFor(() => {
      expect(screen.getByText("Ashwagandha Root")).toBeInTheDocument()
    })

    // Test unknown batch code shows Not Found banner
    const input = screen.getByLabelText("BATCH CODE")
    fireEvent.change(input, { target: { value: "UNKNOWN-000" } })
    fireEvent.click(screen.getByRole("button", { name: /Look up/i }))

    await waitFor(() => {
      expect(screen.getByText("STATE · NOT FOUND")).toBeInTheDocument()
    })
    expect(
      screen.getByText(
        "We couldn’t find that batch code. Check it and try again."
      )
    ).toBeInTheDocument()
  })

  it("walks through Guest Checkout Step 1 -> Delivery -> Payment -> Place order without sample defaults", async () => {
    window.localStorage.setItem(
      "halden_cart_items",
      JSON.stringify([
        {
          id: "line_1",
          productId: "prod_mg",
          handle: "magnesium-glycinate",
          title: "Magnesium Glycinate",
          subtitle: "Magnesium 200 mg · Grade B",
          goal: "SLEEP",
          thumbnail: "/images/products/magnesium-glycinate-1.webp",
          unitPriceUsd: 28,
          quantity: 1,
          purchaseType: "subscription",
          cadenceDays: 30,
          isRegimen: false,
        },
        {
          id: "line_2",
          productId: "prod_gly",
          handle: "glycine-sleep-powder",
          title: "Glycine Sleep Powder",
          subtitle: "Glycine 3 g · Grade B",
          goal: "SLEEP",
          thumbnail: "/images/products/glycine-sleep-powder.webp",
          unitPriceUsd: 24,
          quantity: 1,
          purchaseType: "subscription",
          cadenceDays: 30,
          isRegimen: false,
        },
      ])
    )

    render(
      <CartProvider>
        <CheckoutPageClient />
      </CartProvider>
    )

    expect(screen.getByText("SECURE CHECKOUT")).toBeInTheDocument()
    expect(
      screen.getByRole("link", { name: "← BACK TO CART" })
    ).toHaveAttribute("href", "/cart")

    // Step 1 starts open for guests with empty email (no priya@example.com default)
    const emailInput = screen.getByLabelText("EMAIL ADDRESS")
    expect(emailInput).toHaveValue("")
    fireEvent.change(emailInput, { target: { value: "alex@example.com" } })
    fireEvent.click(
      screen.getByRole("button", { name: "Continue to delivery" })
    )

    expect(
      screen.getByRole("heading", { name: "Delivery" })
    ).toBeInTheDocument()
    expect(screen.getByText("Guest checkout · alex@example.com")).toBeInTheDocument()

    // Fill delivery address fields and select UPS 2-Day shipping ($9.00)
    fireEvent.change(screen.getByLabelText("FULL NAME"), {
      target: { value: "Alex Mercer" },
    })
    fireEvent.change(screen.getByLabelText("ADDRESS"), {
      target: { value: "245 Jay Street" },
    })
    fireEvent.change(screen.getByLabelText("CITY"), {
      target: { value: "Brooklyn" },
    })
    fireEvent.change(screen.getByLabelText("POSTCODE"), {
      target: { value: "11201" },
    })
    fireEvent.click(screen.getByRole("radio", { name: /UPS 2-Day/i }))

    // Apply WELCOME10 promo code
    fireEvent.change(screen.getByLabelText("Promo code"), {
      target: { value: "WELCOME10" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Apply" }))
    expect(screen.getByText("WELCOME10 applied (10% off).")).toBeInTheDocument()

    // Advance to Step 03 Payment
    fireEvent.click(
      screen.getByRole("button", { name: /Continue to payment/i })
    )
    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Payment" })
      ).toBeInTheDocument()
    })

    // Place order and navigate to /order/confirmed/...
    const placeOrderButtons = screen.getAllByRole("button", {
      name: /Place order · \$/i,
    })
    fireEvent.click(placeOrderButtons[0])

    await waitFor(() => {
      expect(routerPushMock).toHaveBeenCalledWith(
        expect.stringMatching(/^\/order\/confirmed\//)
      )
    })
  })

  it("hydrates actual signed-in customer profile in Checkout instead of sample defaults", async () => {
    window.localStorage.setItem("medusa_auth_token", "test_jwt_token")
    window.localStorage.setItem(
      "halden_cart_items",
      JSON.stringify([
        {
          id: "line_1",
          productId: "prod_mg",
          handle: "magnesium-glycinate",
          title: "Magnesium Glycinate",
          subtitle: "Magnesium 200 mg · Grade B",
          goal: "SLEEP",
          thumbnail: "/images/products/magnesium-glycinate-1.webp",
          unitPriceUsd: 28,
          quantity: 1,
          purchaseType: "one_time",
          cadenceDays: 30,
          isRegimen: false,
        },
      ])
    )

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes("/store/customers/me")) {
          return new Response(
            JSON.stringify({
              customer: {
                id: "cus_live_1",
                email: "akash@haldenhealth.test",
                first_name: "Akash",
                last_name: "Devadiga",
                phone: "+91 98765 43210",
                addresses: [
                  {
                    is_default_shipping: true,
                    address_1: "42 MG Road",
                    city: "Bengaluru",
                    province: "Karnataka",
                    postal_code: "560001",
                    country_code: "in",
                  },
                ],
              },
            }),
            { status: 200 }
          )
        }
        return new Response("{}", { status: 404 })
      })
    )

    render(
      <CartProvider>
        <CheckoutPageClient />
      </CartProvider>
    )

    await waitFor(() => {
      expect(
        screen.getByText(/Signed in as akash@haldenhealth\.test/i)
      ).toBeInTheDocument()
    })

    expect(screen.getByLabelText("FULL NAME")).toHaveValue("Akash Devadiga")
    expect(screen.getByLabelText("ADDRESS")).toHaveValue("42 MG Road")
    expect(screen.getByLabelText("CITY")).toHaveValue("Bengaluru")
    expect(screen.getByLabelText("POSTCODE")).toHaveValue("560001")
    expect(screen.getByLabelText("COUNTRY")).toHaveValue("IN")
  })

  it("renders Order Confirmation daily schedule, renewal banner, and custom stored receipt", () => {
    // 1. Default Figma fallback for HL-10482
    const { unmount } = render(<OrderConfirmationClient orderId="HL-10482" />)

    expect(
      screen.getByRole("heading", { name: "Thank you, Priya. Your order is in." })
    ).toBeInTheDocument()
    expect(screen.getByText("ORDER HL-10482")).toBeInTheDocument()
    expect(screen.getByText("ARRIVES 22–24 DECEMBER")).toBeInTheDocument()
    expect(
      screen.getByText("Ashwagandha Root · 1 capsule with breakfast")
    ).toBeInTheDocument()
    expect(
      screen.getByText("Magnesium Glycinate · 2 capsules")
    ).toBeInTheDocument()
    expect(
      screen.getByRole("link", { name: "Manage subscription" })
    ).toHaveAttribute("href", "/account/subscriptions")
    expect(
      screen.getByRole("link", { name: /Create account/i })
    ).toHaveAttribute("href", "/account/sign-in?email=priya%40example.com")

    unmount()

    // 2. Stored receipt from Checkout overrides fallback dynamically
    saveOrderConfirmationReceipt({
      orderId: "HL-90909",
      displayId: "HL-90909",
      customerFirstName: "Aarav",
      email: "aarav@example.com",
      estimatedArrival: "28–30 DECEMBER",
      hasSubscription: true,
      firstRenewalDate: "25 January",
      isGuestOrder: true,
      totalUsd: 44.2,
      morningSchedule: [
        {
          productTitle: "Focus Stack",
          instruction: "1 capsule before work",
          timing: "morning",
          handle: "focus-stack",
        },
      ],
      eveningSchedule: [
        {
          productTitle: "Deep Rest Complex",
          instruction: "2 capsules",
          timing: "evening",
          handle: "deep-rest-complex",
        },
      ],
    })

    render(<OrderConfirmationClient orderId="HL-90909" />)
    expect(
      screen.getByRole("heading", { name: "Thank you, Aarav. Your order is in." })
    ).toBeInTheDocument()
    expect(screen.getByText("ORDER HL-90909")).toBeInTheDocument()
    expect(
      screen.getByText("Focus Stack · 1 capsule before work")
    ).toBeInTheDocument()
    expect(
      screen.getByText("Deep Rest Complex · 2 capsules")
    ).toBeInTheDocument()
  })
})
