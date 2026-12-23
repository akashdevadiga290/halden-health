"use client"

import * as React from "react"
import Image from "next/image"
import Link from "next/link"
import { formatUsd, useCart } from "@/components/cart/cart-provider"
import { cn } from "@/lib/cn"
import type { HealthGoal } from "@/lib/goals"
import {
  toHomeCartSuggestion,
  type BestSellerProduct,
} from "@/lib/home-catalog"

/**
 * Figma "Shop by goal" section with interactive desktop Featured Goal preview card
 * and responsive full-width list + button on tablet and mobile viewports.
 */
export function ShopByGoalSection({
  goals,
  totalProducts,
  goalThumbnails,
}: {
  goals: HealthGoal[]
  totalProducts: number
  goalThumbnails: Record<string, string>
}) {
  const [selectedSlug, setSelectedSlug] = React.useState<string>("sleep")
  const selectedGoal =
    goals.find((goal) => goal.slug === selectedSlug) ?? goals[0]

  const featuredImageSrc =
    goalThumbnails[selectedGoal.slug] ||
    selectedGoal.packshotSrc ||
    "/images/goals/hero-sleep.webp"

  return (
    <section
      aria-labelledby="shop-by-goal-heading"
      className="mx-auto flex w-full max-w-[1200px] flex-col gap-[20px] px-[16px] sm:px-[32px] lg:gap-[32px] lg:px-[60px]"
    >
      <div className="flex items-end justify-between gap-[16px]">
        <div className="flex flex-col gap-[6px] sm:gap-[8px]">
          <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] sm:text-[16px] sm:leading-[24px]">
            {`${goals.length} GOALS · ${totalProducts} PRODUCTS`}
          </p>
          <h2
            id="shop-by-goal-heading"
            className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black sm:text-[42px] sm:leading-[50px] sm:tracking-[-0.64px]"
          >
            Shop by goal
          </h2>
        </div>

        <Link
          href="/shop"
          className="hidden h-[50px] shrink-0 items-center justify-center border border-[#d6d6d6] bg-white px-[24px] py-[14px] font-manrope text-[14px] font-bold leading-[20px] text-black transition-colors hover:border-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus lg:inline-flex"
        >
          All products
        </Link>
      </div>

      <div className="flex w-full flex-col gap-[20px] lg:flex-row lg:items-stretch lg:gap-[32px]">
        <div className="flex min-w-0 flex-1 flex-col border-t border-black">
          {goals.map((goal) => {
            const isSelected = goal.slug === selectedGoal.slug
            return (
              <Link
                key={goal.slug}
                href={`/goals/${goal.slug}`}
                onMouseEnter={() => setSelectedSlug(goal.slug)}
                onFocus={() => setSelectedSlug(goal.slug)}
                style={
                  isSelected
                    ? { backgroundColor: goal.lighterHex }
                    : undefined
                }
                className={cn(
                  "group flex items-center gap-[12px] border-b border-[#d6d6d6] px-[12px] py-[14px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:gap-[16px] sm:px-[16px] sm:py-[18px]",
                  !isSelected && "bg-white hover:bg-[#f5f5f5]",
                  isSelected && "max-lg:!bg-white max-lg:hover:!bg-[#f5f5f5]"
                )}
              >
                <span
                  aria-hidden="true"
                  className="size-[10px] shrink-0 lg:size-[12px]"
                  style={{ backgroundColor: goal.colorHex }}
                />

                <div className="flex min-w-0 flex-1 flex-col gap-[2px] lg:flex-row lg:items-center lg:gap-[16px]">
                  <span className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black sm:text-[24px] sm:leading-[32px] sm:tracking-[-0.24px] lg:w-[180px] lg:shrink-0">
                    {goal.label}
                  </span>
                  <span className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] sm:text-[16px] sm:leading-[24px] lg:min-w-0 lg:flex-1">
                    {goal.description}
                  </span>
                </div>

                <span
                  aria-hidden="true"
                  className="shrink-0 font-manrope text-[14px] font-normal leading-[20px] text-black transition-transform duration-150 group-hover:translate-x-1 sm:text-[16px] sm:leading-[24px]"
                >
                  →
                </span>
              </Link>
            )
          })}
        </div>

        {/* Desktop Featured goal preview card */}
        <div
          className="hidden w-[420px] shrink-0 flex-col justify-center gap-[20px] p-[20px] lg:flex"
          style={{ backgroundColor: selectedGoal.lighterHex }}
        >
          <div className="flex flex-col gap-[8px]">
            <p className="font-geistMono text-[16px] font-normal uppercase leading-[24px] text-[#666]">
              {`${selectedGoal.label.toUpperCase()} · ${selectedGoal.productCount} PRODUCTS`}
            </p>
            <p className="font-manrope text-[24px] font-semibold leading-[32px] tracking-[-0.24px] text-black">
              {selectedGoal.description}
            </p>
          </div>

          <div className="relative aspect-square w-full overflow-hidden bg-white/40">
            <Image
              src={featuredImageSrc}
              alt={`${selectedGoal.label} supplement lineup`}
              fill
              unoptimized
              className="object-cover"
              loading="eager"
            />
          </div>

          <Link
            href={`/goals/${selectedGoal.slug}`}
            className="inline-flex h-[48px] w-full items-center justify-center gap-[8px] bg-black px-[24px] py-[14px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#404040] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
          >
            <span>{`Shop ${selectedGoal.label.toLowerCase()}`}</span>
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
        </div>

        {/* Tablet & Mobile All products secondary button */}
        <Link
          href="/shop"
          className="inline-flex h-[50px] w-full items-center justify-center border border-[#d6d6d6] bg-white px-[24px] py-[14px] font-manrope text-[14px] font-bold leading-[20px] text-black transition-colors hover:border-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:h-[54px] sm:text-[16px] sm:leading-[24px] lg:hidden"
        >
          All products
        </Link>
      </div>
    </section>
  )
}

