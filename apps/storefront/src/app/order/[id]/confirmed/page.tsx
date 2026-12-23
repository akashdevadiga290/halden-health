import { redirect } from "next/navigation"

/**
 * Legacy order confirmation route redirecting to /order/confirmed/[id] per the Halden Health site map.
 */
export default async function LegacyOrderConfirmedRedirectPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  redirect(`/order/confirmed/${encodeURIComponent(id)}`)
}
