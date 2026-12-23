import type { Metadata } from "next"
import { AccountPageClient } from "@/components/account/account-page-client"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Subscriptions",
  robots: { index: false, follow: false },
}

/**
 * Customer subscriptions route (`/account/subscriptions`) opening the unified Account Subscription tab.
 */
export default function AccountSubscriptionsIndexPage() {
  return (
    <AccountPageClient
      initialTab="subscription"
      currentPath="/account/subscriptions"
    />
  )
}
