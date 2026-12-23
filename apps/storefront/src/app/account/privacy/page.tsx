import type { Metadata } from "next"
import { AccountPageClient } from "@/components/account/account-page-client"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Privacy & Data Preferences",
  robots: { index: false, follow: false },
}

/**
 * Privacy and GDPR data preferences route (`/account/privacy`) opening the Account Details tab.
 */
export default function AccountPrivacyPage() {
  return (
    <AccountPageClient initialTab="details" currentPath="/account/privacy" />
  )
}
