import type { Metadata } from "next"
import { PagePlaceholder } from "@/components/layout"

export const revalidate = 3600

export const metadata: Metadata = {
  title: "Health & Demo Store Disclaimer",
}

/**
 * Placeholder FDA & demo-data Disclaimer page for /disclaimer.
 */
export default function DisclaimerPage() {
  return (
    <PagePlaceholder
      route="/disclaimer"
      mode="static"
      title="FDA & demo data disclaimer"
      subtitle="These statements have not been evaluated by the Food and Drug Administration. These products are not intended to diagnose, treat, cure or prevent any disease."
      breadcrumbs={[{ label: "Home", href: "/" }, { label: "Disclaimer" }]}
      sections={[
        "FDA Educational Notice",
        "Halden Demo Store Notice (Mock Products, Studies, Certificates & Reviews)",
        "Clinician Guidance & Medication Interaction Reminder",
      ]}
    />
  )
}
