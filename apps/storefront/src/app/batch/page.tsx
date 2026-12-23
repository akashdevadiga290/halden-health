import type { Metadata } from "next"
import { BatchLookupClient } from "@/components/batch/batch-lookup-client"
import { lookupBatchCertificate } from "@/lib/batch-lookup"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Batch Certificate Lookup",
  description:
    "Look up third-party purity, heavy metals, microbes, and potency certificates using the batch code printed on your bottle.",
}

/**
 * Batch COA lookup page mapped to `/batch`.
 */
export default async function BatchLookupPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>
}) {
  const { code } = await searchParams
  const targetCode = (code ?? "HD-2412-07").trim().toUpperCase()
  const certificate = await lookupBatchCertificate(targetCode)

  return (
    <BatchLookupClient
      initialCode={targetCode}
      initialCertificate={certificate}
    />
  )
}
