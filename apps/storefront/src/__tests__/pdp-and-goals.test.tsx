import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { CartDrawer, CartProvider } from "@/components/cart"
import { GoalCollectionClient } from "@/components/goals/goal-collection-client"
import { PdpPageClient } from "@/components/pdp/pdp-page-client"
import { fetchGoalCollectionData } from "@/lib/goal-collection"
import { HEALTH_GOALS } from "@/lib/goals"
import { fetchPdpProductDetail } from "@/lib/pdp-catalog"
import type { StoreProductReviewsPayload } from "@/lib/reviews"

describe("Figma PDP and Category Collection UI", () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.restoreAllMocks()
  })

  it("renders Magnesium Glycinate PDP buy box, facts, evidence/cautions/batch cards, pairs, and FAQ", async () => {
    const detail = await fetchPdpProductDetail("magnesium-glycinate")
    expect(detail).not.toBeNull()

    const initialReviews: StoreProductReviewsPayload = {
      reviews: [
        {
          id: "rev_demo_1",
          product_id: detail!.product.id,
          display_name: "Priya S.",
          rating: 5,
          title: "Falling asleep is easier",
          body: "I take two capsules an hour before bed and wake up feeling clear.",
          tags: ["Falling asleep", "No grogginess"],
          helpful_count: 24,
          reply: null,
          reply_updated_at: null,
          subscribed_months: 4,
          verified_buyer: true,
          is_demo_data: true,
          reviewed_at: "2026-11-12T00:00:00Z",
          images: [],
        },
      ],
      count: 1,
      limit: 3,
      offset: 0,
      stats: {
        average_rating: 4.7,
        review_count: 1,
        breakdown: { 5: 1, 4: 0, 3: 0, 2: 0, 1: 0 },
        mentioned_tags: [{ tag: "Falling asleep", count: 1 }],
      },
      allowed_tags: ["Falling asleep"],
    }

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(initialReviews), { status: 200 }))
    )

    render(
      <CartProvider>
        <PdpPageClient detail={detail!} initialReviews={initialReviews} />
        <CartDrawer />
      </CartProvider>
    )

    expect(
      screen.getByRole("heading", { name: "Magnesium Glycinate" })
    ).toBeInTheDocument()
    expect(
      screen.getByText("Gentle magnesium for an easier wind-down")
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: /Add to cart · \$23\.80/i })
    ).toBeInTheDocument()

    // Switch gallery thumbnail 2
    fireEvent.click(screen.getByRole("button", { name: "Select gallery image 2" }))

    // Increase quantity to 2 -> total becomes $47.60
    fireEvent.click(screen.getByRole("button", { name: "Increase quantity" }))
    expect(screen.getByTestId("pdp-qty-value")).toHaveTextContent("2")
    expect(
      screen.getByRole("button", { name: /Add to cart · \$47\.60/i })
    ).toBeInTheDocument()

    // Switch to One-time purchase -> cadence disappears and total becomes $56.00
    fireEvent.click(screen.getByRole("radio", { name: /One-time purchase/i }))
    expect(screen.queryByLabelText("DELIVER")).not.toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: /Add to cart · \$56\.00/i })
    ).toBeInTheDocument()

    // Switch back to Subscribe, pick 60 days, and add to cart
    fireEvent.click(
      screen.getByRole("radio", { name: /Subscribe and save 15%/i })
    )
    fireEvent.change(screen.getByLabelText("DELIVER"), {
      target: { value: "60" },
    })
    fireEvent.click(
      screen.getByRole("button", { name: /Add to cart · \$47\.60/i })
    )

    expect(
      await screen.findByRole("dialog", { name: "Your cart (2)" })
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Close cart" }))

    // Verify facts, Evidence/Cautions/Batch cards, Pairs well with, and FAQ
    expect(screen.getByText("WHAT IT IS")).toBeInTheDocument()
    expect(
      screen.getByRole("link", { name: "HOW WE GRADE →" })
    ).toHaveAttribute("href", "/science/how-we-grade")
    expect(
      screen.getByRole("link", { name: "OPEN INTERACTION CHECKER →" })
    ).toHaveAttribute("href", "/interactions?product=magnesium-glycinate")
    expect(screen.getByText("BATCH HD-2412-07")).toBeInTheDocument()
    expect(screen.getByText("Glycine Sleep Powder")).toBeInTheDocument()
    expect(screen.getByText("Ashwagandha Root")).toBeInTheDocument()

    // Expand FAQ item
    const faqBtn = screen.getByRole("button", {
      name: "Can I take it in the morning?",
    })
    fireEvent.click(faqBtn)
    expect(faqBtn).toHaveAttribute("aria-expanded", "true")
  })

  it("renders Sleep Category Collection with Hero, Evidence table, 5 products, Compare tile, Lifestyle basics, Quiz prompt, and FAQ", async () => {
    const data = await fetchGoalCollectionData("sleep")

    render(
      <CartProvider>
        <GoalCollectionClient data={data} />
        <CartDrawer />
      </CartProvider>
    )

    expect(screen.getByText("GOAL · 5 PRODUCTS")).toBeInTheDocument()
    expect(
      screen.getByRole("heading", { name: "Sleep" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("link", { name: "Shop sleep" })
    ).toHaveAttribute("href", "#goal-products")
    expect(
      screen.getByRole("heading", { name: "What the evidence says" })
    ).toBeInTheDocument()
    const evidenceLinks = screen.getAllByRole("link", { name: /Magnesium/i })
    expect(evidenceLinks[0]).toHaveAttribute(
      "href",
      "/ingredients/magnesium-glycinate"
    )
    expect(
      screen.getByRole("heading", { name: "Sleep products" })
    ).toBeInTheDocument()
    expect(screen.getByText("Compare all 5 side by side.")).toBeInTheDocument()
    expect(
      screen.getByRole("link", { name: "Compare sleep" })
    ).toHaveAttribute("href", "/goals/sleep/compare")
    expect(
      screen.getByRole("heading", { name: "Lifestyle basics" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("heading", { name: "Want a plan instead of a shelf?" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "Will these make me drowsy the next day?" })
    ).toBeInTheDocument()
  })

  it("loads Category Collection data cleanly across all 8 health goals", async () => {
    for (const goal of HEALTH_GOALS) {
      const data = await fetchGoalCollectionData(goal.slug)
      expect(data.goal.slug).toBe(goal.slug)
      expect(data.products).toHaveLength(5)
      expect(data.evidenceIngredients.length).toBeGreaterThanOrEqual(5)
      expect(data.lifestyleBasics).toHaveLength(3)
      expect(data.faqs.length).toBeGreaterThanOrEqual(2)
    }
  })
})
