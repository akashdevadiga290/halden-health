import type { Metadata } from "next"
import { PagePlaceholder } from "@/components/layout"

export const revalidate = 3600

export const metadata: Metadata = {
  title: "Terms of Service",
}

/**
 * Placeholder Terms of Service legal page for /terms.
 */
export default function TermsOfServicePage() {
  return (
    <PagePlaceholder
      route="/terms"
      mode="static"
      title="Terms of service"
      subtitle="Subscription terms, renewal windows, pause/skip/cancel policies, and demo storefront notices."
      breadcrumbs={[{ label: "Home", href: "/" }, { label: "Terms" }]}
      sections={[
        "Demo Store & Educational Supplement Use",
        "Recurring Subscription Billing & Self-Serve Cancellation",
        "Prepaid Plan & Refund Policy",
      ]}
    />
  )
}
