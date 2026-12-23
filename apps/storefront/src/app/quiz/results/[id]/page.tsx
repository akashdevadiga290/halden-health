import type { Metadata } from "next"
import { QuizResultsClient } from "@/components/quiz/quiz-results-client"

export const metadata: Metadata = {
  title: "Your Plan | Halden Health",
  description:
    "Your personalised Halden Health supplement regimen, daily schedule, safety checks, and subscription options.",
}

export const dynamic = "force-dynamic"

/**
 * Dynamic Quiz Results page rendering the safety-checked regimen and Add Plan to Cart controls.
 */
export default async function QuizResultDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ token?: string }>
}) {
  const [{ id }, resolvedSearch] = await Promise.all([params, searchParams])

  return (
    <QuizResultsClient
      responseId={id}
      resumeToken={resolvedSearch.token ?? null}
    />
  )
}
