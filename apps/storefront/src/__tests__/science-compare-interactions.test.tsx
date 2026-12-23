import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { CartDrawer, CartProvider } from "@/components/cart"
import { ComparePageClient } from "@/components/compare/compare-page-client"
import { InteractionCheckerClient } from "@/components/interactions/interaction-checker-client"
import { ScienceHubClient } from "@/components/science/science-hub-client"
import { buildCompareDatasetFromCatalog } from "@/lib/compare-catalog"
import {
  mapSeverityToBadgeLabel,
  runOfflineSafetyCheck,
} from "@/lib/safety-checker"
import { buildFallbackShopCatalog } from "@/lib/shop-catalog"

const routerReplaceMock = vi.fn()

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: routerReplaceMock,
    push: vi.fn(),
  }),
}))

describe("Science Hub, Compare, and Interaction Checker UI", () => {
  beforeEach(() => {
    window.localStorage.clear()
    routerReplaceMock.mockReset()
    vi.restoreAllMocks()
  })

  it("renders Science Hub sections, methodology link, batch lookup CTA, 8 goals, and merged glossary", () => {
    render(
      <ScienceHubClient
        sanityGlossaryTerms={[
          {
            _id: "gloss-custom",
            term: "Chelation",
            slug: "chelation",
            shortDefinition:
              "Binding a mineral to an amino acid to support gentle absorption.",
          },
        ]}
      />
    )

    expect(
      screen.getByRole("heading", { name: "The science behind Halden" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("link", { name: "Full methodology" })
    ).toHaveAttribute("href", "/science/how-we-grade")
    expect(
      screen.getByRole("link", { name: "Look up a batch" })
    ).toHaveAttribute("href", "/batch")
    expect(
      screen.getByText("L-THEANINE 100 MG · STUDIED 200–400 MG · GAP SHOWN")
    ).toBeInTheDocument()
    expect(screen.getByText("POTENCY VS LABEL")).toBeInTheDocument()
    expect(screen.getAllByRole("link", { name: /READ MORE/i })).toHaveLength(8)
    expect(screen.getByText("Adaptogen")).toBeInTheDocument()
    expect(screen.getByText("Chelation")).toBeInTheDocument()
  })

  it("renders Compare Sleep products side-by-side, switches goals, and quick-adds to cart", async () => {
    const catalog = buildFallbackShopCatalog()
    const initialSleep = buildCompareDatasetFromCatalog("sleep", catalog)

    render(
      <CartProvider>
        <ComparePageClient initialDataset={initialSleep} catalog={catalog} />
        <CartDrawer />
      </CartProvider>
    )

    expect(
      screen.getByRole("heading", { name: "Compare sleep products" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("link", { name: "← BACK TO SLEEP" })
    ).toHaveAttribute("href", "/goals/sleep")
    expect(screen.getByText("5 PRODUCTS")).toBeInTheDocument()
    expect(
      screen.getAllByText("Magnesium (as glycinate) 200 mg").length
    ).toBeGreaterThan(0)
    expect(
      screen.getAllByText("You take blood thinners").length
    ).toBeGreaterThan(0)

    // Switch goal to Stress via compact goal switcher
    fireEvent.click(screen.getByRole("button", { name: "Stress" }))
    expect(
      screen.getByRole("heading", { name: "Compare stress products" })
    ).toBeInTheDocument()
    expect(routerReplaceMock).toHaveBeenCalledWith("/compare?goal=stress", {
      scroll: false,
    })

    // Quick add Saffron Mood to cart
    const quickAddButtons = screen.getAllByRole("button", {
      name: "Quick add Saffron Mood",
    })
    fireEvent.click(quickAddButtons[0])

    expect(
      await screen.findByRole("dialog", { name: "Your cart (1)" })
    ).toBeInTheDocument()
  })

  it("starts empty on Interaction Checker, maps severities cleanly, and evaluates across 40 products", async () => {
    const catalog = buildFallbackShopCatalog()
    expect(catalog).toHaveLength(40)

    expect(mapSeverityToBadgeLabel("exclude")).toBe("AVOID")
    expect(mapSeverityToBadgeLabel("caution")).toBe("CAUTION")
    expect(mapSeverityToBadgeLabel("note")).toBe("TIMING")

    const expectedResult = runOfflineSafetyCheck(
      catalog,
      ["thyroid_medication", "antidepressants"],
      ["pregnant_or_breastfeeding"]
    )
    expect(expectedResult.flags.length).toBeGreaterThan(0)

    const fetchMock = vi.fn(async () => {
      return new Response(JSON.stringify(expectedResult), { status: 200 })
    })
    vi.stubGlobal("fetch", fetchMock)

    render(
      <InteractionCheckerClient
        catalog={catalog}
        initialProductHandle="magnesium-glycinate"
      />
    )

    expect(
      screen.getByRole("heading", { name: "No triggers selected" })
    ).toBeInTheDocument()
    expect(
      screen.getByText("40 HALDEN PRODUCTS AVAILABLE TO CHECK")
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Magnesium Glycinate — select medications/i)
    ).toBeInTheDocument()

    // Select Levothyroxine (thyroid), Sertraline / SSRIs, and Pregnancy
    fireEvent.click(
      screen.getByRole("button", { name: "+ Levothyroxine (thyroid)" })
    )
    fireEvent.click(
      screen.getByRole("button", { name: "+ Sertraline / SSRIs" })
    )
    fireEvent.click(
      screen.getByRole("button", { name: "+ Pregnancy or breastfeeding" })
    )

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalled()
    })

    expect(
      screen.getByText("FOR 2 MEDICATIONS, 1 CONDITION")
    ).toBeInTheDocument()
    expect(screen.getAllByText("AVOID").length).toBeGreaterThan(0)
    expect(screen.getAllByText("CAUTION").length).toBeGreaterThan(0)
    expect(screen.getAllByText("TIMING").length).toBeGreaterThan(0)
    expect(
      screen.getByText("Other Products Not Flagged For Your Choices", {
        exact: false,
      })
    ).toBeInTheDocument()
  })
})
