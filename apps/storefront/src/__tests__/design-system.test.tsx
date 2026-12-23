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

import { TopMastBar } from "@/components/layout"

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

  it("renders TopMastBar inside Header alongside Breadcrumbs and the Figma Footer", () => {
    render(
      <div>
        <Header />
        <Breadcrumbs
          items={[{ label: "Home", href: "/" }, { label: "Sleep" }]}
        />
        <Footer />
      </div>
    )

    expect(
      screen.getByText("// Use code WELCOME10 & get 10% off on your order")
    ).toBeInTheDocument()
    expect(screen.getByRole("navigation", { name: "Breadcrumb" })).toBeInTheDocument()
    expect(screen.getAllByRole("link", { name: "Halden home" })).toHaveLength(2)
    expect(screen.getAllByText("SHOP").length).toBeGreaterThanOrEqual(2)
    expect(screen.getByText("SUPPORT")).toBeInTheDocument()
    expect(screen.getByText("THE STANDARD")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Batch certificates" })).toHaveAttribute(
      "href",
      "/batch"
    )
    expect(screen.getByText("Built by Kalvec")).toBeInTheDocument()
    expect(screen.getByText("All right reserved.")).toBeInTheDocument()
  })

  it("renders standalone TopMastBar and validates Footer newsletter signups", () => {
    render(
      <div>
        <TopMastBar />
        <Footer />
      </div>
    )

    const input = screen.getByPlaceholderText("Your email")
    const submit = screen.getByRole("button", { name: "Subscribe" })

    fireEvent.change(input, { target: { value: "invalid-email" } })
    fireEvent.click(submit)
    expect(screen.getByRole("status")).toHaveTextContent(/valid email/i)

    fireEvent.change(input, { target: { value: "research@halden.health" } })
    fireEvent.click(submit)
    expect(screen.getByRole("status")).toHaveTextContent(/Subscribed/i)
  })
})
