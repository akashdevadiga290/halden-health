import type { Metadata } from "next"
import { PagePlaceholder } from "@/components/layout"

export const revalidate = 3600

export const metadata: Metadata = {
  title: "Privacy Policy",
}

/**
 * Placeholder Privacy Policy legal page for /privacy.
 */
export default function PrivacyPolicyPage() {
  return (
    <PagePlaceholder
      route="/privacy"
      mode="static"
      title="Privacy policy"
      subtitle="How Halden Health encrypts sensitive quiz answers at rest, logs access, and supports full one-click health data export and deletion."
      breadcrumbs={[{ label: "Home", href: "/" }, { label: "Privacy" }]}
      sections={[
        "Explicit Consent & AES-256-GCM Field Encryption",
        "Delete My Data & Export My Data Rights",
        "Analytics Cookie Consent (PostHog)",
      ]}
    />
  )
}
