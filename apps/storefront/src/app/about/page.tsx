import type { Metadata } from "next"
import { PagePlaceholder } from "@/components/layout"

export const revalidate = 3600

export const metadata: Metadata = {
  title: "About Halden Health",
  description:
    "How Halden Health builds transparent, evidence-graded supplements with clear dosing and independent batch testing.",
}

/**
 * About page mapped to /about per the Halden Health site map.
 */
export default function AboutPage() {
  return (
    <PagePlaceholder
      route="/about"
      mode="static"
      title="About Halden Health"
      subtitle="Evidence-graded supplements with open clinical dosing, zero proprietary blends, and verified batch testing."
      breadcrumbs={[{ label: "Home", href: "/" }, { label: "About" }]}
      sections={[
        "Our Standard: Full Label Transparency",
        "How We Grade Ingredients (A / B / C)",
        "Independent Batch Testing & Built by Kalvec",
      ]}
    />
  )
}
