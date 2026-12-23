import type { Metadata } from "next"
import { MagicLinkClient } from "@/components/account/magic-link-client"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Verify Sign-In Link",
  robots: { index: false, follow: false },
}

/**
 * Landing route for single-use magic sign-in links (`/account/magic-link?token=...`).
 */
export default async function MagicLinkLandingPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>
}) {
  const { token } = await searchParams
  return <MagicLinkClient token={token} />
}
