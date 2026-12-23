import type { Metadata } from "next"
import { BatchLookupClient } from "@/components/batch/batch-lookup-client"
import { lookupBatchCertificate } from "@/lib/batch-lookup"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Batch Certificate",
  robots: { index: false, follow: false },
}

/**
 * Direct batch certificate lookup route mapped to `/quality/[batch]`.
 */
export default async function QualityBatchPage({
  params,
}: {
  params: Promise<{ batch: string }>
}) {
  const { batch } = await params
  const normalizedCode = decodeURIComponent(batch).trim().toUpperCase()
  const certificate = await lookupBatchCertificate(normalizedCode)

  return (
    <BatchLookupClient
      initialCode={normalizedCode}
      initialCertificate={certificate}
    />
  )
}
