import * as React from "react"
import type { Metadata } from "next"
import { ReviewRequestClient } from "@/components/reviews/review-request-client"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Review Your Order | Halden Health",
  robots: { index: false, follow: false },
}

/**
 * Private step-by-step verified buyer review request page (`/review/[token]`).
 */
export default async function ReviewRequestPage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params

  return (
    <React.Suspense
      fallback={
        <div className="mx-auto max-w-[680px] px-[16px] py-[64px] font-geistMono text-[14px] uppercase text-[#666]">
          Loading your review form...
        </div>
      }
    >
      <ReviewRequestClient token={token} />
    </React.Suspense>
  )
}
