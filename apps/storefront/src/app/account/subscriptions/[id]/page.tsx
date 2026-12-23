import type { Metadata } from "next"
import { AccountPageClient } from "@/components/account/account-page-client"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Manage Subscription",
  robots: { index: false, follow: false },
}

/**
 * Subscription detail route (`/account/subscriptions/[id]`) focusing the requested subscription.
 */
export default async function AccountSubscriptionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  return (
    <AccountPageClient
      initialTab="subscription"
      initialSubscriptionId={id}
      currentPath={`/account/subscriptions/${id}`}
    />
  )
}
