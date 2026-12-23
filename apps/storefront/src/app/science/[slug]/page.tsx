import type { Metadata } from "next"
import { PagePlaceholder } from "@/components/layout"

export const revalidate = 3600

/**
 * Generates dynamic metadata for a Science topic/article page.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  return {
    title: `Science · ${slug.replace(/-/g, " ")}`,
  }
}

/**
 * Static Science editorial article/topic page mapped to /science/[slug].
 */
export default async function ScienceTopicPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params

  return (
    <PagePlaceholder
      route={`/science/${slug}`}
      mode="static"
      title={slug.replace(/-/g, " ")}
      subtitle="Clinical monograph, evidence grading notes, and cited research references from Sanity CMS."
      breadcrumbs={[
        { label: "Home", href: "/" },
        { label: "Science", href: "/science" },
        { label: slug },
      ]}
      sections={[
        "Clinical Summary & Evidence Grade",
        "Dosing & Form Selection Rationale",
        "Referenced Human Trials & Safety Notes",
      ]}
    />
  )
}
