import type { Metadata } from "next"
import { InteractionCheckerClient } from "@/components/interactions/interaction-checker-client"
import { fetchShopCatalog } from "@/lib/shop-catalog"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Interaction Checker",
  description:
    "Check medications, life-stage considerations, sensitivities, and diet restrictions against all 40 Halden Health supplements.",
}

/**
 * Interactive medication and condition interaction checker mapped to /interactions.
 */
export default async function InteractionsPage({
  searchParams,
}: {
  searchParams: Promise<{ product?: string }>
}) {
  const { product } = await searchParams
  const catalog = await fetchShopCatalog()

  return (
    <InteractionCheckerClient
      catalog={catalog}
      initialProductHandle={product ?? null}
    />
  )
}
