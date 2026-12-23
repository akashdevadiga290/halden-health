"use client"

import * as React from "react"
import Image from "next/image"
import Link from "next/link"
import { cn } from "@/lib/cn"
import {
  HOME_FAQ_ITEMS,
  HOME_REVIEWS,
  type GradeSummaryItem,
} from "@/lib/home-catalog"

const RULER_TICKS = Array.from({ length: 31 }, (_, idx) => idx * 3)

const GRADE_STYLE_MAP: Record<
  GradeSummaryItem["grade"],
  { tagBg: string; cardBg: string; cardText: string }
> = {
  A: {
    tagBg: "bg-[#666] text-white",
    cardBg: "bg-black",
    cardText: "text-white",
  },
  B: {
    tagBg: "bg-[#404040] text-white",
    cardBg: "bg-[#666]",
    cardText: "text-white",
  },
  C: {
    tagBg: "bg-black text-white",
    cardBg: "bg-[#d6d6d6]",
    cardText: "text-black",
  },
}

/**
 * Figma "What the grades mean" section displaying the Strong (A), Moderate (B),
 * and Early (C) evidence tier cards, live product counts, and methodology link.
 */
export function EvidenceExplainedSection({
  grades,
}: {
  grades: GradeSummaryItem[]
}) {
  return (
    <section
      aria-labelledby="evidence-explained-heading"
      className="mx-auto flex w-full max-w-[1200px] flex-col gap-[24px] px-[16px] sm:px-[32px] lg:gap-[28px] lg:px-[60px]"
    >
      <div className="flex flex-col gap-[10px] lg:flex-row lg:items-center lg:justify-between">
        <h2
          id="evidence-explained-heading"
          className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black sm:text-[42px] sm:leading-[50px] sm:tracking-[-0.64px]"
        >
          What the grades mean
        </h2>
        <Link
          href="/science/how-we-grade"
          className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black underline underline-offset-4 transition-opacity hover:opacity-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:text-[16px] sm:leading-[24px]"
        >
          HOW WE GRADE
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-[16px] sm:grid-cols-3 lg:flex lg:items-center lg:justify-center lg:gap-[20px] lg:px-[60px] lg:py-[14px]">
        {grades.map((item) => {
          const palette = GRADE_STYLE_MAP[item.grade]
          return (
            <div
              key={item.grade}
              className="flex w-full flex-col items-start lg:w-[236px]"
            >
              <div
                className={cn(
                  "inline-flex items-start px-[8px] py-[3px]",
                  palette.tagBg
                )}
              >
                <span className="font-geistMono text-[12px] font-normal uppercase leading-[16px] sm:text-[16px] sm:leading-[24px]">
                  {item.tag}
                </span>
              </div>

              <div
                className={cn(
                  "flex w-full flex-col items-start justify-center border border-black p-[20px]",
                  palette.cardBg,
                  palette.cardText
                )}
              >
                <p className="font-manrope text-[42px] font-bold leading-[50px] tracking-[-0.96px] sm:text-[60px] sm:leading-[66px] sm:tracking-[-1.44px]">
                  {item.grade}
                </p>
                <div className="flex w-full flex-col gap-[6px]">
                  <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] sm:text-[16px] sm:leading-[24px]">
                    {`${item.count} PRODUCTS`}
                  </p>
                  <p className="font-manrope text-[14px] font-normal leading-[20px] sm:text-[16px] sm:leading-[24px]">
                    {item.description}
                  </p>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] sm:text-[16px] sm:leading-[24px]">
        Every product gets an A, B or C for the strength of its research. A
        means many good human trials agree, B means several trials are mostly
        positive, and C means the studies are small or mixed. Grades come from
        the trials for the main ingredient, at the dose we use. Not every grade
        is an A, and we say so.
      </p>
    </section>
  )
}

/**
 * Figma "How subscriptions work" section with the Day 0/30/60/90 horizontal ruler
 * on desktop, vertical step timeline on tablet/mobile, and one-tap cancel promise badge.
 */
export function HowSubscriptionsWorkSection() {
  return (
    <section
      aria-labelledby="how-subscriptions-heading"
      className="mx-auto flex w-full max-w-[1200px] flex-col gap-[20px] px-[16px] sm:px-[32px] lg:gap-[32px] lg:px-[60px]"
    >
      <div className="flex items-end justify-between gap-[16px]">
        <div className="flex flex-col gap-[6px] sm:gap-[8px]">
          <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] sm:text-[16px] sm:leading-[24px]">
            SUBSCRIBE AND SAVE 15%
          </p>
          <h2
            id="how-subscriptions-heading"
            className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black sm:text-[42px] sm:leading-[50px] sm:tracking-[-0.64px]"
          >
            How subscriptions work
          </h2>
        </div>

        <div className="hidden items-center gap-[8px] bg-black px-[12px] py-[8px] lg:inline-flex">
          <span
            aria-hidden="true"
            className="size-[8px] shrink-0 bg-[#00e676]"
          />
          <span className="font-geistMono text-[16px] font-normal uppercase leading-[24px] text-white">
            SKIP, PAUSE OR CANCEL IN ONE TAP
          </span>
        </div>
      </div>

      {/* Desktop horizontal Day 0 -> Day 90 ruler */}
      <div
        aria-hidden="true"
        className="relative hidden h-[120px] w-full lg:block"
      >
        <div className="absolute inset-x-0 top-[80px] h-px bg-black" />
        {RULER_TICKS.map((day) => {
          const leftPercent = (day / 90) * 100
          const isMajor = day === 0 || day === 30 || day === 60 || day === 90
          return (
            <div
              key={day}
              style={{ left: `${leftPercent}%` }}
              className="absolute top-[40px] -translate-x-1/2"
            >
              {isMajor ? (
                <>
                  <div className="mx-auto h-[40px] w-px bg-black" />
                  <div
                    className={cn(
                      "mx-auto -mt-[8px] size-[16px] border border-black",
                      day === 0 ? "bg-white" : "bg-[#4d94ff]"
                    )}
                  />
                </>
              ) : (
                <div className="mx-auto mt-[28px] h-[12px] w-px bg-[#d6d6d6]" />
              )}
            </div>
          )
        })}

        <span className="absolute left-[8px] top-[40px] font-geistMono text-[16px] font-normal uppercase leading-[24px] text-black">
          DAY 0
        </span>
        <span className="absolute left-[calc(33.33%+8px)] top-[40px] font-geistMono text-[16px] font-normal uppercase leading-[24px] text-black">
          DAY 30
        </span>
        <span className="absolute left-[calc(66.67%+8px)] top-[40px] font-geistMono text-[16px] font-normal uppercase leading-[24px] text-black">
          DAY 60
        </span>
        <span className="absolute right-[8px] top-[40px] font-geistMono text-[16px] font-normal uppercase leading-[24px] text-black">
          DAY 90
        </span>
      </div>

      {/* Desktop 3-column steps */}
      <div className="hidden grid-cols-3 gap-[24px] lg:grid">
        <div className="flex flex-col gap-[6px]">
          <p className="font-geistMono text-[16px] font-normal uppercase leading-[24px] text-[#666]">
            01
          </p>
          <p className="font-manrope text-[24px] font-semibold leading-[32px] tracking-[-0.24px] text-black">
            Choose
          </p>
          <p className="font-manrope text-[16px] font-normal leading-[24px] text-[#666]">
            Pick products or your quiz plan and save 15%.
          </p>
        </div>

        <div className="flex flex-col gap-[6px]">
          <p className="font-geistMono text-[16px] font-normal uppercase leading-[24px] text-[#666]">
            02
          </p>
          <p className="font-manrope text-[24px] font-semibold leading-[32px] tracking-[-0.24px] text-black">
            Receive
          </p>
          <p className="font-manrope text-[16px] font-normal leading-[24px] text-[#666]">
            Delivered every 30, 60 or 90 days. Your first box ships the next day.
          </p>
        </div>

        <div className="flex flex-col gap-[6px]">
          <p className="font-geistMono text-[16px] font-normal uppercase leading-[24px] text-[#666]">
            03
          </p>
          <p className="font-manrope text-[24px] font-semibold leading-[32px] tracking-[-0.24px] text-black">
            Adjust anytime
          </p>
          <p className="font-manrope text-[16px] font-normal leading-[24px] text-[#666]">
            Change products, dates or frequency from your account.
          </p>
        </div>
      </div>

      {/* Tablet & Mobile vertical rail timeline + promise badge */}
      <div className="flex flex-col lg:hidden">
        <div className="flex items-stretch gap-[16px]">
          <div className="flex shrink-0 flex-col items-center">
            <span className="size-[14px] shrink-0 border border-black bg-white" />
            <span className="min-h-px w-px flex-1 bg-black" />
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-[4px] pb-[24px]">
            <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] sm:text-[16px] sm:leading-[24px]">
              DAY 0
            </p>
            <p className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black sm:text-[24px] sm:leading-[32px] sm:tracking-[-0.24px]">
              Choose
            </p>
            <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] sm:text-[16px] sm:leading-[24px]">
              Pick products or your quiz plan and save 15%.
            </p>
          </div>
        </div>

        <div className="flex items-stretch gap-[16px]">
          <div className="flex shrink-0 flex-col items-center">
            <span className="size-[14px] shrink-0 border border-black bg-[#4d94ff]" />
            <span className="min-h-px w-px flex-1 bg-black" />
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-[4px] pb-[24px]">
            <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] sm:text-[16px] sm:leading-[24px]">
              DAY 30 · 60 · 90
            </p>
            <p className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black sm:text-[24px] sm:leading-[32px] sm:tracking-[-0.24px]">
              Receive
            </p>
            <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] sm:text-[16px] sm:leading-[24px]">
              Delivered every 30, 60 or 90 days. Your first box ships the next day.
            </p>
          </div>
        </div>

        <div className="flex items-stretch gap-[16px]">
          <div className="flex shrink-0 flex-col items-center">
            <span className="size-[14px] shrink-0 border border-black bg-[#00e676]" />
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-[4px] pb-[24px]">
            <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] sm:text-[16px] sm:leading-[24px]">
              ANY DAY
            </p>
            <p className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black sm:text-[24px] sm:leading-[32px] sm:tracking-[-0.24px]">
              Adjust anytime
            </p>
            <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] sm:text-[16px] sm:leading-[24px]">
              Change products, dates or frequency from your account.
            </p>
          </div>
        </div>
      </div>

      <div className="inline-flex w-fit items-center gap-[8px] bg-black px-[12px] py-[8px] lg:hidden">
        <span
          aria-hidden="true"
          className="size-[8px] shrink-0 bg-[#00e676]"
        />
        <span className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-white sm:text-[16px] sm:leading-[24px]">
          SKIP, PAUSE OR CANCEL IN ONE TAP
        </span>
      </div>
    </section>
  )
}

