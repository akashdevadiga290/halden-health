import type { Metadata } from "next"
import { AccountPageClient } from "@/components/account/account-page-client"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Order Details",
  robots: { index: false, follow: false },
}

/**
 * Single order detail route (`/account/orders/[id]`) opening the unified Account Order detail view.
 */
export default async function AccountOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  return (
    <AccountPageClient
      initialTab="orders"
      initialOrderId={id}
      currentPath={`/account/orders/${id}`}
    />
  )
}
