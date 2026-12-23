import type { Metadata } from "next"
import { AccountPageClient } from "@/components/account/account-page-client"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Order History",
  robots: { index: false, follow: false },
}

/**
 * Customer order history route (`/account/orders`) opening the unified Account Orders tab.
 */
export default function AccountOrdersPage() {
  return (
    <AccountPageClient initialTab="orders" currentPath="/account/orders" />
  )
}
