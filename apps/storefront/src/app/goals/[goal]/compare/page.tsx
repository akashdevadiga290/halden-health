import type { Metadata } from "next"
import { ComparePageClient } from "@/components/compare/compare-page-client"
import { fetchCompareDataset } from "@/lib/compare-catalog"
import { fetchShopCatalog } from "@/lib/shop-catalog"

export const dynamic = "force-dynamic"

/**
 * Generates dynamic page metadata reflecting the goal slug in `/goals/[goal]/compare`.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ goal: string }>
}): Promise<Metadata> {
  const { goal } = await params
  const label = goal.replace(/-/g, " ")
  return {
    title: `Compare ${label} products`,
    description:
      "Compare Halden supplements side by side by active doses, evidence grades, format, diet profile, medical cautions, and daily cost.",
  }
}

/**
 * Goal-scoped side-by-side product comparison route mapped to `/goals/[goal]/compare`.
 */
export default async function GoalComparePage({
  params,
}: {
  params: Promise<{ goal: string }>
}) {
  const { goal } = await params
  const [initialDataset, catalog] = await Promise.all([
    fetchCompareDataset(goal),
    fetchShopCatalog(),
  ])

  return (
    <ComparePageClient initialDataset={initialDataset} catalog={catalog} />
  )
}
