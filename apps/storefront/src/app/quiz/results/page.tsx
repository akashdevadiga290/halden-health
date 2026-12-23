import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"

export const metadata: Metadata = {
  title: "Quiz Results | Halden Health",
  description: "View your personalised supplement regimen.",
}

export const dynamic = "force-dynamic"

/**
 * Redirects `/quiz/results?response_id=...` to `/quiz/results/[id]`, or presents a friendly prompt to take the quiz.
 */
export default async function QuizResultsIndexPage({
  searchParams,
}: {
  searchParams: Promise<{ response_id?: string }>
}) {
  const resolved = await searchParams
  if (resolved.response_id) {
    redirect(`/quiz/results/${encodeURIComponent(resolved.response_id)}`)
  }

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-col items-start gap-[20px] bg-white px-[16px] pb-[96px] pt-[140px] md:px-[32px] xl:px-[60px]">
      <p className="font-geistMono text-[12px] uppercase text-[#666] md:text-[16px]">
        QUIZ RESULTS
      </p>
      <h1 className="font-manrope text-[42px] font-bold leading-[50px] tracking-[-0.96px] text-black md:text-[60px] md:leading-[66px]">
        Take the 4-step quiz to see your plan
      </h1>
      <p className="max-w-[580px] font-manrope text-[16px] leading-[24px] text-[#666] md:text-[20px] md:leading-[28px]">
        Answer four short questions about your goals, safety profile, and preferred format to build a 2–4 product routine.
      </p>
      <Link
        href="/quiz"
        className="border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold text-white transition-colors hover:bg-[#333]"
      >
        Start the quiz
      </Link>
    </div>
  )
}
