import type { Metadata } from "next"
import { QuizFlowClient } from "@/components/quiz/quiz-flow-client"

export const metadata: Metadata = {
  title: "Find My Plan | Halden Health",
  description:
    "Four quick questions to build your personalised 2-4 product regimen with full safety checks and dose transparency.",
}

export const dynamic = "force-dynamic"

/**
 * Storefront `/quiz` route rendering the 4-step Figma Find my plan quiz and save/resume flow.
 */
export default async function QuizPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>
}) {
  const resolved = await searchParams
  return <QuizFlowClient resumeToken={resolved.token ?? null} />
}
