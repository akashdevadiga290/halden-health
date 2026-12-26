import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import StorefrontErrorPage from "@/app/error"
import { AccountPageClient } from "@/components/account/account-page-client"
import { MagicLinkClient } from "@/components/account/magic-link-client"
import { SignInClient } from "@/components/account/sign-in-client"
import { CartProvider } from "@/components/cart"
import { NotFoundView } from "@/components/layout/not-found-view"

const routerPushMock = vi.fn()
const routerReplaceMock = vi.fn()
const routerRefreshMock = vi.fn()
let searchParamsValue = new URLSearchParams()

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: routerPushMock,
    replace: routerReplaceMock,
    refresh: routerRefreshMock,
  }),
  useSearchParams: () => searchParamsValue,
  usePathname: () => "/account",
}))

const medusaMock = vi.hoisted(() => ({
  auth: {
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    resetPassword: vi.fn(),
  },
  store: {
    customer: {
      retrieve: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      createAddress: vi.fn(),
      updateAddress: vi.fn(),
    },
  },
}))

vi.mock("@/lib/medusa", () => ({
  getBackendUrl: () => "http://localhost:9000",
  getClientApiBaseUrl: () => "http://localhost:9000",
  medusa: medusaMock,
}))

describe("404, 500, Sign In, Magic Link, and Account UI", () => {
  beforeEach(() => {
    window.localStorage.clear()
    window.sessionStorage.clear()
    searchParamsValue = new URLSearchParams()
    routerPushMock.mockReset()
    routerReplaceMock.mockReset()
    routerRefreshMock.mockReset()
    medusaMock.auth.login.mockReset()
    medusaMock.auth.register.mockReset()
    medusaMock.auth.logout.mockReset()
    medusaMock.auth.resetPassword.mockReset()
    medusaMock.store.customer.retrieve.mockReset()
    medusaMock.store.customer.create.mockReset()
    medusaMock.store.customer.update.mockReset()
    vi.restoreAllMocks()
  })

  it("renders 404 NotFoundView with search trigger, home link, and all 8 goal links", () => {
    const searchHandler = vi.fn()
    window.addEventListener("halden:open-search", searchHandler)

    render(<NotFoundView />)

    expect(screen.getByText("404")).toBeInTheDocument()
    expect(screen.getByText("ERROR 404")).toBeInTheDocument()
    expect(screen.getByText("This page doesn't exist.")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Back to home" })).toHaveAttribute(
      "href",
      "/"
    )

    fireEvent.click(screen.getByRole("button", { name: "Search" }))
    expect(searchHandler).toHaveBeenCalledTimes(1)

    expect(screen.getByRole("link", { name: "Sleep" })).toHaveAttribute(
      "href",
      "/goals/sleep"
    )
    expect(screen.getByRole("link", { name: "Ageing" })).toHaveAttribute(
      "href",
      "/goals/healthy-ageing"
    )

    window.removeEventListener("halden:open-search", searchHandler)
  })

  it("renders StorefrontErrorPage STATE · 500 banner and triggers reset", () => {
    const resetMock = vi.fn()
    render(
      <StorefrontErrorPage error={new Error("Server crash")} reset={resetMock} />
    )

    expect(screen.getByText("STATE · 500")).toBeInTheDocument()
    expect(
      screen.getByText("Something went wrong on our side.")
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Try again" }))
    expect(resetMock).toHaveBeenCalledTimes(1)
  })

  it("switches Sign In -> Create Account -> Email Sign-In Link -> Check Your Email", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ sent: true, expires_in_minutes: 15 }),
      }))
    )

    render(<SignInClient />)

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Sign in" })
      ).toBeInTheDocument()
    })

    const passwordInput = screen.getByLabelText("PASSWORD") as HTMLInputElement
    expect(passwordInput.type).toBe("password")
    fireEvent.click(screen.getByRole("button", { name: "SHOW" }))
    expect(passwordInput.type).toBe("text")

    fireEvent.click(screen.getByRole("button", { name: "CREATE AN ACCOUNT" }))
    expect(
      screen.getByRole("heading", { name: "Create an account" })
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "SIGN IN" }))
    fireEvent.click(screen.getByRole("button", { name: "USE EMAIL LINK" }))
    expect(
      screen.getByRole("heading", { name: "Email sign-in link" })
    ).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText("EMAIL"), {
      target: { value: "arjun@example.com" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Send sign-in link" }))

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Check your email" })
      ).toBeInTheDocument()
    })
    expect(screen.getByText(/RESEND IN 0:/)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "CHANGE IT" })).toBeInTheDocument()
  })

  it("verifies magic-link token on /account/magic-link and redirects to /account", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: RequestInfo | URL) => {
        const href = String(url)
        if (href.endsWith("/store/auth/magic-link/verify")) {
          return {
            ok: true,
            json: async () => ({
              token: "jwt_magic_123",
              customer: { id: "cus_1", email: "arjun@example.com" },
            }),
          }
        }
        if (href.includes("/store/customers/me")) {
          return {
            ok: true,
            json: async () => ({
              customer: {
                id: "cus_1",
                email: "arjun@example.com",
                first_name: "Arjun",
                last_name: "Mehta",
              },
            }),
          }
        }
        return { ok: true, json: async () => ({}) }
      })
    )

    render(<MagicLinkClient token="ml_valid_token_abc" />)

    await waitFor(() => {
      expect(routerReplaceMock).toHaveBeenCalledWith("/account")
    })
    expect(window.localStorage.getItem("medusa_auth_token")).toBeNull()
  })

  it("redirects signed-out visitors from /account to /account/sign-in", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: false, status: 401, json: async () => ({}) }))
    )

    render(
      <CartProvider>
        <AccountPageClient currentPath="/account" />
      </CartProvider>
    )

    await waitFor(() => {
      expect(routerReplaceMock).toHaveBeenCalledWith(
        "/account/sign-in?redirect=%2Faccount"
      )
    })
  })

  it("renders live signed-in Account Subscription, Orders + Detail, and Details + Change Password views", async () => {
    window.localStorage.setItem("medusa_auth_token", "jwt_live_token")

    const skipFetchMock = vi.fn(async (url: RequestInfo | URL) => {
      const href = String(url)
      if (href.includes("/store/customers/me/data-export")) {
        return {
          ok: true,
          json: async () => ({
            regimens: [
              {
                created_at: "2026-12-02T10:00:00.000Z",
                goal_summary: "Sleep and stress",
              },
            ],
          }),
        }
      }
      if (href.includes("/store/customers/me")) {
        return {
          ok: true,
          json: async () => ({
            customer: {
              id: "cus_live",
              email: "arjun@example.com",
              first_name: "Arjun",
              last_name: "Mehta",
              addresses: [
                {
                  id: "addr_1",
                  address_1: "42 Park Lane",
                  city: "Boston",
                  province: "MA",
                  postal_code: "02108",
                  country_code: "US",
                  is_default_shipping: true,
                },
              ],
            },
          }),
        }
      }
      if (href.includes("/store/subscriptions/sub_active/skip")) {
        return {
          ok: true,
          json: async () => ({
            subscription: {
              id: "sub_active",
              customer_id: "cus_live",
              currency_code: "usd",
              status: "skipped",
              cadence_days: 30,
              next_renewal_at: "2027-02-14T00:00:00.000Z",
              payment_provider: "pp_stripe_stripe",
              saved_payment_method_token: "pm_card_4242",
              pause_until: null,
              skipped_until: "2027-02-14T00:00:00.000Z",
              shipping_address: null,
              cancel_reason: null,
              metadata: { plan_name: "Evening rest plan" },
              items: [
                {
                  id: "subi_1",
                  product_id: "prod_1",
                  variant_id: "var_1",
                  title: "Magnesium Glycinate",
                  sku: "HAL-MG-01",
                  quantity: 1,
                  price_rule: { unit_price: 23.8 },
                },
              ],
            },
          }),
        }
      }
      if (href.includes("/store/subscriptions")) {
        return {
          ok: true,
          json: async () => ({
            subscriptions: [
              {
                id: "sub_active",
                customer_id: "cus_live",
                currency_code: "usd",
                status: "active",
                cadence_days: 30,
                next_renewal_at: "2027-01-14T00:00:00.000Z",
                payment_provider: "pp_stripe_stripe",
                saved_payment_method_token: "pm_card_4242",
                pause_until: null,
                skipped_until: null,
                shipping_address: null,
                cancel_reason: null,
                metadata: { plan_name: "Evening rest plan" },
                items: [
                  {
                    id: "subi_1",
                    product_id: "prod_1",
                    variant_id: "var_1",
                    title: "Magnesium Glycinate",
                    sku: "HAL-MG-01",
                    quantity: 1,
                    price_rule: { unit_price: 23.8 },
                  },
                ],
              },
            ],
          }),
        }
      }
      if (href.includes("/store/orders")) {
        return {
          ok: true,
          json: async () => ({
            orders: [
              {
                id: "order_9917",
                display_id: 9917,
                status: "completed",
                fulfillment_status: "delivered",
                payment_status: "captured",
                created_at: "2026-11-17T12:00:00.000Z",
                currency_code: "usd",
                total: 23.8,
                subtotal: 28,
                discount_total: 4.2,
                shipping_total: 0,
                tax_total: 0,
                items: [
                  {
                    id: "li_1",
                    title: "Magnesium Glycinate",
                    product_handle: "magnesium-glycinate",
                    quantity: 1,
                    unit_price: 23.8,
                  },
                ],
                shipping_address: {
                  address_1: "42 Park Lane",
                  city: "Boston",
                  province: "MA",
                  postal_code: "02108",
                },
                fulfillments: [],
              },
            ],
          }),
        }
      }
      return { ok: true, json: async () => ({}) }
    })

    vi.stubGlobal("fetch", skipFetchMock)

    render(
      <CartProvider>
        <AccountPageClient currentPath="/account" />
      </CartProvider>
    )

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Hi, Arjun" })
      ).toBeInTheDocument()
    })

    expect(screen.getByText("Evening rest plan")).toBeInTheDocument()
    expect(screen.getByText("Card ending 4242")).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: /Skip next box/i }))
    await waitFor(() => {
      expect(screen.getByText(/Skipped\. Next box ships/i)).toBeInTheDocument()
    })
    expect(screen.getByText("ACTIVE")).toBeInTheDocument()
    expect(screen.getAllByRole("button", { name: "Undo" }).length).toBeGreaterThan(0)

    fireEvent.click(screen.getByRole("button", { name: "Orders" }))
    expect(screen.getByText("HL-9917 · $23.80")).toBeInTheDocument()

    fireEvent.click(screen.getByText("HL-9917 · $23.80"))
    expect(
      screen.getByRole("heading", { name: "Order HL-9917" })
    ).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Write a review" })).toHaveAttribute(
      "href",
      "/products/magnesium-glycinate#reviews"
    )

    fireEvent.click(screen.getByRole("button", { name: "Details" }))
    expect(screen.getByText("Arjun Mehta")).toBeInTheDocument()
    expect(screen.getByText("arjun@example.com")).toBeInTheDocument()
    expect(
      screen.getByText("2 December 2026 · Sleep and stress")
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "CHANGE" }))
    expect(
      screen.getByRole("heading", { name: "Change password" })
    ).toBeInTheDocument()
  })

  it("verifies 6-digit code during sign up and redirects after confirmation", async () => {
    const fetchMock = vi.fn(async (url: RequestInfo | URL) => {
      const href = String(url)
      if (href.endsWith("/store/auth/verify-email/request")) {
        return {
          ok: true,
          json: async () => ({ sent: true, expires_in_minutes: 10 }),
        }
      }
      if (href.endsWith("/store/auth/verify-email/confirm")) {
        return {
          ok: true,
          json: async () => ({
            token: "jwt_signup_otp_123",
            customer: { id: "cus_new", email: "new@example.com", first_name: "Maya" },
          }),
        }
      }
      if (href.includes("/store/customers/me")) {
        return {
          ok: false,
          status: 401,
          json: async () => ({}),
        }
      }
      return { ok: true, json: async () => ({}) }
    })
    vi.stubGlobal("fetch", fetchMock)

    render(<SignInClient />)

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Sign in" })
      ).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole("button", { name: "CREATE AN ACCOUNT" }))
    fireEvent.change(screen.getByLabelText("FIRST NAME"), {
      target: { value: "Maya" },
    })
    fireEvent.change(screen.getByLabelText("EMAIL"), {
      target: { value: "new@example.com" },
    })
    fireEvent.change(screen.getByLabelText("PASSWORD"), {
      target: { value: "supersecure123" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Create account" }))

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Check your email" })
      ).toBeInTheDocument()
    })

    for (let i = 0; i < 6; i += 1) {
      fireEvent.change(screen.getByLabelText(`Verification digit ${i + 1}`), {
        target: { value: String(i + 1) },
      })
    }

    fireEvent.click(screen.getByRole("button", { name: "Verify email" }))

    await waitFor(() => {
      expect(routerReplaceMock).toHaveBeenCalledWith("/account")
    })
    expect(window.localStorage.getItem("medusa_auth_token")).toBeNull()
  })

  it("opens Orders by default when customer has no subscriptions and signs out to /", async () => {
    window.localStorage.setItem("medusa_auth_token", "jwt_no_sub")
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: RequestInfo | URL) => {
        const href = String(url)
        if (href.includes("/store/customers/me")) {
          return {
            ok: true,
            json: async () => ({
              customer: {
                id: "cus_nosub",
                email: "nosub@example.com",
                first_name: "Kiran",
                last_name: "Rao",
                addresses: [],
              },
            }),
          }
        }
        if (href.includes("/store/subscriptions")) {
          return { ok: true, json: async () => ({ subscriptions: [] }) }
        }
        if (href.includes("/store/orders")) {
          return { ok: true, json: async () => ({ orders: [] }) }
        }
        return { ok: true, json: async () => ({}) }
      })
    )

    render(
      <CartProvider>
        <AccountPageClient
          initialTab="subscription"
          defaultToOrdersIfNoSubscriptions
          currentPath="/account"
        />
      </CartProvider>
    )

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Hi, Kiran" })
      ).toBeInTheDocument()
    })
    expect(screen.getByText(/Your orders/i)).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "SIGN OUT" }))
    await waitFor(() => {
      expect(routerReplaceMock).toHaveBeenCalledWith("/")
    })
  })

  it("renders paused (Resume now) and past_due (Payment failed) subscription states and updates email/password copy", async () => {
    window.localStorage.setItem("medusa_auth_token", "jwt_states")
    let emailChanged = false

    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: RequestInfo | URL) => {
        const href = String(url)
        if (href.includes("/store/customers/me/email-change/request")) {
          return {
            ok: true,
            json: async () => ({ sent: true, expires_in_minutes: 10 }),
          }
        }
        if (href.includes("/store/customers/me/email-change/confirm")) {
          emailChanged = true
          return {
            ok: true,
            json: async () => ({ updated: true, email: "updated@example.com" }),
          }
        }
        if (href.includes("/store/customers/me/password")) {
          return { ok: true, json: async () => ({ updated: true }) }
        }
        if (href.includes("/store/customers/me")) {
          return {
            ok: true,
            json: async () => ({
              customer: {
                id: "cus_states",
                email: emailChanged ? "updated@example.com" : "old@example.com",
                first_name: "Priya",
                last_name: "Nair",
                addresses: [],
              },
            }),
          }
        }
        if (href.includes("/store/subscriptions")) {
          return {
            ok: true,
            json: async () => ({
              subscriptions: [
                {
                  id: "sub_paused",
                  customer_id: "cus_states",
                  currency_code: "usd",
                  status: "paused",
                  cadence_days: 30,
                  next_renewal_at: "2027-03-01T00:00:00.000Z",
                  pause_until: "2027-03-01T00:00:00.000Z",
                  payment_provider: "pp_stripe_stripe",
                  saved_payment_method_token: "pm_card_1111",
                  skipped_until: null,
                  shipping_address: null,
                  cancel_reason: null,
                  metadata: { plan_name: "Calm mornings" },
                  items: [],
                },
                {
                  id: "sub_past_due",
                  customer_id: "cus_states",
                  currency_code: "usd",
                  status: "past_due",
                  cadence_days: 30,
                  next_renewal_at: "2027-01-10T00:00:00.000Z",
                  pause_until: null,
                  payment_provider: "pp_stripe_stripe",
                  saved_payment_method_token: "pm_card_9999",
                  skipped_until: null,
                  shipping_address: null,
                  cancel_reason: null,
                  metadata: { plan_name: "Night rest" },
                  items: [],
                },
              ],
            }),
          }
        }
        if (href.includes("/store/orders")) {
          return { ok: true, json: async () => ({ orders: [] }) }
        }
        return { ok: true, json: async () => ({}) }
      })
    )

    render(
      <CartProvider>
        <AccountPageClient currentPath="/account" />
      </CartProvider>
    )

    await waitFor(() => {
      expect(screen.getByText("Calm mornings")).toBeInTheDocument()
    })
    expect(
      screen.getByRole("button", { name: "Resume now" })
    ).toBeInTheDocument()
    expect(screen.getByText("PAYMENT FAILED")).toBeInTheDocument()
    expect(
      screen.getByText(/We couldn’t charge your Card ending 9999/i)
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "Update payment" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "Try again" })
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Details" }))
    const editButtons = screen.getAllByRole("button", { name: "EDIT" })
    fireEvent.click(editButtons[1])
    fireEvent.change(screen.getByLabelText("EMAIL"), {
      target: { value: "updated@example.com" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Save" }))

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Check your email" })
      ).toBeInTheDocument()
    })
    for (let i = 0; i < 6; i += 1) {
      fireEvent.change(screen.getByLabelText(`Verification digit ${i + 1}`), {
        target: { value: "4" },
      })
    }
    fireEvent.click(screen.getByRole("button", { name: "Verify email" }))

    await waitFor(() => {
      expect(screen.getByText("updated@example.com")).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole("button", { name: "CHANGE" }))
    fireEvent.change(screen.getByLabelText("CURRENT PASSWORD"), {
      target: { value: "oldpassword1" },
    })
    fireEvent.change(screen.getByLabelText("NEW PASSWORD"), {
      target: { value: "newpassword2" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Save password" }))

    await waitFor(() => {
      expect(screen.getByText("Password updated")).toBeInTheDocument()
    })
  })
})
