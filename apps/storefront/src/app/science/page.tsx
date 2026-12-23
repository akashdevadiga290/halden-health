import type { Metadata } from "next"
import { ScienceHubClient } from "@/components/science/science-hub-client"
import { fetchSanityGlossaryTerms } from "@/sanity/lib/queries"

export const revalidate = 3600

export const metadata: Metadata = {
  title: "Science & Clinical Standards",
  description:
    "How Halden grades clinical evidence (A, B, C), chooses doses against human trials, tests every batch for purity, and defines supplement science terms in plain language.",
}

/**
 * Science Hub page mapped to /science matching Figma Desktop 1201, Tablet 641,
 * and Mobile 360 designs.
 */
export default async function SciencePage() {
  const glossaryTerms = await fetchSanityGlossaryTerms().catch(() => [])

  return <ScienceHubClient sanityGlossaryTerms={glossaryTerms} />
}