/**
 * Figma "Best sellers" product grid on desktop and horizontal scroll shelf on tablet/mobile
 * with grade badges, subscription/one-time pricing, and instant Quick Add to Cart Drawer.
 */
export function BestSellersSection({
  products,
}: {
  products: BestSellerProduct[]
}) {
  const { addItem } = useCart()

  return (
    <section
      aria-labelledby="best-sellers-heading"
      className="mx-auto flex w-full max-w-[1200px] flex-col gap-[20px] px-[16px] sm:px-[32px] lg:gap-[32px] lg:px-[60px]"
    >
      <div className="flex flex-col items-center gap-[16px] lg:flex-row lg:justify-between">
        <h2
          id="best-sellers-heading"
          className="text-center font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black sm:text-[42px] sm:leading-[50px] sm:tracking-[-0.64px] lg:text-left"
        >
          Best sellers
        </h2>
        <Link
          href="/shop"
          className="inline-flex items-center justify-center border border-[#d6d6d6] bg-white px-[14px] py-[8px] font-manrope text-[14px] font-bold leading-[20px] text-black transition-colors hover:border-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:text-[16px] sm:leading-[24px] lg:h-[54px] lg:px-[24px] lg:py-[14px]"
        >
          Shop all
        </Link>
      </div>

      <div className="flex w-full gap-[12px] overflow-x-auto pb-[4px] lg:grid lg:grid-cols-4 lg:gap-[32px] lg:overflow-visible lg:pb-0">
        {products.map((item) => (
          <article
            key={item.handle}
            className="flex h-[518px] w-[236px] shrink-0 flex-col gap-[20px] sm:h-[574px] lg:w-auto"
          >
            <Link
              href={`/products/${item.handle}`}
              className="group relative block h-[300px] w-full shrink-0 overflow-hidden bg-[#f5f5f5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
            >
              <Image
                src={item.thumbnail}
                alt={item.title}
                fill
                unoptimized
                className="object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                loading="eager"
              />
              <div className="absolute left-[12px] top-[12px] flex items-center gap-[6px] bg-white px-[12px] py-[6px]">
                <Image
                  src={item.dotSrc}
                  alt=""
                  width={6}
                  height={6}
                  unoptimized
                  aria-hidden="true"
                  className="size-[6px] shrink-0"
                  loading="eager"
                />
                <span className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black sm:text-[16px] sm:leading-[24px]">
                  {`GRADE ${item.grade}`}
                </span>
              </div>
            </Link>

            <div className="flex min-h-0 flex-1 flex-col gap-[8px]">
              <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] sm:text-[16px] sm:leading-[24px]">
                {item.goalLabel}
              </p>
              <Link
                href={`/products/${item.handle}`}
                className="truncate font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:text-[24px] sm:leading-[32px] sm:tracking-[-0.24px]"
              >
                {item.title}
              </Link>
              <p className="line-clamp-2 font-manrope text-[14px] font-normal leading-[20px] text-[#666] sm:text-[16px] sm:leading-[24px]">
                {item.doseSummary}
              </p>
            </div>

            <div className="flex flex-col gap-[16px]">
              <div className="flex flex-col gap-[4px]">
                <p className="truncate font-manrope text-[14px] font-bold leading-[20px] text-black sm:text-[16px] sm:leading-[24px]">
                  {`${formatUsd(item.subscribedUsd)} subscribed`}
                </p>
                <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] sm:text-[16px] sm:leading-[24px]">
                  {`${formatUsd(item.oneTimeUsd)} one-time`}
                </p>
              </div>

              <button
                type="button"
                onClick={() => void addItem(toHomeCartSuggestion(item))}
                className="inline-flex w-full items-center justify-center bg-black px-[24px] py-[14px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#404040] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
              >
                Quick add
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
