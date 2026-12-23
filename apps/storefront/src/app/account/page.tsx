import type { Metadata } from "next"
import { AccountPageClient } from "@/components/account/account-page-client"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Account",
  robots: { index: false, follow: false },
}

/**
 * Primary customer account overview page (`/account`) opening on Subscription,
 * or Orders when the signed-in customer has no subscriptions yet.
 */
export default function AccountHomePage() {
  return (
    <AccountPageClient
      initialTab="subscription"
      defaultToOrdersIfNoSubscriptions
      currentPath="/account"
    />
  )
}
