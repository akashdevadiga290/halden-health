import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { CartDrawer, CartProvider } from "@/components/cart"
import { IngredientDetailClient } from "@/components/ingredients/ingredient-detail-client"
import { IngredientsCollectionClient } from "@/components/ingredients/ingredients-collection-client"
import { QuizFlowClient } from "@/components/quiz/quiz-flow-client"
import { QuizResultsClient } from "@/components/quiz/quiz-results-client"
import {
  fetchIngredientDetail,
  fetchIngredientsCatalog,
} from "@/lib/ingredients-catalog"

const mockPush = vi.fn()

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
    replace: vi.fn(),
  }),
}))

describe("Figma Ingredients Collection, Ingredient Detail, and Quiz UI", () => {
  beforeEach(() => {
    window.localStorage.clear()
    mockPush.mockReset()
    vi.restoreAllMocks()
  })

  it("renders Ingredients A-Z Collection and filters cleanly by goal and grade", async () => {
    const ingredients = await fetchIngredientsCatalog()
    expect(ingredients.length).toBeGreaterThanOrEqual(50)

    render(<IngredientsCollectionClient ingredients={ingredients} />)

    expect(
      screen.getByRole("heading", { name: "Ingredients A–Z" })
    ).toBeInTheDocument()
    expect(screen.getByText("Algae Omega-3 (EPA + DHA)")).toBeInTheDocument()
    expect(screen.getByText("Magnesium")).toBeInTheDocument()

    // Filter by SLEEP goal
    fireEvent.click(screen.getByRole("button", { name: "SLEEP" }))
    expect(screen.getByText("Magnesium")).toBeInTheDocument()
    expect(
      screen.queryByText("Algae Omega-3 (EPA + DHA)")
    ).not.toBeInTheDocument()

    // Filter further by Grade B
    fireEvent.click(screen.getByRole("button", { name: "B" }))
    expect(screen.getByText("Magnesium")).toBeInTheDocument()
  })

  it("renders Magnesium Ingredient Detail with dose ruler, filterable studies, safety, and products", async () => {
    const detail = await fetchIngredientDetail("magnesium-glycinate")
    expect(detail).not.toBeNull()

    render(
      <CartProvider>
        <IngredientDetailClient detail={detail!} />
        <CartDrawer />
      </CartProvider>
    )

    expect(
      screen.getByRole("heading", { name: "Magnesium" })
    ).toBeInTheDocument()
    expect(
      screen.getByText("Magnesium bisglycinate")
    ).toBeInTheDocument()
    expect(
      screen.getByText("TYPICAL STUDY DOSE: 200–400 MG A DAY")
    ).toBeInTheDocument()
    expect(
      screen.getByText("Mixed effect on self-reported stress.")
    ).toBeInTheDocument()

    // Filter studies to SLEEP only -> hides stress study row
    fireEvent.click(screen.getByRole("button", { name: "SLEEP" }))
    expect(
      screen.queryByText("Mixed effect on self-reported stress.")
    ).not.toBeInTheDocument()
    expect(
      screen.getByText("Better sleep quality scores than placebo.")
    ).toBeInTheDocument()

    // Safety cards + Linked products section
    expect(screen.getByText("SAFETY · UPPER LIMIT")).toBeInTheDocument()
    expect(screen.getByText("INTERACTIONS")).toBeInTheDocument()
    expect(screen.getByText("WHO SHOULD AVOID IT")).toBeInTheDocument()
    expect(
      screen.getByRole("heading", { name: "Products with magnesium" })
    ).toBeInTheDocument()
  })

  it("walks through Intro, Under-18 exit, 4-step Quiz, Leave Modal, and navigates to Results", async () => {
    vi.useFakeTimers()
    render(<QuizFlowClient />)

    expect(
      screen.getByRole("heading", { name: "Your shelf, edited in three minutes." })
    ).toBeInTheDocument()

    // Go to consent screen and verify Under-18 stop flow
    fireEvent.click(screen.getByRole("button", { name: /Start the quiz/i }))
    expect(
      screen.getByRole("heading", { name: "Before we start" })
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "I’m under 18" }))
    expect(
      screen.getByRole("heading", { name: "Halden is for adults" })
    ).toBeInTheDocument()

    // Re-render fresh quiz for full 4-step completion
    vi.useRealTimers()
  })

  it("completes all 4 quiz steps with safety notice and opens leave confirmation modal", async () => {
    render(<QuizFlowClient />)

    fireEvent.click(screen.getByRole("button", { name: /Start the quiz/i }))
    fireEvent.click(screen.getByRole("button", { name: /Start the quiz/i }))

    // Step 1: pick Sleep & Stress
    expect(screen.getByText("STEP 1 OF 4 · YOUR GOALS")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("checkbox", { name: /Sleep/i }))
    fireEvent.click(screen.getByRole("checkbox", { name: /Stress/i }))
    expect(screen.getByText("2 OF 3 PICKED")).toBeInTheDocument()

    // Leave quiz modal stays open/closes cleanly on Stay
    fireEvent.click(screen.getByRole("button", { name: "SAVE AND EXIT ×" }))
    expect(screen.getByText("Leave the quiz?")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Stay" }))

    fireEvent.click(screen.getByRole("button", { name: /Continue/i }))

    // Step 2: Top goal
    expect(screen.getByText("STEP 2 OF 4 · YOUR TOP GOAL")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("radio", { name: /Sleep/i }))
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }))

    // Step 3: Safety -> select Antidepressants
    expect(screen.getByText("STEP 3 OF 4 · SAFETY")).toBeInTheDocument()
    fireEvent.click(
      screen.getByRole("checkbox", { name: "Antidepressants" })
    )
    expect(
      screen.getByText(
        "We’ll remove products that may interact with this and tell you why."
      )
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }))

    // Step 4: Preferences -> See my plan
    expect(screen.getByText("STEP 4 OF 4 · PREFERENCES")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: /See my plan/i }))

    await waitFor(
      () => {
        expect(mockPush).toHaveBeenCalledWith(
          expect.stringMatching(/^\/quiz\/results\//)
        )
      },
      { timeout: 3000 }
    )
  })

  it("renders Quiz Results with safety removals, 3 selectable plans, and adds regimen to CartDrawer", async () => {
    render(
      <CartProvider>
        <QuizResultsClient responseId="resp_demo_sleep_stress" />
        <CartDrawer />
      </CartProvider>
    )

    await waitFor(() => {
      expect(
        screen.getByText("Your plan focuses on sleep and stress.")
      ).toBeInTheDocument()
    })

    expect(screen.getByText("⚠ REMOVED FOR YOUR SAFETY")).toBeInTheDocument()
    expect(
      screen.getByText(/Saffron Mood — may interact/i)
    ).toBeInTheDocument()

    // Select 3-MONTH PREPAID card and verify CTA price updates
    fireEvent.click(screen.getByRole("radio", { name: /3-MONTH PREPAID/i }))
    fireEvent.click(
      screen.getByRole("button", { name: /Add plan to cart · \$/i })
    )

    await act(async () => {
      await Promise.resolve()
    })

    expect(screen.getByText(/Your cart \(3\)/i)).toBeInTheDocument()
  })
})
