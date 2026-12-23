"use client"

import * as React from "react"
import Image from "next/image"
import Link from "next/link"
import {
  formatUsd,
  type CadenceDays,
  type PurchaseType,
} from "@/components/cart/cart-provider"
import { cn } from "@/lib/cn"
import type { PdpProductDetail } from "@/lib/pdp-catalog"
import { resolveHealthGoal } from "@/lib/goals"

/**
 * Reusable quantity stepper shared between the PDP Buy Box and Sticky Add-to-Cart bars.
 */
export function PdpQuantityStepper({
  quantity,
  onChange,
  compact = false,
}: {
  quantity: number
  onChange: (nextQty: number) => void
  compact?: boolean
}) {
  return (
    <div
      className={cn(
        "flex shrink-0 items-center border border-[#d6d6d6] bg-white",
        compact && "h-[40px]"
      )}
    >
      <button
        type="button"
        aria-label="Decrease quantity"
        disabled={quantity <= 1}
        onClick={() => onChange(Math.max(1, quantity - 1))}
        className="flex items-center justify-center p-[10px] transition-opacity hover:opacity-70 disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
      >
        <Image
          src="/images/icons/minus.svg"
          alt=""
          width={16}
          height={16}
          unoptimized
          aria-hidden="true"
          className="size-[16px]"
          loading="eager"
        />
      </button>
      <span
        data-testid="pdp-qty-value"
        className="min-w-[38px] px-[12px] text-center font-geistMono text-[14px] font-medium uppercase leading-[20px] text-black"
      >
        {quantity}
      </span>
      <button
        type="button"
        aria-label="Increase quantity"
        disabled={quantity >= 10}
        onClick={() => onChange(Math.min(10, quantity + 1))}
        className="flex items-center justify-center p-[10px] transition-opacity hover:opacity-70 disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
      >
        <Image
          src="/images/icons/plus.svg"
          alt=""
          width={16}
          height={16}
          unoptimized
          aria-hidden="true"
          className="size-[16px]"
          loading="eager"
        />
      </button>
    </div>
  )
}

/**
 * PDP Top Breadcrumb + Interactive 3-image Gallery + Buy Box matching Figma 944:2898 & 944:2900
 * across Desktop (1200), Tablet (641), and Mobile (360) viewports.
 */
