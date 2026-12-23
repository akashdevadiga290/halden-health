import type { Metadata } from "next"
import { IngredientsCollectionClient } from "@/components/ingredients/ingredients-collection-client"
import {
  fetchIngredientsCatalog,
  INGREDIENT_GOAL_FILTERS,
  type IngredientGoalFilterSlug,
} from "@/lib/ingredients-catalog"
import type { ShopGrade } from "@/lib/shop-catalog"

export const metadata: Metadata = {
  title: "Ingredients A–Z | Halden Health",
  description:
    "Browse every active ingredient we use, its evidence grade for each health goal, and studied dose.",
}

export const revalidate = 3600

/**
 * Parses an optional URL goal parameter into a supported IngredientGoalFilterSlug.
 */
function parseInitialGoal(rawGoal?: string): IngredientGoalFilterSlug {
  const normalized = (rawGoal ?? "").trim().toLowerCase()
  const match = INGREDIENT_GOAL_FILTERS.find((item) => item.slug === normalized)
  return match ? match.slug : "all"
}

/**
 * Parses an optional URL grade parameter into a valid ShopGrade filter.
 */
function parseInitialGrade(rawGrade?: string): ShopGrade | null {
  const normalized = (rawGrade ?? "").trim().toUpperCase()
  if (normalized === "A" || normalized === "B" || normalized === "C") {
    return normalized
  }
  return null
}

/**
 * Server Component entry for the Halden Health A-Z Ingredients explorer (`/ingredients`).
 */
export default async function IngredientsPage({
  searchParams,
}: {
  searchParams: Promise<{ goal?: string; grade?: string }>
}) {
  const [resolvedParams, ingredients] = await Promise.all([
    searchParams,
    fetchIngredientsCatalog(),
  ])

  return (
    <IngredientsCollectionClient
      ingredients={ingredients}
      initialGoal={parseInitialGoal(resolvedParams.goal)}
      initialGrade={parseInitialGrade(resolvedParams.grade)}
    />
  )
}
