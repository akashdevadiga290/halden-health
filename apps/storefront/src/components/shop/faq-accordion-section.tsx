"use client"

import * as React from "react"
import Image from "next/image"

export type FaqQuestionItem = {
  question: string
  answer: string
}

/**
 * Centered Questions FAQ accordion section matching Figma PDP (944:3051) and Goal Collection (942:3151) specs.
 */
export function FaqAccordionSection({
  items,
  heading = "Questions",
}: {
  items: FaqQuestionItem[]
  heading?: string
}) {
  const [openIndex, setOpenIndex] = React.useState<number | null>(null)

  return (
    <section
      aria-labelledby="page-faq-heading"
      className="mx-auto flex w-full max-w-[1440px] flex-col items-center gap-[24px] px-[16px] py-[40px] sm:px-[32px] sm:py-[48px] lg:px-[60px]"
    >
      <h2
        id="page-faq-heading"
        className="w-full text-center font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black sm:text-[42px] sm:leading-[50px] sm:tracking-[-0.64px]"
      >
        {heading}
      </h2>

      <div className="flex w-full flex-col gap-[8px]">
        {items.map((item, idx) => {
          const isOpen = openIndex === idx
          return (
            <div key={item.question} className="w-full bg-[#f5f5f5]">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenIndex(isOpen ? null : idx)}
                className="flex w-full items-center justify-between gap-[16px] px-[16px] py-[18px] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:px-[24px] sm:py-[22px]"
              >
                <span className="flex-1 font-manrope text-[16px] font-semibold leading-[24px] tracking-[-0.16px] text-black sm:text-[20px] sm:leading-[28px] sm:tracking-[-0.2px]">
                  {item.question}
                </span>
                <Image
                  src={isOpen ? "/images/home/faq-minus.svg" : "/images/home/faq-plus.svg"}
                  alt=""
                  width={20}
                  height={20}
                  unoptimized
                  aria-hidden="true"
                  className="size-[20px] shrink-0"
                  loading="eager"
                />
              </button>
              {isOpen && (
                <div className="px-[16px] pb-[20px] pt-0 sm:px-[24px] sm:pb-[22px]">
                  <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] sm:text-[16px] sm:leading-[24px]">
                    {item.answer}
                  </p>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}
