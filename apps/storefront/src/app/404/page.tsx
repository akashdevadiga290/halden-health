import type { Metadata } from "next"
import { NotFoundView } from "@/components/layout/not-found-view"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Page Not Found",
  robots: { index: false, follow: false },
}

/**
 * Explicit /404 system route mapped per the Halden Health site map, sharing the Figma 404 view.
 */
export default function SystemNotFoundRoutePage() {
  return <NotFoundView />
}
