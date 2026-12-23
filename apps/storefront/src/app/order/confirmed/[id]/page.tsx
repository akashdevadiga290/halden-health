import type { Metadata } from "next"
import { OrderConfirmationClient } from "@/components/checkout"
import { fetchOrderConfirmationServerData } from "@/lib/order-confirmation"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Order Confirmed",
  robots: { index: false, follow: false },
}

/**
 * Private order confirmation route mapped to `/order/confirmed/[id]`.
 */
export default async function CanonicalOrderConfirmedPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const decodedId = decodeURIComponent(id)
  const initialServerOrder = await fetchOrderConfirmationServerData(decodedId)

  return (
    <OrderConfirmationClient
      orderId={decodedId}
      initialServerOrder={initialServerOrder}
    />
  )
}