/**
 * Figma Reviews section showcasing demo customer testimonials, aggregate 4.8/5 score,
 * and reviewer portraits across desktop 2-column and mobile/tablet stacked layouts.
 */
export function ReviewsSection() {
  const { lead, secondary } = HOME_REVIEWS

  return (
    <section
      aria-labelledby="customer-reviews-heading"
      className="mx-auto w-full max-w-[1200px] px-[16px] sm:px-[32px] lg:p-[60px]"
    >
      <h2 id="customer-reviews-heading" className="sr-only">
        What customers say
      </h2>

      {/* Desktop 2-column editorial layout */}
      <div className="hidden gap-[64px] lg:flex lg:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-[24px]">
          <p className="font-geistMono text-[16px] font-normal uppercase leading-[24px] text-[#666]">
            DEMO DATA · WHAT CUSTOMERS SAY
          </p>
          <p
            aria-label="5 out of 5 stars"
            className="font-manrope text-[24px] font-semibold leading-[32px] tracking-[-0.24px] text-black"
          >
            ★★★★★
          </p>
          <blockquote className="font-manrope text-[42px] font-bold leading-[50px] tracking-[-0.64px] text-black">
            {lead.quote}
          </blockquote>
          <div className="flex items-center gap-[12px]">
            <div className="relative size-[64px] shrink-0 overflow-hidden bg-[#f5f5f5]">
              <Image
                src={lead.avatarSrc}
                alt="Priya S."
                fill
                unoptimized
                className="object-cover"
                loading="eager"
              />
            </div>
            <p className="font-geistMono text-[16px] font-normal uppercase leading-[24px] text-[#666]">
              {lead.authorDesktop}
            </p>
          </div>
        </div>

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-end gap-[12px] pb-[24px]">
            <span className="font-manrope text-[60px] font-bold leading-[66px] tracking-[-1.44px] text-black">
              4.8
            </span>
            <span className="font-geistMono text-[16px] font-normal uppercase leading-[24px] text-[#666]">
              / 5 FROM 1,240 REVIEWS
            </span>
          </div>

          {secondary.map((review) => (
            <div
              key={review.id}
              className="flex flex-col gap-[12px] border-t border-black py-[24px]"
            >
              <p
                aria-label="5 out of 5 stars"
                className="font-manrope text-[16px] font-normal leading-[24px] text-black"
              >
                ★★★★★
              </p>
              <blockquote className="font-manrope text-[20px] font-normal leading-[28px] text-black">
                {review.quote}
              </blockquote>
              <div className="flex items-center gap-[12px]">
                <div className="relative size-[44px] shrink-0 overflow-hidden bg-[#f5f5f5]">
                  <Image
                    src={review.avatarSrc}
                    alt={review.authorMobile}
                    fill
                    unoptimized
                    className="object-cover"
                    loading="eager"
                  />
                </div>
                <p className="font-geistMono text-[16px] font-normal uppercase leading-[24px] text-[#666]">
                  {review.authorDesktop}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Tablet & Mobile stacked reviews */}
      <div className="flex flex-col gap-[20px] lg:hidden">
        <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] sm:text-[16px] sm:leading-[24px]">
          DEMO DATA · WHAT CUSTOMERS SAY
        </p>

        <div className="flex items-end gap-[10px] border-t border-black pt-[20px]">
          <span className="font-manrope text-[42px] font-bold leading-[50px] tracking-[-0.96px] text-black sm:text-[60px] sm:leading-[66px] sm:tracking-[-1.44px]">
            4.8
          </span>
          <span className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] sm:text-[16px] sm:leading-[24px]">
            / 5 FROM 1,240 REVIEWS
          </span>
        </div>

        <p
          aria-label="5 out of 5 stars"
          className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black sm:text-[24px] sm:leading-[32px]"
        >
          ★★★★★
        </p>
        <blockquote className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black sm:text-[42px] sm:leading-[50px] sm:tracking-[-0.64px]">
          {lead.quote}
        </blockquote>
        <div className="flex items-center gap-[12px]">
          <div className="relative size-[48px] shrink-0 overflow-hidden bg-[#f5f5f5] sm:size-[64px]">
            <Image
              src={lead.avatarSrc}
              alt="Priya S."
              fill
              unoptimized
              className="object-cover"
              loading="eager"
            />
          </div>
          <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] sm:text-[16px] sm:leading-[24px]">
            {lead.authorMobile}
          </p>
        </div>

        {secondary.map((review) => (
          <div
            key={`mobile-${review.id}`}
            className="flex flex-col gap-[8px] border-t border-[#d6d6d6] pt-[16px]"
          >
            <blockquote className="font-manrope text-[14px] font-normal leading-[20px] text-black sm:text-[16px] sm:leading-[24px]">
              {review.quote}
            </blockquote>
            <div className="flex items-center gap-[12px]">
              <div className="relative size-[36px] shrink-0 overflow-hidden bg-[#f5f5f5] sm:size-[44px]">
                <Image
                  src={review.avatarSrc}
                  alt={review.authorMobile}
                  fill
                  unoptimized
                  className="object-cover"
                  loading="eager"
                />
              </div>
              <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] sm:text-[16px] sm:leading-[24px]">
                {review.authorMobile}
              </p>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

/**
 * Figma Questions FAQ accordion section with accessible toggle buttons and plus/minus icons.
 */
export function FaqSection() {
  const [openId, setOpenId] = React.useState<string | null>(HOME_FAQ_ITEMS[0].id)

  return (
    <section
      aria-labelledby="home-faq-heading"
      className="mx-auto flex w-full max-w-[1200px] flex-col items-center gap-[16px] px-[16px] sm:gap-[24px] sm:px-[32px] lg:gap-[32px] lg:px-[60px]"
    >
      <h2
        id="home-faq-heading"
        className="w-full text-center font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black sm:text-[42px] sm:leading-[50px] sm:tracking-[-0.64px]"
      >
        Questions
      </h2>

      <div className="flex w-full max-w-[800px] flex-col gap-[8px]">
        {HOME_FAQ_ITEMS.map((item) => {
          const isOpen = openId === item.id
          return (
            <div key={item.id} className="w-full bg-[#f5f5f5]">
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={`${item.id}-panel`}
                onClick={() => setOpenId(isOpen ? null : item.id)}
                className="flex w-full items-center gap-[16px] p-[16px] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:px-[24px] sm:py-[22px]"
              >
                <span className="min-w-0 flex-1 font-manrope text-[14px] font-bold leading-[20px] text-black sm:text-[24px] sm:font-semibold sm:leading-[32px] sm:tracking-[-0.24px]">
                  {item.question}
                </span>
                <Image
                  src={
                    isOpen
                      ? "/images/home/faq-minus.svg"
                      : "/images/home/faq-plus.svg"
                  }
                  alt=""
                  width={20}
                  height={20}
                  unoptimized
                  aria-hidden="true"
                  className="size-[20px] shrink-0"
                  loading="eager"
                />
              </button>

              {isOpen ? (
                <div
                  id={`${item.id}-panel`}
                  className="px-[16px] pb-[16px] sm:px-[24px] sm:pb-[22px]"
                >
                  <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] sm:text-[16px] sm:leading-[24px]">
                    {item.answer}
                  </p>
                </div>
              ) : null}
            </div>
          )
        })}
      </div>
    </section>
  )
}
