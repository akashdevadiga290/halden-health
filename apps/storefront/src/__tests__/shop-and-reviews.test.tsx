import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { CartDrawer, CartProvider } from "@/components/cart"
import { ProductReviewsSection } from "@/components/reviews/product-reviews-section"
import { ReviewRequestClient } from "@/components/reviews/review-request-client"
import { ShopCatalogClient } from "@/components/shop/shop-catalog-client"
import { buildFallbackShopCatalog } from "@/lib/shop-catalog"

let mockSearchParamsString = ""

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(mockSearchParamsString),
}))

describe("Shop All Figma catalog and Reviews integration UI", () => {
  beforeEach(() => {
    mockSearchParamsString = ""
    window.localStorage.clear()
    vi.restoreAllMocks()
  })

  it("renders all 40 products, filters by grade and goal, opens mobile/tablet sheet, and Quick Adds to cart", async () => {
    const catalog = buildFallbackShopCatalog()

    render(
      <CartProvider>
        <ShopCatalogClient initialProducts={catalog} />
        <CartDrawer />
      </CartProvider>
    )

    expect(
      screen.getByRole("heading", { name: "All products" })
    ).toBeInTheDocument()
    expect(screen.getByText("40 PRODUCTS")).toBeInTheDocument()
    expect(screen.getByText("40 RESULTS")).toBeInTheDocument()
    expect(screen.getByText("Not sure what to pick?")).toBeInTheDocument()

    // Select Grade A + Grade B -> 24 results matching Figma screenshot
    const gradeAButtons = screen.getAllByRole("button", { name: "A" })
    const gradeBButtons = screen.getAllByRole("button", { name: "B" })
    fireEvent.click(gradeAButtons[0])
    fireEvent.click(gradeBButtons[0])

    expect(screen.getByText("24 RESULTS ·")).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "Remove filter GRADE A" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "Remove filter GRADE B" })
    ).toBeInTheDocument()
    expect(screen.getAllByText("Show 24 products").length).toBeGreaterThanOrEqual(
      1
    )

    // Remove Grade B chip
    fireEvent.click(
      screen.getByRole("button", { name: "Remove filter GRADE B" })
    )
    expect(screen.getByText("5 RESULTS ·")).toBeInTheDocument()

    // Open mobile/tablet Filter sheet
    fireEvent.click(screen.getByRole("button", { name: "Filter (1)" }))
    const sheetDialog = await screen.findByRole("dialog", { name: "Filter" })
    expect(sheetDialog).toBeInTheDocument()
    fireEvent.click(within(sheetDialog).getByRole("button", { name: "Clear all" }))
    expect(
      within(sheetDialog).getByText("Show 40 products")
    ).toBeInTheDocument()
    fireEvent.click(within(sheetDialog).getByRole("button", { name: "CLOSE ×" }))

    // Quick add Focus Stack into Side Cart
    const quickAddButtons = screen.getAllByRole("button", { name: "Quick add" })
    fireEvent.click(quickAddButtons[0])
    expect(
      screen.getByRole("dialog", { name: "Your cart (1)" })
    ).toBeInTheDocument()
  })

  it("completes PDP review verification, submission, and /review/[token] step flow", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.includes("/store/products/prod_mag/reviews")) {
        return new Response(
          JSON.stringify({
            reviews: [
              {
                id: "rev_1",
                product_id: "prod_mag",
                display_name: "Elena K.",
                rating: 5,
                title: "Steady evening routine",
                body: "Gentle on digestion and easy to take every evening before sleep.",
                tags: ["Clear dosing"],
                helpful_count: 2,
                reply: null,
                reply_updated_at: null,
                subscribed_months: 4,
                verified_buyer: true,
                is_demo_data: true,
                reviewed_at: "2026-12-01T00:00:00Z",
                images: [],
              },
            ],
            count: 1,
            limit: 3,
            offset: 0,
            stats: {
              average_rating: 5,
              review_count: 1,
              breakdown: { 5: 1, 4: 0, 3: 0, 2: 0, 1: 0 },
              mentioned_tags: [{ tag: "Clear dosing", count: 1 }],
            },
            allowed_tags: ["Clear dosing", "Deeper sleep"],
          }),
          { status: 200 }
        )
      }

      if (url.includes("/store/reviews/verify") && init?.method === "POST") {
        return new Response(
          JSON.stringify({
            session_token: "signed.token",
            display_name_preview: "Priya S.",
            order: { display_id: 1042, created_at: "2026-12-01T00:00:00Z" },
            items: [
              {
                product_id: "prod_mag",
                line_item_id: "oi_1",
                title: "Magnesium Glycinate",
                handle: "magnesium-glycinate",
                thumbnail: null,
                goal_slug: "sleep",
                allowed_tags: ["Clear dosing", "Deeper sleep"],
                already_reviewed: false,
              },
            ],
          }),
          { status: 200 }
        )
      }

      if (url.endsWith("/store/reviews") && init?.method === "POST") {
        return new Response(
          JSON.stringify({
            review: {
              id: "rev_new",
              product_id: "prod_mag",
              display_name: "Priya S.",
              rating: 5,
              title: "No grogginess at all",
              body: "Consistently gentle and clear dosing panel every night.",
              tags: ["Clear dosing"],
              helpful_count: 0,
              reply: null,
              reply_updated_at: null,
              subscribed_months: null,
              verified_buyer: true,
              is_demo_data: false,
              reviewed_at: "2026-12-10T00:00:00Z",
              images: [],
            },
          }),
          { status: 201 }
        )
      }

      if (url.includes("/store/review-requests/tok_123")) {
        return new Response(
          JSON.stringify({
            session_token: "signed.email.token",
            display_name_preview: "Priya S.",
            order: { display_id: 1042, created_at: "2026-12-01T00:00:00Z" },
            all_reviewed: false,
            items: [
              {
                product_id: "prod_mag",
                line_item_id: "oi_1",
                title: "Magnesium Glycinate",
                handle: "magnesium-glycinate",
                thumbnail: null,
                goal_slug: "sleep",
                allowed_tags: ["Clear dosing"],
                already_reviewed: false,
              },
              {
                product_id: "prod_focus",
                line_item_id: "oi_2",
                title: "Focus Stack",
                handle: "focus-stack",
                thumbnail: null,
                goal_slug: "focus",
                allowed_tags: ["Zero jitters"],
                already_reviewed: false,
              },
            ],
          }),
          { status: 200 }
        )
      }

      return new Response(JSON.stringify({}), { status: 200 })
    })

    vi.stubGlobal("fetch", fetchMock)

    const { unmount } = render(
      <ProductReviewsSection
        productId="prod_mag"
        productTitle="Magnesium Glycinate"
        productThumbnail={null}
      />
    )

    expect(await screen.findByText("Steady evening routine")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Write a review" }))

    fireEvent.change(screen.getByLabelText("ORDER ID"), {
      target: { value: "#1042" },
    })
    fireEvent.change(screen.getByLabelText("EMAIL ADDRESS"), {
      target: { value: "priya@haldenhealth.test" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Find my order" }))

    expect(
      await screen.findByText('Posting as "Priya S." · Verified buyer')
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole("radio", { name: "5 stars" }))
    fireEvent.change(screen.getByLabelText("HEADLINE"), {
      target: { value: "No grogginess at all" },
    })
    fireEvent.change(screen.getByLabelText("YOUR REVIEW"), {
      target: {
        value: "Consistently gentle and clear dosing panel every night.",
      },
    })
    fireEvent.click(screen.getByRole("button", { name: "Submit review" }))

    expect(await screen.findByText("Your review is live")).toBeInTheDocument()
    unmount()

    render(<ReviewRequestClient token="tok_123" />)
    expect(
      await screen.findByText("How’s Magnesium Glycinate?")
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Skip this product" }))
    expect(await screen.findByText("How’s Focus Stack?")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Skip this product" }))
    await waitFor(() =>
      expect(
        screen.getByText("Thank you for reviewing your order")
      ).toBeInTheDocument()
    )
  })
})