export function PdpGalleryAndBuyBox({
  detail,
  reviewAvg,
  reviewCount,
  isDemoReviewData,
  purchaseType,
  onPurchaseTypeChange,
  cadenceDays,
  onCadenceDaysChange,
  quantity,
  onQuantityChange,
  onAddToCart,
  ctaContainerRef,
}: {
  detail: PdpProductDetail
  reviewAvg: number
  reviewCount: number
  isDemoReviewData: boolean
  purchaseType: PurchaseType
  onPurchaseTypeChange: (next: PurchaseType) => void
  cadenceDays: CadenceDays
  onCadenceDaysChange: (next: CadenceDays) => void
  quantity: number
  onQuantityChange: (nextQty: number) => void
  onAddToCart: () => void
  ctaContainerRef: React.RefObject<HTMLDivElement | null>
}) {
  const [selectedImageIdx, setSelectedImageIdx] = React.useState(0)
  const { product, gallery, doseComparison } = detail
  const goal = resolveHealthGoal(product.goalSlug)

  const unitPrice =
    purchaseType === "subscription" ? product.subscribedUsd : product.oneTimeUsd
  const totalPrice = Number((unitPrice * quantity).toFixed(2))
  const displayStars = reviewAvg > 0 ? reviewAvg.toFixed(1) : "4.7"
  const displayCount = reviewCount > 0 ? reviewCount : 212
  const reviewSuffix = isDemoReviewData ? " · (DEMO)" : ""

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-[16px] pt-[16px] sm:pt-[24px] lg:pt-[32px]">
      {/* Breadcrumb */}
      <nav
        aria-label="Breadcrumb"
        className="w-full px-[16px] sm:px-[32px] lg:px-[60px]"
      >
        <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] sm:text-[16px] sm:leading-[24px]">
          <Link href="/shop" className="hover:text-black hover:underline">
            SHOP
          </Link>
          {"  /  "}
          <Link
            href={`/goals/${goal.slug}`}
            className="hover:text-black hover:underline"
          >
            {product.goalLabel}
          </Link>
          {"  /  "}
          <span className="text-black">{product.title.toUpperCase()}</span>
        </p>
      </nav>

      {/* Product Top */}
      <section className="flex w-full flex-col items-start gap-[24px] px-[16px] sm:gap-[32px] sm:px-[32px] lg:flex-row lg:items-start lg:gap-[32px] lg:px-[60px]">
        {/* Gallery */}
        <div className="flex w-full shrink-0 flex-col gap-[8px] sm:gap-[12px] lg:w-[560px]">
          <div className="relative aspect-square w-full overflow-hidden bg-[#f5f5f5]">
            <Image
              src={gallery[selectedImageIdx] ?? product.thumbnail}
              alt={`${product.title} view ${selectedImageIdx + 1}`}
              fill
              priority
              unoptimized
              className="object-cover"
              loading="eager"
            />
          </div>

          <div className="grid grid-cols-3 gap-[8px] sm:gap-[12px]">
            {gallery.slice(0, 3).map((src, idx) => {
              const active = selectedImageIdx === idx
              return (
                <button
                  key={`${src}-${idx}`}
                  type="button"
                  aria-label={`Select gallery image ${idx + 1}`}
                  aria-pressed={active}
                  onClick={() => setSelectedImageIdx(idx)}
                  className={cn(
                    "relative aspect-square w-full overflow-hidden bg-[#f5f5f5] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus",
                    active ? "border-2 border-black" : "border border-transparent hover:border-[#d6d6d6]"
                  )}
                >
                  <Image
                    src={src}
                    alt={`${product.title} thumbnail ${idx + 1}`}
                    fill
                    unoptimized
                    className="object-cover"
                    loading="eager"
                  />
                </button>
              )
            })}
          </div>
        </div>

        {/* Buy Box */}
        <div className="flex min-w-0 flex-1 flex-col gap-[24px]">
          {/* Goal & Grade */}
          <div className="flex items-center gap-[8px]">
            <div className="flex items-center gap-[6px]">
              <span
                aria-hidden="true"
                className="size-[8px] shrink-0"
                style={{ backgroundColor: goal.colorHex }}
              />
              <Link
                href={`/goals/${goal.slug}`}
                className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] hover:text-black sm:text-[16px] sm:leading-[24px]"
              >
                {product.goalLabel}
              </Link>
            </div>
            <span
              className={cn(
                "px-[8px] py-[4px] font-geistMono text-[12px] font-normal uppercase leading-[16px] sm:text-[16px] sm:leading-[24px]",
                product.grade === "C"
                  ? "bg-[#d6d6d6] text-black"
                  : "bg-[#666] text-white"
              )}
            >
              {`GRADE ${product.grade}`}
            </span>
          </div>

          {/* Title, Tagline, Review Anchor */}
          <div className="flex flex-col gap-[8px]">
            <h1 className="font-manrope text-[42px] font-bold leading-[50px] tracking-[-0.96px] text-black sm:text-[60px] sm:leading-[66px] sm:tracking-[-1.44px]">
              {product.title}
            </h1>
            <p className="font-manrope text-[16px] font-normal leading-[24px] text-[#666] sm:text-[20px] sm:leading-[28px]">
              {detail.tagline}
            </p>
            <a
              href="#pdp-reviews"
              className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black hover:underline sm:text-[16px] sm:leading-[24px]"
            >
              {`★★★★★  ${displayStars} · ${displayCount} REVIEWS${reviewSuffix}`}
            </a>
          </div>

          {/* Purchase Options */}
          <div
            role="radiogroup"
            aria-label="Purchase frequency"
            className="flex flex-col gap-[8px]"
          >
            {/* Subscribe and save 15% */}
            <button
              type="button"
              role="radio"
              aria-checked={purchaseType === "subscription"}
              onClick={() => onPurchaseTypeChange("subscription")}
              className={cn(
                "flex w-full items-center gap-[12px] bg-white p-[16px] text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus",
                purchaseType === "subscription"
                  ? "border-2 border-black"
                  : "border border-[#d6d6d6] hover:border-[#999]"
              )}
            >
              <Image
                src={
                  purchaseType === "subscription"
                    ? "/images/icons/radio-selected.svg"
                    : "/images/pdp/radio-unselected.svg"
                }
                alt=""
                width={18}
                height={18}
                unoptimized
                aria-hidden="true"
                className="size-[18px] shrink-0"
                loading="eager"
              />
              <div className="flex min-w-0 flex-1 flex-col gap-[2px]">
                <span className="font-manrope text-[14px] font-bold leading-[20px] text-black sm:text-[16px] sm:leading-[24px]">
                  Subscribe and save 15%
                </span>
                <span className="font-manrope text-[16px] font-normal leading-[24px] text-[#666]">
                  {`${formatUsd(detail.subscribeDailyUsd)} a day · skip or cancel anytime`}
                </span>
              </div>
              <div className="flex shrink-0 flex-col items-end">
                <span className="font-manrope text-[14px] font-bold leading-[20px] text-black sm:text-[16px] sm:leading-[24px]">
                  {formatUsd(product.subscribedUsd)}
                </span>
                <span className="font-geistMono text-[12px] font-normal uppercase leading-[18px] text-[#666] line-through sm:text-[16px] sm:leading-[24px]">
                  {formatUsd(product.oneTimeUsd)}
                </span>
              </div>
            </button>

            {/* One-time purchase */}
            <button
              type="button"
              role="radio"
              aria-checked={purchaseType === "one_time"}
              onClick={() => onPurchaseTypeChange("one_time")}
              className={cn(
                "flex w-full items-center gap-[12px] bg-white p-[16px] text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus",
                purchaseType === "one_time"
                  ? "border-2 border-black"
                  : "border border-[#d6d6d6] hover:border-[#999]"
              )}
            >
              <Image
                src={
                  purchaseType === "one_time"
                    ? "/images/icons/radio-selected.svg"
                    : "/images/pdp/radio-unselected.svg"
                }
                alt=""
                width={18}
                height={18}
                unoptimized
                aria-hidden="true"
                className="size-[18px] shrink-0"
                loading="eager"
              />
              <span className="flex-1 font-manrope text-[14px] font-bold leading-[20px] text-black sm:text-[16px] sm:leading-[24px]">
                One-time purchase
              </span>
              <span className="font-manrope text-[14px] font-bold leading-[20px] text-black sm:text-[16px] sm:leading-[24px]">
                {formatUsd(product.oneTimeUsd)}
              </span>
            </button>
          </div>

          {/* Cadence Row */}
          {purchaseType === "subscription" && (
            <div className="flex items-center gap-[12px]">
              <label
                htmlFor="pdp-deliver-cadence"
                className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] sm:text-[16px] sm:leading-[24px]"
              >
                DELIVER
              </label>
              <div className="relative w-[136px] shrink-0">
                <select
                  id="pdp-deliver-cadence"
                  value={cadenceDays}
                  onChange={(e) =>
                    onCadenceDaysChange(Number(e.target.value) as CadenceDays)
                  }
                  className="w-full appearance-none border border-[#d6d6d6] bg-white py-[6px] pl-[10px] pr-[28px] font-manrope text-[14px] font-normal leading-[20px] text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
                >
                  <option value={30}>Every 30 days</option>
                  <option value={60}>Every 60 days</option>
                  <option value={90}>Every 90 days</option>
                </select>
                <Image
                  src="/images/pdp/chevron.svg"
                  alt=""
                  width={10}
                  height={6}
                  unoptimized
                  aria-hidden="true"
                  className="pointer-events-none absolute right-[10px] top-1/2 h-[6px] w-[10px] -translate-y-1/2"
                  loading="eager"
                />
              </div>
            </div>
          )}

          {/* Qty + Primary CTA */}
          <div ref={ctaContainerRef} className="flex items-stretch gap-[12px]">
            <PdpQuantityStepper
              quantity={quantity}
              onChange={onQuantityChange}
            />
            <button
              type="button"
              onClick={onAddToCart}
              className="flex flex-1 items-center justify-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#404040] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
            >
              <span>{`Add to cart · ${formatUsd(totalPrice)}`}</span>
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
          </div>

          {/* Dose Comparison Box */}
          <div className="flex flex-col gap-[10px] border border-[#d6d6d6] p-[16px]">
            <div className="flex items-start justify-between gap-[12px] text-black">
              <span className="font-manrope text-[14px] font-bold leading-[20px] sm:text-[16px] sm:leading-[24px]">
                {doseComparison.leadTitle}
              </span>
              <span className="shrink-0 font-geistMono text-[14px] font-medium uppercase leading-[20px] sm:text-[16px] sm:leading-[24px]">
                {doseComparison.ourDoseLabel}
              </span>
            </div>

            <div className="relative h-[10px] w-full overflow-hidden bg-[#f5f5f5]">
              <div
                aria-hidden="true"
                className="absolute top-0 h-[10px] bg-[#d6d6d6]"
                style={{
                  left: `${doseComparison.rangeStartPct}%`,
                  width: `${doseComparison.rangeWidthPct}%`,
                }}
              />
              <div
                aria-hidden="true"
                className="absolute top-0 h-[10px] w-[3px] bg-black"
                style={{ left: `${doseComparison.ourDosePct}%` }}
              />
            </div>

            <p className="font-geistMono text-[12px] font-normal uppercase leading-[18px] text-[#666] sm:text-[16px] sm:leading-[24px]">
              {doseComparison.helperText}
            </p>
          </div>

          {/* Shipping Note */}
          <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] sm:text-[16px] sm:leading-[24px]">
            FREE SHIPPING OVER $40 · SHIPS IN PLAIN PACKAGING
          </p>

          {/* Attribute Chips */}
          <div className="flex flex-wrap gap-[8px]">
            {detail.attributeBadges.map((badge) => (
              <span
                key={badge}
                className="border border-[#d6d6d6] px-[8px] py-[4px] font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black sm:text-[16px] sm:leading-[24px]"
              >
                {badge}
              </span>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}
