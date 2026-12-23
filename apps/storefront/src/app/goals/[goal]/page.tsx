import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { GoalCollectionClient } from "@/components/goals/goal-collection-client"
import { fetchGoalCollectionData } from "@/lib/goal-collection"
import { HEALTH_GOALS } from "@/lib/goals"

export const revalidate = 3600

/**
 * Declares all 8 primary health goal slugs for static route generation.
 */
export function generateStaticParams() {
  return HEALTH_GOALS.map((goal) => ({ goal: goal.slug }))
}

/**
 * Generates dynamic metadata for a specific health goal collection route.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ goal: string }>
}): Promise<Metadata> {
  const { goal: slug } = await params
  const match = HEALTH_GOALS.find((g) => g.slug === slug.toLowerCase())
  if (!match) {
    return { title: "Goal Not Found" }
  }
  return {
    title: `${match.label} Supplements`,
    description: match.description,
  }
}

/**
 * Category Collection page for `/goals/[goal]` implementing Figma 1033:4050 across
 * all 8 goals: Hero, What the evidence says, Products + Compare tile, Lifestyle basics,
 * Quiz prompt, and FAQ.
 */
export default async function GoalPage({
  params,
}: {
  params: Promise<{ goal: string }>
}) {
  const { goal: slug } = await params
  const exists = HEALTH_GOALS.some((g) => g.slug === slug.toLowerCase())
  if (!exists) {
    notFound()
  }

  const data = await fetchGoalCollectionData(slug)
  return <GoalCollectionClient data={data} />
}
