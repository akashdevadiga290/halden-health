import Image from "next/image"
import Link from "next/link"
import { COMPARISON_ROWS } from "@/lib/home-catalog"

/**
 * Figma Quiz Call-out section pairing the multi-product studio photograph
 * with the 3-minute quiz pitch, primary CTA, and catalog browse link.
 */
export function QuizCalloutSection({
  totalProducts,
}: {
  totalProducts: number
}) {
  return (
    <section
      aria-labelledby="quiz-callout-heading"
      className="mx-auto w-full max-w-[1200px] px-[16px] sm:px-[32px] lg:px-[60px]"
    >
      <div className="flex flex-col gap-[24px] lg:flex-row lg:items-center lg:gap-[64px]">
        {/* Mobile shows image first; Tablet shows copy first; Desktop shows image left */}
        <div className="relative h-[295px] w-full shrink-0 overflow-hidden sm:order-2 sm:h-[519px] lg:order-none lg:h-[640px] lg:w-[560px]">
          <Image
            src="/images/home/all-products.webp"
            alt="Collection of Halden Health supplements grouped by goal"
            fill
            unoptimized
            className="object-cover"
            loading="eager"
          />
        </div>

        <div className="flex min-w-0 flex-1 flex-col items-start gap-[20px] sm:order-1 lg:order-none">
          <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] sm:text-[16px] sm:leading-[24px]">
            THE QUIZ · 3 MINUTES
          </p>
          <h2
            id="quiz-callout-heading"
            className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black sm:text-[42px] sm:leading-[50px] sm:tracking-[-0.64px]"
          >
            Your shelf, edited in three minutes.
          </h2>
          <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] sm:text-[16px] sm:leading-[24px]">
            Answer a few questions about your sleep, stress and routine. We pick
            2–4 products, show the dose and grade for each, and tell you why it
            made the cut. Anything that clashes with your medication is left
            out.
          </p>

          <div className="flex w-full flex-col gap-[12px] lg:flex-row lg:items-center lg:gap-[24px]">
            <Link
              href="/quiz"
              className="inline-flex h-[48px] w-full items-center justify-center gap-[8px] bg-black px-[24px] py-[14px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#404040] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus lg:w-auto lg:shrink-0"
            >
              <span>Find my plan</span>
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
            </Link>

            <Link
              href="/shop"
              className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black underline underline-offset-4 transition-opacity hover:opacity-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:text-[16px] sm:leading-[24px]"
            >
              {`OR BROWSE ALL ${totalProducts} PRODUCTS →`}
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}

/**
 * Figma "How Halden is different" section rendering the 4 clinical standards
 * side-by-side on desktop and as stacked brand-vs-Halden blocks on tablet/mobile.
 */
export function HowHaldenIsDifferentSection() {
  return (
    <section
      aria-labelledby="halden-difference-heading"
      className="mx-auto flex w-full max-w-[1200px] flex-col gap-[20px] px-[16px] sm:px-[32px] lg:gap-[32px] lg:px-[60px]"
    >
      <div className="flex flex-col gap-[6px] sm:gap-[8px]">
        <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] sm:text-[16px] sm:leading-[24px]">
          THE DIFFERENCE
        </p>
        <h2
          id="halden-difference-heading"
          className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black sm:text-[42px] sm:leading-[50px] sm:tracking-[-0.64px]"
        >
          How Halden is different
        </h2>
      </div>

      {/* Desktop 3-column comparison table */}
      <div className="hidden w-full flex-col lg:flex">
        <div className="flex w-full items-stretch">
          <div className="w-[240px] shrink-0 py-[24px] pr-[16px]" />
          <div className="flex min-w-0 flex-1 items-center p-[24px]">
            <p className="font-geistMono text-[16px] font-normal uppercase leading-[24px] text-[#666]">
              MOST SUPPLEMENT BRANDS
            </p>
          </div>
          <div className="flex min-w-0 flex-1 items-center bg-black p-[24px]">
            <p className="font-geistMono text-[16px] font-medium uppercase leading-[24px] text-white">
              HALDEN
            </p>
          </div>
        </div>

        {COMPARISON_ROWS.map((row) => (
          <div key={row.label} className="flex w-full items-stretch">
            <div className="flex w-[240px] shrink-0 items-center border-t border-[#d6d6d6] py-[24px] pr-[16px]">
              <p className="font-geistMono text-[16px] font-medium uppercase leading-[24px] text-black">
                {row.label}
              </p>
            </div>
            <div className="flex min-w-0 flex-1 items-center gap-[12px] border-t border-[#d6d6d6] p-[24px]">
              <span
                aria-hidden="true"
                className="size-[10px] shrink-0 border border-[#666]"
              />
              <p className="font-manrope text-[16px] font-normal leading-[24px] text-[#666]">
                {row.othersText}
              </p>
            </div>
            <div className="flex min-w-0 flex-1 items-center gap-[12px] border-t border-[#666] bg-black p-[24px]">
              <span
                aria-hidden="true"
                className="size-[10px] shrink-0 bg-[#00e676]"
              />
              <p className="font-manrope text-[16px] font-normal leading-[24px] text-white">
                {row.haldenText}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Tablet & Mobile stacked comparison cards */}
      <div className="flex w-full flex-col gap-[16px] lg:hidden">
        {COMPARISON_ROWS.map((row) => (
          <div key={`mobile-${row.label}`} className="flex w-full flex-col">
            <div className="pb-[8px]">
              <p className="font-geistMono text-[14px] font-medium uppercase leading-[20px] text-black sm:text-[16px] sm:leading-[24px]">
                {row.label}
              </p>
            </div>
            <div className="flex items-center gap-[10px] border border-[#d6d6d6] bg-white p-[12px]">
              <span
                aria-hidden="true"
                className="size-[8px] shrink-0 border border-[#666]"
              />
              <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] sm:text-[16px] sm:leading-[24px]">
                {row.othersMobileText}
              </p>
            </div>
            <div className="flex items-center gap-[10px] bg-black p-[12px]">
              <span
                aria-hidden="true"
                className="size-[8px] shrink-0 bg-[#00e676]"
              />
              <p className="font-manrope text-[14px] font-normal leading-[20px] text-white sm:text-[16px] sm:leading-[24px]">
                {row.haldenText}
              </p>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
