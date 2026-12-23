"use client"

import Image from "next/image"
import Link from "next/link"
import { cn } from "@/lib/cn"
import {
  isProductImagePending,
  type GoalCollectionData,
} from "@/lib/goal-collection"
import { FaqAccordionSection } from "@/components/shop/faq-accordion-section"
import { ProductCatalogCard } from "@/components/shop/product-catalog-card"
import type { ShopGrade } from "@/lib/shop-catalog"

/**
 * Maps Grade A/B/C to Figma strength bar fill width percentage inside the 160px desktop track.
 */
function gradeStrengthWidthClass(grade: ShopGrade): string {
  if (grade === "A") {
    return "w-full"
  }
  if (grade === "B") {
    return "w-[67%]"
  }
  return "w-[33%]"
}

/**
 * Interactive Category Collection page for `/goals/[goal]` implementing Figma 1033:4050
 * across all 8 goals and Desktop (1200), Tablet (641), and Mobile (360) breakpoints.
 */
export function GoalCollectionClient({ data }: { data: GoalCollectionData }) {
  const { goal, heroCopy, evidenceIngredients, products, lifestyleBasics, faqs } =
    data
  const productCountLabel = products.length || goal.productCount
  const goalLower = goal.label.toLowerCase()

  return (
    <div className="flex w-full flex-col bg-white">
      {/* 1. Goal Hero */}
      <section
        aria-labelledby="goal-hero-heading"
        style={{ backgroundColor: goal.heroBgHex }}
        className="w-full"
      >
        <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-[24px] px-[16px] py-[32px] sm:px-[32px] sm:py-[48px] lg:flex-row lg:items-center lg:gap-[48px] lg:px-[60px] lg:py-[64px]">
          {/* Mobile & Tablet Image Above Text; Desktop Image Right */}
          <div className="relative aspect-square w-full shrink-0 overflow-hidden sm:mx-auto sm:max-w-[577px] lg:order-2 lg:mx-0 lg:size-[440px]">
            <Image
              src={goal.heroGroupSrc}
              alt={`${goal.label} supplement lineup`}
              fill
              priority
              unoptimized
              className="object-cover"
              loading="eager"
            />
          </div>

          {/* Copy Column */}
          <div className="flex min-w-0 flex-1 flex-col gap-[20px] sm:items-center sm:text-center lg:order-1 lg:items-start lg:text-left">
            <div className="flex items-center gap-[8px] sm:justify-center lg:justify-start">
              <span
                aria-hidden="true"
                className="size-[10px] shrink-0"
                style={{ backgroundColor: goal.colorHex }}
              />
              <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] sm:text-[16px] sm:leading-[24px]">
                {`GOAL · ${productCountLabel} PRODUCTS`}
              </p>
            </div>

            <h1
              id="goal-hero-heading"
              className="w-full font-manrope text-[42px] font-bold leading-[50px] tracking-[-0.96px] text-black sm:text-[60px] sm:leading-[66px] sm:tracking-[-1.44px]"
            >
              {goal.label}
            </h1>

            <p className="w-full font-manrope text-[16px] font-normal leading-[24px] text-black sm:text-[20px] sm:leading-[28px]">
              {heroCopy}
            </p>

            <div className="flex w-full flex-col gap-[8px] sm:flex-row sm:justify-center lg:justify-start">
              <a
                href="#goal-products"
                className="inline-flex items-center justify-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#404040] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
              >
                <span>{`Shop ${goalLower}`}</span>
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
              </a>

              <Link
                href="/quiz"
                className="inline-flex items-center justify-center border border-[#d6d6d6] bg-white px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-black transition-colors hover:border-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
              >
                Find my plan
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 2. What the evidence says */}
      <section
        aria-labelledby="goal-evidence-heading"
        className="mx-auto flex w-full max-w-[1440px] flex-col gap-[32px] px-[16px] py-[40px] sm:px-[32px] sm:py-[48px] lg:px-[60px] lg:py-[48px]"
      >
        <div className="flex flex-col gap-[8px]">
          <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] sm:text-[16px] sm:leading-[24px]">
            EVIDENCE
          </p>
          <h2
            id="goal-evidence-heading"
            className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black sm:text-[42px] sm:leading-[50px] sm:tracking-[-0.64px]"
          >
            What the evidence says
          </h2>
        </div>

        <div className="flex w-full flex-col border-t border-black">
          {evidenceIngredients.map((item) => (
            <Link
              key={item.slug}
              href={`/ingredients/${item.slug}`}
              className="group flex flex-col items-start gap-[8px] border-b border-[#d6d6d6] py-[20px] transition-colors hover:bg-[#fafafa] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:flex-row sm:items-center sm:gap-[24px]"
            >
              <span className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black group-hover:underline sm:w-[170px] sm:shrink-0 sm:text-[24px] sm:leading-[32px] sm:tracking-[-0.24px] lg:w-[240px]">
                {item.name}
              </span>

              <span
                className={cn(
                  "shrink-0 px-[12px] py-[6px] font-geistMono text-[12px] font-normal uppercase leading-[16px] sm:text-[16px] sm:leading-[24px]",
                  item.grade === "C"
                    ? "bg-[#d6d6d6] text-black"
                    : "bg-[#666] text-white"
                )}
              >
                {`GRADE ${item.grade}`}
              </span>

              {/* Strength Bar (Desktop 1200+) */}
              <div
                aria-hidden="true"
                className="hidden h-[6px] w-[160px] shrink-0 overflow-hidden bg-[#d6d6d6] lg:flex"
              >
                <div
                  className={cn("h-full bg-black", gradeStrengthWidthClass(item.grade))}
                />
              </div>

              <span className="flex-1 font-manrope text-[14px] font-normal leading-[20px] text-[#666] sm:text-[16px] sm:leading-[24px]">
                {item.summary}
              </span>

              <span
                aria-hidden="true"
                className="hidden shrink-0 font-manrope text-[16px] font-normal leading-[24px] text-black transition-transform group-hover:translate-x-1 lg:inline"
              >
                →
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* 3. Goal Products Grid + Dark Compare Tile */}
      <section
        id="goal-products"
        aria-labelledby="goal-products-heading"
        className="mx-auto flex w-full max-w-[1440px] flex-col gap-[32px] px-[16px] py-[40px] sm:px-[32px] sm:py-[48px] lg:px-[60px] lg:py-[48px]"
      >
        <div className="flex flex-col items-start justify-between gap-[16px] sm:flex-row sm:items-end">
          <div className="flex flex-col gap-[8px]">
            <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] sm:text-[16px] sm:leading-[24px]">
              BEST EVIDENCE FIRST
            </p>
            <h2
              id="goal-products-heading"
              className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black sm:text-[42px] sm:leading-[50px] sm:tracking-[-0.64px]"
            >
              {`${goal.label} products`}
            </h2>
          </div>

          <Link
            href="/shop"
            className="inline-flex shrink-0 items-center justify-center border border-[#d6d6d6] bg-white px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-black transition-colors hover:border-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
          >
            All products
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-x-[12px] gap-y-[24px] sm:gap-[32px] lg:grid-cols-3 lg:gap-x-[24px] lg:gap-y-[32px]">
          {products.map((product) => (
            <ProductCatalogCard
              key={product.handle}
              product={product}
              placeholderBgHex={goal.heroBgHex}
              showImagePendingLabel={isProductImagePending(product)}
            />
          ))}

          {/* Dark Compare Tile */}
          <article className="flex min-h-[420px] flex-col justify-between bg-[#141414] px-[16px] py-[20px] sm:min-h-[544px] sm:px-[24px] sm:py-[28px]">
            <div className="flex flex-col gap-[10px]">
              <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#ccc] sm:text-[16px] sm:leading-[24px]">
                NOT SURE WHICH?
              </p>
              <h3 className="font-manrope text-[24px] font-bold leading-[28px] tracking-[-0.24px] text-[#e5e5e5] sm:text-[42px] sm:leading-[50px] sm:tracking-[-0.64px]">
                {`Compare all ${productCountLabel} side by side.`}
              </h3>
              <p className="font-manrope text-[12px] font-normal leading-[18px] text-[#ccc] sm:text-[16px] sm:leading-[24px]">
                See doses, grades, format and price per day in one table.
              </p>
            </div>

            <Link
              href={`/goals/${encodeURIComponent(goal.slug)}/compare`}
              className="mt-[24px] inline-flex w-full items-center justify-center border border-[#d6d6d6] bg-white px-[16px] py-[12px] text-center font-manrope text-[14px] font-bold leading-[20px] text-black transition-colors hover:bg-[#f5f5f5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:px-[24px]"
            >
              {`Compare ${goalLower}`}
            </Link>
          </article>
        </div>
      </section>

      {/* 4. Lifestyle basics */}
      <section
        aria-labelledby="goal-lifestyle-heading"
        className="w-full bg-[#f5f5f5]"
      >
        <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-[24px] px-[16px] py-[40px] sm:px-[32px] sm:py-[48px] lg:flex-row lg:items-start lg:gap-[64px] lg:px-[60px] lg:py-[64px]">
          <div className="flex w-full shrink-0 flex-col gap-[8px] lg:w-[360px]">
            <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] sm:text-[16px] sm:leading-[24px]">
              BEFORE ANY SUPPLEMENT
            </p>
            <h2
              id="goal-lifestyle-heading"
              className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black sm:text-[42px] sm:leading-[50px] sm:tracking-[-0.64px]"
            >
              Lifestyle basics
            </h2>
            <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] sm:text-[16px] sm:leading-[24px]">
              Supplements help most on top of these.
            </p>
          </div>

          <ol className="flex min-w-0 flex-1 flex-col border-t border-black">
            {lifestyleBasics.map((tip, idx) => (
              <li
                key={tip}
                className="flex items-center gap-[24px] border-b border-black py-[20px]"
              >
                <span className="w-[40px] shrink-0 font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] sm:text-[16px] sm:leading-[24px]">
                  {`0${idx + 1}`}
                </span>
                <span className="flex-1 font-manrope text-[16px] font-normal leading-[24px] text-black sm:text-[24px] sm:font-semibold sm:leading-[32px] sm:tracking-[-0.24px]">
                  {tip}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 5. Quiz Prompt */}
      <section aria-labelledby="goal-quiz-heading" className="w-full bg-black">
        <div className="mx-auto flex w-full max-w-[1440px] flex-col items-start gap-[20px] px-[16px] py-[40px] sm:gap-[24px] sm:px-[32px] sm:py-[48px] lg:flex-row lg:items-center lg:justify-between lg:px-[60px] lg:py-[48px]">
          <div className="flex flex-col gap-[8px]">
            <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#d6d6d6] sm:text-[16px] sm:leading-[24px]">
              3 MINUTES
            </p>
            <h2
              id="goal-quiz-heading"
              className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-white sm:text-[42px] sm:leading-[50px] sm:tracking-[-0.64px]"
            >
              Want a plan instead of a shelf?
            </h2>
          </div>

          <Link
            href="/quiz"
            className="inline-flex shrink-0 items-center justify-center border border-[#d6d6d6] bg-white px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-black transition-colors hover:bg-[#f5f5f5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
          >
            Find my plan
          </Link>
        </div>
      </section>

      {/* 6. FAQ */}
      <FaqAccordionSection items={faqs} />
    </div>
  )
}
