"use client"

import Image from "next/image"
import Link from "next/link"
import { HEALTH_GOALS } from "@/lib/goals"

/**
 * Dispatches the global header search event so recovery buttons open SearchOverlay directly.
 */
export function triggerStorefrontSearch(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("halden:open-search"))
  }
}

/**
 * Resolves compact Figma display label for the 404 bottom goal strip while keeping exact goal slugs.
 */
function formatNotFoundGoalLabel(slug: string, label: string): string {
  return slug === "healthy-ageing" ? "Ageing" : label
}

/**
 * Shared Figma-aligned 404 view used by both Next.js not-found fallback and the /404 system route.
 */
export function NotFoundView() {
  return (
    <main className="mx-auto w-full max-w-[1440px] bg-white pb-[72px] pt-[121px] md:pb-[96px] xl:pb-[120px] xl:pt-[140px]">
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-[40px] md:gap-[56px] xl:gap-[64px]">
        <section
          aria-labelledby="not-found-heading"
          className="flex flex-col items-start gap-[16px] px-[16px] pt-[16px] md:gap-[24px] md:px-[32px] md:pt-[24px] xl:flex-row xl:items-center xl:gap-[64px] xl:px-[60px] xl:pt-[40px]"
        >
          <div className="shrink-0">
            <p
              aria-hidden="true"
              className="font-manrope text-[110px] font-bold leading-none tracking-[-1.44px] text-black md:text-[160px] xl:text-[200px] xl:leading-[200px]"
            >
              404
            </p>
          </div>

          <div className="flex w-full min-w-0 flex-1 flex-col items-start gap-[16px]">
            <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666666] md:text-[16px] md:leading-[24px]">
              ERROR 404
            </p>
            <h1
              id="not-found-heading"
              className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black md:text-[24px] md:leading-[32px] md:tracking-[-0.24px]"
            >
              This page doesn&apos;t exist.
            </h1>
            <p className="font-manrope text-[16px] font-normal leading-[24px] text-[#666666] md:text-[20px] md:leading-[28px]">
              Try a search, or pick a goal.
            </p>

            <div className="flex w-full flex-col items-stretch gap-[12px] md:flex-row md:items-start md:gap-[8px]">
              <button
                type="button"
                onClick={triggerStorefrontSearch}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#404040] md:w-auto"
              >
                <span>Search</span>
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

              <Link
                href="/"
                className="inline-flex w-full items-center justify-center gap-[8px] border border-[#d6d6d6] bg-white px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-black transition-colors hover:border-black md:w-auto"
              >
                <span>Back to home</span>
              </Link>
            </div>
          </div>
        </section>

        <nav
          aria-label="Browse by health goal"
          className="w-full px-[16px] md:px-[32px] xl:px-[60px]"
        >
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
                  {formatNotFoundGoalLabel(goal.slug, goal.label)}
                </span>
              </Link>
            ))}
          </div>
        </nav>
      </div>
    </main>
  )
}
