import type { Metadata } from "next"
import { CheckoutPageClient } from "@/components/checkout"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Checkout",
  robots: { index: false, follow: false },
}

/**
 * Private single-page checkout route mapped to `/checkout`.
 */
export default function CheckoutPage() {
  return <CheckoutPageClient />
}
