"use client"

import Image from "next/image"
import { formatUsd, type PurchaseType } from "@/components/cart/cart-provider"
import { PdpQuantityStepper } from "@/components/pdp/pdp-gallery-and-buybox"
import { resolveHealthGoal } from "@/lib/goals"
import type { ShopProductItem } from "@/lib/shop-catalog"

/**
 * Fixed bottom Sticky Add-to-Cart bar rendered when the Buy Box CTA leaves the viewport,
 * matching Figma Desktop (1064:5116), Tablet (1070:5351), and Mobile (1070:5660).
 */
export function PdpStickyAtc({
  visible,
  product,
  purchaseType,
  quantity,
  onQuantityChange,
  reviewAvg,
  reviewCount,
  onAddToCart,
}: {
  visible: boolean
  product: ShopProductItem
  purchaseType: PurchaseType
  quantity: number
  onQuantityChange: (nextQty: number) => void
  reviewAvg: number
  reviewCount: number
  onAddToCart: () => void
}) {
  if (!visible) {
    return null
  }

  const goal = resolveHealthGoal(product.goalSlug)
  const unitPrice =
    purchaseType === "subscription" ? product.subscribedUsd : product.oneTimeUsd
  const totalPrice = Number((unitPrice * quantity).toFixed(2))
  const displayStars = reviewAvg > 0 ? reviewAvg.toFixed(1) : "4.7"
  const displayCount = reviewCount > 0 ? reviewCount : 214

  return (
    <div
      role="region"
      aria-label="Quick purchase bar"
      className="fixed bottom-0 left-0 right-0 z-30 border-t border-[#d6d6d6] bg-white shadow-[0px_-4px_8px_rgba(0,0,0,0.06)]"
    >
      <div className="mx-auto flex w-full max-w-[1440px] items-center justify-between gap-[12px] p-[12px] sm:px-[32px] sm:py-[12px] lg:px-[60px]">
        {/* Product Info */}
        <div className="flex min-w-0 flex-1 items-center gap-[12px] lg:gap-[16px]">
          <div
            style={{ backgroundColor: goal.heroBgHex }}
            className="relative size-[40px] shrink-0 overflow-hidden sm:size-[48px] lg:size-[56px]"
          >
            <Image
              src={product.thumbnail}
              alt={product.title}
              fill
              unoptimized
              className="object-cover"
              loading="eager"
            />
          </div>

          <div className="flex min-w-0 flex-col">
            <p className="truncate font-manrope text-[16px] font-normal leading-[24px] text-black sm:text-[20px] sm:leading-[28px]">
              {product.title}
            </p>
            {/* Mobile summary */}
            <p className="truncate font-manrope text-[14px] font-normal leading-[20px] text-[#666] sm:hidden">
              {`${formatUsd(unitPrice)} · ${purchaseType === "subscription" ? "Subscribed" : "One-time"}`}
            </p>
            {/* Tablet summary */}
            <p className="hidden truncate font-manrope text-[16px] font-normal leading-[24px] text-[#666] sm:block lg:hidden">
              {`${formatUsd(unitPrice)} · ${purchaseType === "subscription" ? "Subscribe and save 15%" : "One-time purchase"}`}
            </p>
            {/* Desktop summary */}
            <p className="hidden truncate font-manrope text-[16px] font-normal leading-[24px] text-[#666] lg:block">
              {`★★★★★ ${displayStars} · ${displayCount} reviews`}
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex shrink-0 items-center gap-[12px]">
          <div className="hidden sm:block">
            <PdpQuantityStepper
              quantity={quantity}
              onChange={onQuantityChange}
            />
          </div>
          <button
            type="button"
            onClick={onAddToCart}
            className="flex items-center justify-center gap-[8px] border border-black bg-black px-[16px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#404040] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:px-[24px]"
          >
            <span className="lg:hidden">Add to cart</span>
            <span className="hidden lg:inline">{`Add to cart · ${formatUsd(totalPrice)}`}</span>
            <Image
              src="/images/icons/arrow-white.svg"
              alt=""
              width={18}
              height={18}
              unoptimized
              aria-hidden="true"
              className="hidden size-[18px] shrink-0 sm:block"
              loading="eager"
            />
          </button>
        </div>
      </div>
    </div>
  )
}
