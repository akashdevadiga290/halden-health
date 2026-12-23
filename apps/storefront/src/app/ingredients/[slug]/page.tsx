import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { IngredientDetailClient } from "@/components/ingredients/ingredient-detail-client"
import {
  fetchIngredientDetail,
  getAllFallbackIngredientSlugs,
} from "@/lib/ingredients-catalog"

export const revalidate = 3600

/**
 * Generates static route params for all Halden Health ingredients and Figma editorial aliases.
 */
export async function generateStaticParams(): Promise<Array<{ slug: string }>> {
  return getAllFallbackIngredientSlugs().map((slug) => ({ slug }))
}

/**
 * Builds page title and meta description dynamically for each ingredient monograph.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const detail = await fetchIngredientDetail(slug)
  if (!detail) {
    return {
      title: "Ingredient Not Found | Halden Health",
    }
  }
  return {
    title: `${detail.name} Evidence, Dose & Safety | Halden Health`,
    description:
      detail.description ??
      `Clinical evidence grade, studied dose range, and safety notes for ${detail.name}.`,
  }
}

/**
 * Server Component route for `/ingredients/[slug]` rendering evidence grades, dose ruler,
 * studies, safety notes, and matching products.
 */
export default async function IngredientDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const detail = await fetchIngredientDetail(slug)

  if (!detail) {
    notFound()
  }

  return <IngredientDetailClient detail={detail} />
}
