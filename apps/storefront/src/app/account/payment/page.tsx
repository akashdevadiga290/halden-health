import type { Metadata } from "next"
import { AccountPageClient } from "@/components/account/account-page-client"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Payment Methods & Addresses",
  robots: { index: false, follow: false },
}

/**
 * Payment methods and shipping address route (`/account/payment`) opening the Account Details tab.
 */
export default function AccountPaymentPage() {
  return (
    <AccountPageClient
      initialTab="details"
      initialDetailsSection="address"
      currentPath="/account/payment"
    />
  )
}
