import type { Metadata } from "next"
import { PagePlaceholder } from "@/components/layout"

export const revalidate = 3600

export const metadata: Metadata = {
  title: "How We Grade Evidence",
  description:
    "How Halden assigns A, B, and C clinical evidence grades across every supplement and health goal.",
}

/**
 * Placeholder Evidence Grading Methodology page for /science/how-we-grade.
 */
export default function HowWeGradePage() {
  return (
    <PagePlaceholder
      route="/science/how-we-grade"
      mode="static"
      title="How we grade evidence"
      subtitle="Each ingredient is graded per health goal on human trial quality, consistency, and honest limitations."
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Science", href: "/science" },
        { label: "How we grade" },
      ]}
      sections={[
        "Criteria for Grade A (Strong), Grade B (Moderate), and Grade C (Early)",
        "Dose Matching Rules (Study Dose vs Formula Dose)",
        "Why Lower-Evidence Claims Are Explicitly Flagged",
      ]}
    />
  )
}
