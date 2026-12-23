"use client"

import Image from "next/image"
import Link from "next/link"
import { triggerStorefrontSearch } from "@/components/layout/not-found-view"
import { HEALTH_GOALS } from "@/lib/goals"

/**
 * Custom App Router 500 error boundary matching the Figma STATE · 500 card and recovery controls.
 */
export default function StorefrontErrorPage({
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <main className="mx-auto w-full max-w-[1440px] bg-white pb-[72px] pt-[121px] md:pb-[96px] xl:pb-[120px] xl:pt-[140px]">
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-[40px] px-[16px] md:gap-[56px] md:px-[32px] xl:gap-[64px] xl:px-[60px]">
        <section
          aria-labelledby="server-error-heading"
          className="mt-[16px] flex flex-col gap-[24px] bg-[#f5f5f5] p-[16px] md:mt-[24px] md:p-[20px] xl:mt-[40px]"
        >
          <div className="flex flex-col gap-[8px] md:flex-row md:items-center md:gap-[16px]">
            <p className="shrink-0 font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666666] md:text-[16px] md:leading-[24px]">
              STATE · 500
            </p>
            <div className="flex min-w-0 flex-1 flex-col gap-[4px]">
              <h1
                id="server-error-heading"
                className="font-manrope text-[14px] font-bold leading-[20px] text-black md:text-[16px] md:leading-[24px]"
              >
                Something went wrong on our side.
              </h1>
              <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666666] md:text-[16px] md:leading-[24px]">
                Your cart is safe. Try again in a minute, or search or pick a goal.
              </p>
            </div>
          </div>

          <div className="flex w-full flex-col items-stretch gap-[12px] md:flex-row md:items-center md:gap-[8px]">
            <button
              type="button"
              onClick={reset}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#404040] md:w-auto"
            >
              <span>Try again</span>
              <Image
                src="/images/icons/arrow-white.svg"
                alt=""
                width={18}
                height={18}
                unoptimized
                aria-hidden="true"
                className="size-[18px] shrink-0"
                loading="eager"
              />
            </button>

            <button
              type="button"
              onClick={triggerStorefrontSearch}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-[8px] border border-[#d6d6d6] bg-white px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-black transition-colors hover:border-black md:w-auto"
            >
              <span>Search</span>
            </button>

            <Link
              href="/"
              className="inline-flex w-full items-center justify-center gap-[8px] border border-[#d6d6d6] bg-white px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-black transition-colors hover:border-black md:w-auto"
            >
              <span>Back to home</span>
            </Link>
          </div>
        </section>

        <nav aria-label="Browse by health goal" className="w-full">
          <div className="grid w-full grid-cols-2 border-t border-black md:grid-cols-4 xl:grid-cols-8">
            {HEALTH_GOALS.map((goal) => (
              <Link
                key={goal.slug}
                href={`/goals/${goal.slug}`}
                className="group flex flex-col items-start gap-[10px] py-[16px] pr-[8px]"
              >
                <span
                  aria-hidden="true"
                  className="size-[10px] shrink-0"
                  style={{ backgroundColor: goal.colorHex }}
                />
                <span className="font-manrope text-[14px] font-bold leading-[20px] text-black group-hover:underline md:text-[16px] md:leading-[24px]">
                  {goal.slug === "healthy-ageing" ? "Ageing" : goal.label}
                </span>
              </Link>
            ))}
          </div>
        </nav>
      </div>
    </main>
  )
}
