import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { PdpPageClient } from "@/components/pdp/pdp-page-client"
import { fetchPdpProductDetail } from "@/lib/pdp-catalog"
import { fetchStoreProductReviews } from "@/lib/reviews"
import { buildFallbackShopCatalog } from "@/lib/shop-catalog"

export const revalidate = 3600

/**
 * Declares all 40 Halden Health catalog product handles for static route generation.
 */
export function generateStaticParams() {
  return buildFallbackShopCatalog().map((product) => ({
    handle: product.handle,
  }))
}

/**
 * Generates dynamic metadata for a product detail route.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ handle: string }>
}): Promise<Metadata> {
  const { handle } = await params
  const detail = await fetchPdpProductDetail(handle)
  if (!detail) {
    return { title: "Product Not Found" }
  }
  return {
    title: detail.product.title,
    description: detail.tagline,
  }
}

/**
 * Product detail page for `/products/[handle]` implementing the Figma PDP design
 * with gallery, buy box (subscribe vs one-time, cadence, qty), clinical facts,
 * evidence/cautions/batch cards, live verified Reviews, Pairs well with, and FAQ.
 */
export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ handle: string }>
}) {
  const { handle } = await params
  const [detail, initialReviews] = await Promise.all([
    fetchPdpProductDetail(handle),
    fetchStoreProductReviews({
      productIdOrHandle: handle,
      limit: 3,
      offset: 0,
      revalidateSeconds: 300,
    }),
  ])

  if (!detail) {
    notFound()
  }

  return <PdpPageClient detail={detail} initialReviews={initialReviews} />
}
