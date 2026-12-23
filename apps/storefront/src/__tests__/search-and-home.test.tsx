import { act, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { CartDrawer, CartProvider } from "@/components/cart"
import {
  BestSellersSection,
  EvidenceExplainedSection,
  FaqSection,
  HeroSection,
  HowHaldenIsDifferentSection,
  HowSubscriptionsWorkSection,
  QuizCalloutSection,
  ReviewsSection,
  ShopByGoalSection,
} from "@/components/home"
import { Header } from "@/components/layout"
import { HEALTH_GOALS } from "@/lib/goals"
import {
  BEST_SELLER_DEFAULTS,
  EVIDENCE_GRADE_DEFAULTS,
  HERO_TAGGED_PRODUCTS,
} from "@/lib/home-catalog"

describe("Figma search overlay and home page", () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("renders search default, results with quick add, and no-results states", async () => {
    render(
      <CartProvider>
        <Header />
        <CartDrawer />
      </CartProvider>
    )

    fireEvent.click(
      screen.getByRole("button", {
        name: "Search supplements, ingredients, or goals",
      })
    )

    const dialog = screen.getByRole("dialog", { name: "Search catalog" })
    expect(within(dialog).getByText("RECENT SEARCHES")).toBeInTheDocument()
    expect(within(dialog).getByText("POPULAR GOALS")).toBeInTheDocument()
    expect(within(dialog).getByText("magnesium")).toBeInTheDocument()

    // Remove a recent search item
    fireEvent.click(
      within(dialog).getByRole("button", {
        name: "Remove magnesium from recent searches",
      })
    )
    expect(within(dialog).queryByText("magnesium")).not.toBeInTheDocument()

    const searchInput = within(dialog).getByLabelText(
      "Search products, ingredients or goals"
    )

    // Query with no matches
    fireEvent.change(searchInput, { target: { value: "ketone" } })
    await act(async () => {
      vi.advanceTimersByTime(200)
    })
    expect(
      within(dialog).getByText('No matches for "ketone".')
    ).toBeInTheDocument()
    expect(
      within(dialog).getByText("Try an ingredient or browse by goal.")
    ).toBeInTheDocument()

    // Query matching products, ingredients, and goals
    fireEvent.change(searchInput, { target: { value: "vitamin" } })
    await act(async () => {
      vi.advanceTimersByTime(200)
    })

    expect(within(dialog).getByText("Vitamin C 500")).toBeInTheDocument()
    expect(within(dialog).getByText("Vitamin D3 2000")).toBeInTheDocument()
    expect(within(dialog).getByText("Vitamin K2")).toBeInTheDocument()

    // Quick add closes search and opens side cart with item
    const quickAdds = within(dialog).getAllByRole("button", {
      name: "QUICK ADD",
    })
    fireEvent.click(quickAdds[0])

    const sideCart = screen.getByRole("dialog", { name: "Your cart (1)" })
    expect(sideCart).toBeInTheDocument()
    expect(within(sideCart).getByText("Vitamin C 500")).toBeInTheDocument()
  })

  it("renders all home sections with interactive goals, FAQ accordion, and hero quick add", async () => {
    render(
      <CartProvider>
        <HeroSection products={HERO_TAGGED_PRODUCTS} />
        <QuizCalloutSection totalProducts={40} />
        <HowHaldenIsDifferentSection />
        <ShopByGoalSection
          goals={HEALTH_GOALS}
          totalProducts={40}
          goalThumbnails={{ sleep: "/images/goals/hero-sleep.webp" }}
        />
        <BestSellersSection products={BEST_SELLER_DEFAULTS} />
        <EvidenceExplainedSection grades={EVIDENCE_GRADE_DEFAULTS} />
        <HowSubscriptionsWorkSection />
        <ReviewsSection />
        <FaqSection />
        <CartDrawer />
      </CartProvider>
    )

    expect(
      screen.getByRole("heading", {
        name: "Supplements that show their working.",
      })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("heading", {
        name: "Your shelf, edited in three minutes.",
      })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("heading", { name: "How Halden is different" })
    ).toBeInTheDocument()

    // Interactive Featured Goal panel updates on hover
    expect(screen.getByText("SLEEP · 5 PRODUCTS")).toBeInTheDocument()
    const stressRow = screen.getByRole("link", {
      name: /Stress Steadier through busy weeks/i,
    })
    fireEvent.mouseEnter(stressRow)
    expect(screen.getByText("STRESS · 5 PRODUCTS")).toBeInTheDocument()
    expect(
      screen.getByRole("link", { name: "Shop stress" })
    ).toHaveAttribute("href", "/goals/stress")

    // Evidence counts & review score
    expect(screen.getByText("5 PRODUCTS")).toBeInTheDocument()
    expect(screen.getByText("19 PRODUCTS")).toBeInTheDocument()
    expect(screen.getByText("16 PRODUCTS")).toBeInTheDocument()
    expect(screen.getAllByText("4.8").length).toBeGreaterThanOrEqual(1)

    // Interactive FAQ accordion
    const faqOne = screen.getByRole("button", {
      name: "How do I know what to take?",
    })
    const faqTwo = screen.getByRole("button", {
      name: "What do the grades mean?",
    })
    expect(faqOne).toHaveAttribute("aria-expanded", "true")
    expect(faqTwo).toHaveAttribute("aria-expanded", "false")

    fireEvent.click(faqTwo)
    expect(faqOne).toHaveAttribute("aria-expanded", "false")
    expect(faqTwo).toHaveAttribute("aria-expanded", "true")

    // Hero quick add opens side cart drawer
    const heroAddButtons = screen.getAllByRole("button", {
      name: "ADD TO CART +",
    })
    fireEvent.click(heroAddButtons[0])
    await act(async () => {
      await Promise.resolve()
    })
    expect(
      screen.getByRole("dialog", { name: "Your cart (1)" })
    ).toBeInTheDocument()
  })
})
