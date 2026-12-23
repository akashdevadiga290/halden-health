import type { Metadata } from "next"
import { ComparePageClient } from "@/components/compare/compare-page-client"
import { fetchCompareDataset } from "@/lib/compare-catalog"
import { fetchShopCatalog } from "@/lib/shop-catalog"

export const dynamic = "force-dynamic"

/**
 * Generates dynamic page metadata reflecting the active comparison goal.
 */
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ goal?: string }>
}): Promise<Metadata> {
  const { goal } = await searchParams
  const label = goal ? goal.replace(/-/g, " ") : "sleep"
  return {
    title: `Compare ${label} products`,
    description:
      "Compare Halden supplements side by side by active doses, evidence grades, format, diet profile, medical cautions, and daily cost.",
  }
}

/**
 * Dynamic side-by-side product comparison page mapped to /compare.
 */
export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<{ goal?: string }>
}) {
  const { goal } = await searchParams
  const [initialDataset, catalog] = await Promise.all([
    fetchCompareDataset(goal),
    fetchShopCatalog(),
  ])

  return (
    <ComparePageClient initialDataset={initialDataset} catalog={catalog} />
  )
}
