import type { Metadata } from "next"
import { CartPageClient } from "@/components/cart"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Your cart",
  robots: { index: false, follow: false },
}

/**
 * Private full-page cart route rendering the Figma Cart design.
 */
export default function CartPage() {
  return <CartPageClient />
}
