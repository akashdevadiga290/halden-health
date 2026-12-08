import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { Breadcrumbs, Footer, Header, PathSwitcher } from "@/components/layout"
import {
  Badge,
  Button,
  Checkbox,
  DemoDataLabel,
  Input,
  Tag,
} from "@/components/ui"

describe("Halden design system and layout", () => {
  it("renders clinical UI primitives with accessible attributes", () => {
    render(
      <div>
        <Button>Add to cart</Button>
        <Input label="Batch code" placeholder="HL-001" />
        <Badge variant="gradeA">Grade A</Badge>
        <Tag>Vegan</Tag>
        <Checkbox label="Consent" />
        <DemoDataLabel />
      </div>
    )

    expect(screen.getByRole("button", { name: "Add to cart" })).toBeInTheDocument()
    expect(screen.getByLabelText("Batch code")).toBeInTheDocument()
    expect(screen.getByText("Grade A")).toBeInTheDocument()
    expect(screen.getByText("Vegan")).toBeInTheDocument()
    expect(screen.getByLabelText("Consent")).toBeInTheDocument()
    expect(screen.getByText("Demo data")).toBeInTheDocument()
  })

  it("switches entry paths and persists to cookie", () => {
    render(<PathSwitcher />)
    const planButton = screen.getByRole("button", { name: "Plan" })
    fireEvent.click(planButton)

    expect(planButton).toHaveAttribute("aria-pressed", "true")
    expect(document.cookie).toContain("halden_entry_path=plan")
  })

  it("renders Header, Breadcrumbs, and Footer with FDA disclaimer and Demo data notice", () => {
    render(
      <div>
        <Header />
        <Breadcrumbs
          items={[{ label: "Home", href: "/" }, { label: "Sleep" }]}
        />
        <Footer />
      </div>
    )

    expect(screen.getAllByText("Halden Health").length).toBeGreaterThanOrEqual(2)
    expect(screen.getByRole("navigation", { name: "Breadcrumb" })).toBeInTheDocument()
    expect(
      screen.getByText(/not intended to diagnose, treat, cure, or prevent any disease/i)
    ).toBeInTheDocument()
    expect(screen.getByText(/Demo data notice:/i)).toBeInTheDocument()
  })
})
