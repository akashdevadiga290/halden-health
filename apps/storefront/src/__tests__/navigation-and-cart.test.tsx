import { fireEvent, render, screen, within } from "@testing-library/react"
import { beforeEach, describe, expect, it } from "vitest"
import { CartDrawer, CartPageClient, CartProvider } from "@/components/cart"
import { Header } from "@/components/layout"

describe("Figma top navigation bar and cart experience", () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it("opens the 8-goal Shop mega-menu on hover/click and mobile menu drawer", () => {
    render(
      <CartProvider>
        <Header />
      </CartProvider>
    )

    const shopButton = screen.getByRole("button", { name: /^SHOP$/i })
    expect(shopButton).toHaveAttribute("aria-expanded", "false")

    fireEvent.click(shopButton)
    expect(shopButton).toHaveAttribute("aria-expanded", "true")

    const desktopMenu = document.getElementById("desktop-shop-menu")
    expect(desktopMenu).not.toBeNull()
    expect(within(desktopMenu!).getByText("Sleep")).toBeInTheDocument()
    expect(within(desktopMenu!).getByText("Healthy ageing")).toBeInTheDocument()

    const mobileToggle = screen.getByRole("button", { name: /open menu/i })
    fireEvent.click(mobileToggle)
    const mobileMenu = document.getElementById("mobile-nav-menu")
    expect(mobileMenu).not.toBeNull()
    expect(within(mobileMenu!).getByRole("link", { name: "PROFILE" })).toHaveAttribute(
      "href",
      "/account"
    )
  })

  it("renders empty cart state, adds suggestions, toggles subscription, saves for later, and applies WELCOME10", () => {
    render(
      <CartProvider>
        <Header />
        <CartPageClient />
        <CartDrawer />
      </CartProvider>
    )

    expect(screen.getByRole("heading", { name: "Your cart is empty" })).toBeInTheDocument()
    expect(screen.getByText("0 ITEMS")).toBeInTheDocument()

    const quickAddButtons = screen.getAllByRole("button", { name: "QUICK ADD" })
    fireEvent.click(quickAddButtons[0])

    const sideCartDialog = screen.getByRole("dialog", { name: "Your cart (1)" })
    expect(sideCartDialog).toBeInTheDocument()
    expect(
      within(sideCartDialog).queryByRole("button", { name: "Save for later" })
    ).not.toBeInTheDocument()

    fireEvent.click(within(sideCartDialog).getByRole("button", { name: "Close cart" }))

    expect(screen.getByRole("button", { name: "Cart, 1 items" })).toBeInTheDocument()
    expect(screen.getByText("1 ITEM")).toBeInTheDocument()

    const promoInput = screen.getByLabelText("Promo code")
    fireEvent.change(promoInput, { target: { value: "WELCOME10" } })
    fireEvent.click(screen.getByRole("button", { name: "APPLY" }))
    expect(screen.getByRole("status")).toHaveTextContent(/WELCOME10 applied/i)

    fireEvent.click(screen.getAllByRole("radio", { name: "One-time" })[0])
    expect(screen.getAllByRole("radio", { name: "One-time" })[0]).toHaveAttribute(
      "aria-checked",
      "true"
    )

    fireEvent.click(screen.getAllByRole("button", { name: "Save for later" })[0])
    expect(screen.getByText("Saved for later (1)")).toBeInTheDocument()
    expect(screen.getByText("0 ITEMS")).toBeInTheDocument()

    fireEvent.click(screen.getAllByRole("button", { name: "Move to cart" })[0])
    expect(screen.getByText("1 ITEM")).toBeInTheDocument()
  })
})
