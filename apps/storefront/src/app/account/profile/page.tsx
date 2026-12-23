import type { Metadata } from "next"
import { AccountPageClient } from "@/components/account/account-page-client"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Health Profile & Details",
  robots: { index: false, follow: false },
}

/**
 * Customer profile and quiz answers route (`/account/profile`) opening the Account Details tab.
 */
export default function AccountProfilePage() {
  return (
    <AccountPageClient initialTab="details" currentPath="/account/profile" />
  )
}
