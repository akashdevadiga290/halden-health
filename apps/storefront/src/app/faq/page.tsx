import type { Metadata } from "next"
import { PagePlaceholder } from "@/components/layout"

export const revalidate = 3600

export const metadata: Metadata = {
  title: "Frequently Asked Questions",
  description:
    "Answers about Halden evidence grading, dosing, subscriptions, batch certificates, and shipping.",
}

/**
 * FAQ page mapped to /faq per the Halden Health site map.
 */
export default function FaqPage() {
  return (
    <PagePlaceholder
      route="/faq"
      mode="static"
      title="Questions & answers"
      subtitle="Everything you need to know about our evidence grades, subscriptions, and batch testing."
      breadcrumbs={[{ label: "Home", href: "/" }, { label: "FAQ" }]}
      sections={[
        "Formulation & Evidence Grading",
        "Subscriptions, Skipping & Pausing",
        "Shipping, Returns & Verified Reviews",
      ]}
    />
  )
}
