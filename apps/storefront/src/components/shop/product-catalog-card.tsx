"use client"

import * as React from "react"
import Image from "next/image"
import Link from "next/link"
import { formatUsd, useCart } from "@/components/cart/cart-provider"
import { cn } from "@/lib/cn"
import type { ShopProductItem } from "@/lib/shop-catalog"

/**
 * Reusable Halden Health product card matching Figma "Home/Product card" across
 * Shop All, PDP Pairs Well With, and Goal Category Collection grids.
 */
export function ProductCatalogCard({
  product,
  placeholderBgHex,
  showImagePendingLabel = false,
  className,
}: {
  product: ShopProductItem
  placeholderBgHex?: string
  showImagePendingLabel?: boolean
  className?: string
}) {
  const { addItem } = useCart()

  return (
    <article className={cn("flex flex-col gap-[20px]", className)}>
      <Link
        href={`/products/${product.handle}`}
        style={
          showImagePendingLabel && placeholderBgHex
            ? { backgroundColor: placeholderBgHex }
            : undefined
        }
        className="group relative block aspect-square w-full overflow-hidden bg-[#f5f5f5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
      >
        {!showImagePendingLabel && product.thumbnail ? (
          <Image
            src={product.thumbnail}
            alt={product.title}
            fill
            unoptimized
            className="object-cover transition-transform duration-200 group-hover:scale-[1.02]"
            loading="eager"
          />
        ) : null}

        <div className="absolute left-[12px] top-[12px] flex items-center gap-[6px] bg-white px-[12px] py-[6px]">
          <Image
            src="/images/home/dot-sleep.svg"
            alt=""
            width={6}
            height={6}
            unoptimized
            aria-hidden="true"
            className="size-[6px] shrink-0"
            loading="eager"
          />
          <span className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black">
            {`GRADE ${product.grade}`}
          </span>
        </div>
      </Link>

      <div className="flex flex-1 flex-col gap-[8px]">
        <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666]">
          {showImagePendingLabel
            ? `${product.goalLabel} · IMAGE TO COME`
            : product.goalLabel}
        </p>
        <Link
          href={`/products/${product.handle}`}
          className="truncate font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
        >
          {product.title}
        </Link>
        <p className="truncate font-manrope text-[14px] font-normal leading-[20px] text-[#666]">
          {product.doseSummary}
        </p>
      </div>

      <div className="flex flex-col gap-[16px]">
        <div className="flex flex-col gap-[4px]">
          <p className="truncate font-manrope text-[14px] font-bold leading-[20px] text-black">
            {`${formatUsd(product.dailyCostUsd)} a day`}
          </p>
          <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666]">
            {`${formatUsd(product.subscribedUsd)} WITH SUBSCRIPTION`}
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            void addItem({
              productId: product.id,
              variantId: product.variantId,
              handle: product.handle,
              title: product.title,
              subtitle: `${product.servings} servings · ${product.doseSummary}`,
              goal: product.goalLabel,
              unitPriceUsd: product.oneTimeUsd,
              thumbnail: product.thumbnail,
            })
          }
          className="inline-flex w-full items-center justify-center border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#404040] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
        >
          Quick add
        </button>
      </div>
    </article>
  )
}
