"use client"

import * as React from "react"
import Image from "next/image"
import Link from "next/link"
import {
  formatUsd,
  getLineUnitPrice,
  type CadenceDays,
  type CartItemModel,
  type CartSuggestion,
  type PurchaseType,
} from "@/components/cart/cart-provider"
import { cn } from "@/lib/cn"
import { resolveHealthGoal } from "@/lib/goals"

/**
 * Colored square swatch + uppercase goal chip matching Figma Cart/Chip.
 */
export function GoalChip({
  goal,
  size = "md",
}: {
  goal: string
  size?: "sm" | "md"
}) {
  const resolved = resolveHealthGoal(goal)
  return (
    <div className="flex items-center gap-[8px]">
      <span
        aria-hidden="true"
        className="size-[10px] shrink-0"
        style={{ backgroundColor: resolved.colorHex }}
      />
      <span
        className={cn(
          "font-geistMono font-normal uppercase text-[#404040]",
          size === "sm"
            ? "text-[12px] leading-[16px]"
            : "text-[12px] leading-[16px] sm:text-[16px] sm:leading-[24px]"
        )}
      >
        {resolved.label}
      </span>
    </div>
  )
}

/**
 * Product thumbnail image with clean neutral fallback when no product image URL exists.
 */
export function CartThumb({
  src,
  alt,
  className,
}: {
  src: string | null
  alt: string
  className?: string
}) {
  if (!src) {
    return (
      <div
        aria-hidden="true"
        className={cn(
          "flex shrink-0 items-center justify-center border border-[#d6d6d6] bg-[#f2f4f2] font-geistMono text-[12px] uppercase text-[#666]",
          className
        )}
      >
        {alt.slice(0, 2)}
      </div>
    )
  }

  return (
    <div className={cn("relative shrink-0 overflow-hidden bg-[#f2f4f2]", className)}>
      <Image
        src={src}
        alt={alt}
        fill
        unoptimized
        className="object-cover"
        loading="eager"
      />
    </div>
  )
}

/**
 * Free shipping progress bar displaying locked ($X away / black track) or unlocked (green check + track).
 */
export function FreeShippingBar({
  unlocked,
  amountRemaining,
  progressAmount,
  threshold,
}: {
  unlocked: boolean
  amountRemaining: number
  progressAmount: number
  threshold: number
}) {
  const percentage =
    threshold > 0
      ? Math.min(100, Math.round((progressAmount / threshold) * 100))
      : 100

  return (
    <div className="flex w-full flex-col gap-[10px]">
      {unlocked ? (
        <div className="flex w-full items-center gap-[8px]">
          <Image
            src="/images/cart/check-green.svg"
            alt=""
            width={16}
            height={16}
            unoptimized
            aria-hidden="true"
            className="size-[16px] shrink-0"
            loading="eager"
          />
          <p className="font-manrope text-[14px] font-normal leading-[20px] text-black sm:text-[16px] sm:leading-[24px]">
            Free shipping unlocked
          </p>
        </div>
      ) : (
        <div className="flex w-full items-center justify-between gap-[8px]">
          <p className="font-manrope text-[14px] font-normal leading-[20px] text-black">
            {formatUsd(amountRemaining)} away from free shipping
          </p>
          <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666]">
            {`$${Math.round(progressAmount)} / $${threshold}`}
          </p>
        </div>
      )}

      <div className="relative h-[4px] w-full overflow-hidden bg-[#d6d6d6]">
        <div
          className={cn(
            "h-full transition-all duration-300",
            unlocked ? "bg-[#00e676]" : "bg-black"
          )}
          style={{ width: unlocked ? "100%" : `${percentage}%` }}
        />
      </div>
    </div>
  )
}

/**
 * Orange left-bordered clinical interaction check notice rendered in full cart page and side cart.
 */
export function InteractionBanner({
  title,
  message,
  variant = "full",
}: {
  title: string
  message: string
  variant?: "full" | "compact"
}) {
  if (variant === "compact") {
    return (
      <div
        role="alert"
        className="flex w-full items-start gap-[12px] border-l-4 border-[#ff9500] bg-white p-[16px] sm:p-[20px]"
      >
        <Image
          src="/images/cart/alert-triangle-sm.svg"
          alt=""
          width={20}
          height={20}
          unoptimized
          aria-hidden="true"
          className="mt-[2px] size-[20px] shrink-0"
          loading="eager"
        />
        <p className="flex-1 font-manrope text-[14px] font-normal leading-[20px] text-black sm:text-[16px] sm:leading-[24px]">
          {message}
        </p>
      </div>
    )
  }

  return (
    <div
      role="alert"
      className="flex w-full flex-col gap-[8px] border-l-4 border-[#ff9500] bg-white px-[12px] py-[20px] sm:flex-row sm:items-start sm:gap-[16px] sm:p-[24px]"
    >
      <div className="flex items-center gap-[10px] sm:block">
        <Image
          src="/images/cart/alert-triangle.svg"
          alt=""
          width={22}
          height={22}
          unoptimized
          aria-hidden="true"
          className="size-[20px] shrink-0 sm:size-[22px]"
          loading="eager"
        />
        <p className="font-manrope text-[14px] font-bold leading-[20px] text-black sm:hidden">
          {title}
        </p>
      </div>

      <div className="flex flex-1 flex-col items-start gap-[6px]">
        <p className="hidden font-manrope text-[24px] font-semibold leading-[32px] tracking-[-0.24px] text-black sm:block">
          {title}
        </p>
        <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] sm:text-[16px] sm:leading-[24px]">
          {message}
        </p>
        <Link
          href="/interactions"
          className="font-manrope text-[14px] font-normal leading-[20px] text-[#915500] underline underline-offset-2 transition-opacity hover:opacity-80 sm:text-[16px] sm:leading-[24px]"
        >
          {"Open interaction checker →"}
        </Link>
      </div>
    </div>
  )
}

/**
 * Label-value pricing breakdown row matching Figma Cart/Summary row.
 */
export function SummaryRow({
  label,
  value,
  tone = "default",
}: {
  label: string
  value: string
  tone?: "default" | "discount" | "strong"
}) {
  return (
    <div className="flex w-full items-start justify-between gap-[12px]">
      <span
        className={cn(
          "font-manrope text-[14px] font-normal leading-[20px] sm:text-[16px] sm:leading-[24px]",
          tone === "strong" ? "text-black" : "text-[#404040]"
        )}
      >
        {label}
      </span>
      <span
        className={cn(
          "font-geistMono text-[14px] font-medium uppercase leading-[20px] sm:text-[16px] sm:leading-[24px]",
          tone === "discount" ? "text-[#008343]" : "text-black"
        )}
      >
        {value}
      </span>
    </div>
  )
}

/**
 * Full-width or compact cart line item supporting subscription toggle, cadence selector,
 * quantity stepper, Save for later (cart page), Move to cart (saved), and Remove actions.
 */
export function CartLineItem({
  item,
  layout = "page",
  saved = false,
  onUpdateQuantity,
  onUpdatePurchaseType,
  onUpdateCadenceDays,
  onSaveForLater,
  onMoveToCart,
  onRemove,
}: {
  item: CartItemModel
  layout?: "page" | "compact"
  saved?: boolean
  onUpdateQuantity?: (id: string, qty: number) => void
  onUpdatePurchaseType?: (id: string, nextType: PurchaseType) => void
  onUpdateCadenceDays?: (id: string, days: CadenceDays) => void
  onSaveForLater?: (id: string) => void
  onMoveToCart?: (id: string) => void
  onRemove: (id: string) => void
}) {
  const isPageDesktop = layout === "page"
  const isSubscribed = item.purchaseType === "subscription"
  const netUnit = getLineUnitPrice(item)
  const netLine = netUnit * item.quantity
  const baseLine = item.unitPriceUsd * item.quantity

  return (
    <div
      className={cn(
        "flex w-full border-t border-[#d6d6d6] bg-white",
        isPageDesktop
          ? "flex-col gap-[12px] py-[16px] md:flex-row md:items-start md:gap-[20px] md:py-[24px]"
          : "flex-col gap-[12px] py-[16px]"
      )}
    >
      <div
        className={cn(
          "flex w-full items-start gap-[12px]",
          isPageDesktop && "md:contents"
        )}
      >
        <CartThumb
          src={item.thumbnail}
          alt={item.title}
          className={cn(
            "size-[72px]",
            isPageDesktop && "md:size-[120px]"
          )}
        />

        <div
          className={cn(
            "flex min-w-0 flex-1 flex-col gap-[10px]",
            isPageDesktop && "md:gap-[10px]"
          )}
        >
          <div className="flex w-full items-start justify-between gap-[12px]">
            <div className="flex min-w-0 flex-1 flex-col gap-[4px]">
              <GoalChip goal={item.goal} size={layout === "compact" ? "sm" : "md"} />
              <Link
                href={`/products/${item.handle}`}
                className={cn(
                  "font-manrope font-bold leading-[20px] text-black hover:underline",
                  isPageDesktop
                    ? "text-[14px] md:text-[24px] md:font-semibold md:leading-[32px] md:tracking-[-0.24px]"
                    : "text-[14px] sm:text-[16px] sm:leading-[24px]"
                )}
              >
                {item.title}
              </Link>
              <p
                className={cn(
                  "font-manrope text-[14px] font-normal leading-[20px] text-[#666]",
                  isPageDesktop && "md:text-[16px] md:leading-[24px]"
                )}
              >
                {item.subtitle}
              </p>
            </div>

            <div className="flex shrink-0 flex-col items-end gap-[2px] uppercase">
              <span
                className={cn(
                  "font-geistMono font-medium leading-[20px] text-black",
                  isPageDesktop
                    ? "text-[14px] md:text-[16px] md:leading-[24px]"
                    : "text-[14px] sm:text-[16px] sm:leading-[24px]"
                )}
              >
                {formatUsd(netLine)}
              </span>
              {isSubscribed ? (
                <span
                  className={cn(
                    "font-geistMono text-[12px] font-normal leading-[16px] text-[#666] line-through",
                    isPageDesktop && "md:text-[16px] md:leading-[24px]"
                  )}
                >
                  {formatUsd(baseLine)}
                </span>
              ) : null}
            </div>
          </div>

          {isPageDesktop ? (
            <div className="hidden md:flex md:flex-col md:gap-[10px]">
              {!saved ? (
                <LineControls
                  item={item}
                  layout="page"
                  onUpdatePurchaseType={onUpdatePurchaseType}
                  onUpdateCadenceDays={onUpdateCadenceDays}
                />
              ) : null}
              <LineActions
                item={item}
                layout="page"
                saved={saved}
                onUpdateQuantity={onUpdateQuantity}
                onSaveForLater={onSaveForLater}
                onMoveToCart={onMoveToCart}
                onRemove={onRemove}
              />
            </div>
          ) : null}
        </div>
      </div>

      <div
        className={cn(
          "flex w-full flex-col gap-[12px]",
          isPageDesktop && "md:hidden"
        )}
      >
        {!saved ? (
          <LineControls
            item={item}
            layout={layout}
            onUpdatePurchaseType={onUpdatePurchaseType}
            onUpdateCadenceDays={onUpdateCadenceDays}
          />
        ) : null}
        <LineActions
          item={item}
          layout={layout}
          saved={saved}
          onUpdateQuantity={onUpdateQuantity}
          onSaveForLater={onSaveForLater}
          onMoveToCart={onMoveToCart}
          onRemove={onRemove}
        />
      </div>
    </div>
  )
}

/**
 * Subscribe & save 15% vs One-time segmented toggle plus subscription cadence select.
 */
function LineControls({
  item,
  layout,
  onUpdatePurchaseType,
  onUpdateCadenceDays,
}: {
  item: CartItemModel
  layout: "page" | "compact"
  onUpdatePurchaseType?: (id: string, nextType: PurchaseType) => void
  onUpdateCadenceDays?: (id: string, days: CadenceDays) => void
}) {
  const isSubscribed = item.purchaseType === "subscription"

  return (
    <div className="flex flex-wrap items-start gap-[8px]">
      <div
        role="radiogroup"
        aria-label={`Purchase option for ${item.title}`}
        className="flex flex-wrap items-center border border-black bg-white"
      >
        <button
          type="button"
          role="radio"
          aria-checked={isSubscribed}
          onClick={() => onUpdatePurchaseType?.(item.id, "subscription")}
          className={cn(
            "flex items-center gap-[8px] px-[12px] py-[8px] font-manrope text-[14px] font-normal leading-[20px] transition-colors sm:text-[16px] sm:leading-[24px]",
            isSubscribed
              ? "bg-black text-white"
              : "bg-white text-[#666] hover:text-black"
          )}
        >
          <Image
            src={
              isSubscribed
                ? "/images/cart/radio-selected.svg"
                : "/images/cart/radio-unselected.svg"
            }
            alt=""
            width={14}
            height={14}
            unoptimized
            aria-hidden="true"
            className="size-[14px] shrink-0"
            loading="eager"
          />
          <span className="whitespace-nowrap">Subscribe and save 15%</span>
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={!isSubscribed}
          onClick={() => onUpdatePurchaseType?.(item.id, "one_time")}
          className={cn(
            "flex items-center gap-[8px] px-[12px] py-[8px] font-geistMono text-[12px] uppercase leading-[16px] transition-colors",
            !isSubscribed
              ? "bg-black font-bold text-white"
              : "bg-white font-medium text-[#666] hover:text-black"
          )}
        >
          <Image
            src={
              !isSubscribed
                ? "/images/cart/radio-selected.svg"
                : "/images/cart/radio-unselected.svg"
            }
            alt=""
            width={14}
            height={14}
            unoptimized
            aria-hidden="true"
            className="size-[14px] shrink-0"
            loading="eager"
          />
          <span className="whitespace-nowrap">One-time</span>
        </button>
      </div>

      {isSubscribed ? (
        <div className="relative inline-flex items-center border border-[#d6d6d6] bg-white">
          <select
            aria-label={`Delivery frequency for ${item.title}`}
            value={item.cadenceDays}
            onChange={(event) =>
              onUpdateCadenceDays?.(
                item.id,
                Number(event.target.value) as CadenceDays
              )
            }
            className={cn(
              "appearance-none bg-transparent py-[6px] pl-[10px] pr-[28px] font-manrope font-normal text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus",
              layout === "compact"
                ? "text-[14px] leading-[20px]"
                : "text-[14px] leading-[20px] md:text-[16px] md:leading-[24px]"
            )}
          >
            <option value={30}>Every 30 days</option>
            <option value={60}>Every 60 days</option>
            <option value={90}>Every 90 days</option>
          </select>
          <Image
            src="/images/cart/cadence-chevron.svg"
            alt=""
            width={10}
            height={6}
            unoptimized
            aria-hidden="true"
            className="pointer-events-none absolute right-[10px] h-[6px] w-[10px]"
            loading="eager"
          />
        </div>
      ) : null}
    </div>
  )
}

/**
 * Quantity stepper and Save for later / Move to cart / Remove line actions.
 */
function LineActions({
  item,
  layout,
  saved,
  onUpdateQuantity,
  onSaveForLater,
  onMoveToCart,
  onRemove,
}: {
  item: CartItemModel
  layout: "page" | "compact"
  saved: boolean
  onUpdateQuantity?: (id: string, qty: number) => void
  onSaveForLater?: (id: string) => void
  onMoveToCart?: (id: string) => void
  onRemove: (id: string) => void
}) {
  return (
    <div className="flex w-full items-center gap-[16px]">
      {!saved ? (
        <div className="flex items-center border border-[#d6d6d6] bg-white">
          <button
            type="button"
            aria-label={`Decrease quantity for ${item.title}`}
            onClick={() => onUpdateQuantity?.(item.id, item.quantity - 1)}
            className="flex items-center justify-center p-[10px] transition-colors hover:bg-[#f2f4f2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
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

          <span className="px-[12px] font-geistMono text-[14px] font-medium uppercase leading-[20px] text-black md:text-[16px] md:leading-[24px]">
            {item.quantity}
          </span>

          <button
            type="button"
            aria-label={`Increase quantity for ${item.title}`}
            onClick={() => onUpdateQuantity?.(item.id, item.quantity + 1)}
            className="flex items-center justify-center p-[10px] transition-colors hover:bg-[#f2f4f2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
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
      ) : null}

      <div className="flex-1" />

      {layout === "page" && !saved && onSaveForLater ? (
        <button
          type="button"
          onClick={() => onSaveForLater(item.id)}
          className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] underline underline-offset-2 transition-colors hover:text-black md:text-[16px] md:leading-[24px]"
        >
          Save for later
        </button>
      ) : null}

      {saved && onMoveToCart ? (
        <button
          type="button"
          onClick={() => onMoveToCart(item.id)}
          className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] underline underline-offset-2 transition-colors hover:text-black md:text-[16px] md:leading-[24px]"
        >
          Move to cart
        </button>
      ) : null}

      <button
        type="button"
        onClick={() => onRemove(item.id)}
        className="font-geistMono text-[12px] font-medium uppercase leading-[16px] text-[#666] underline underline-offset-2 transition-colors hover:text-black md:text-[16px] md:leading-[24px]"
      >
        Remove
      </button>
    </div>
  )
}

/**
 * Full-height vertical recommendation card for desktop Cart Page (4-column grid).
 */
export function CartSuggestionCard({
  item,
  onQuickAdd,
}: {
  item: CartSuggestion
  onQuickAdd: (item: CartSuggestion) => void
}) {
  const subPrice = Number((item.unitPriceUsd * 0.85).toFixed(2))
  return (
    <div className="flex flex-col gap-[12px] border border-[#d6d6d6] bg-white p-[16px]">
      <Link href={`/products/${item.handle}`} className="block w-full">
        <CartThumb
          src={item.thumbnail}
          alt={item.title}
          className="aspect-square w-full"
        />
      </Link>
      <GoalChip goal={item.goal} />
      <div className="flex flex-1 flex-col gap-[4px]">
        <Link
          href={`/products/${item.handle}`}
          className="font-manrope text-[16px] font-bold leading-[24px] text-black hover:underline"
        >
          {item.title}
        </Link>
        <p className="font-manrope text-[16px] font-normal leading-[24px] text-[#666]">
          {item.subtitle}
        </p>
        <div className="pt-[4px] font-manrope text-[16px] font-normal leading-[24px]">
          <p className="text-black">{formatUsd(item.unitPriceUsd)}</p>
          <p className="text-[#666]">{`${formatUsd(subPrice)} with subscription`}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => onQuickAdd(item)}
        className="mt-auto flex w-full items-center justify-center border border-black bg-white px-[24px] py-[14px] font-geistMono text-[16px] font-bold uppercase leading-[24px] text-black transition-colors hover:bg-black hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
      >
        QUICK ADD
      </button>
    </div>
  )
}

/**
 * Compact horizontal suggestion row matching Figma Side Cart & Mobile Cart Page.
 */
export function CartSuggestionRow({
  item,
  onAdd,
}: {
  item: CartSuggestion
  onAdd: (item: CartSuggestion) => void
}) {
  const subPrice = Number((item.unitPriceUsd * 0.85).toFixed(2))
  return (
    <div className="flex w-full items-center gap-[12px] border-t border-[#d6d6d6] bg-white py-[12px]">
      <CartThumb src={item.thumbnail} alt={item.title} className="size-[56px]" />
      <div className="flex min-w-0 flex-1 flex-col gap-[2px]">
        <Link
          href={`/products/${item.handle}`}
          className="truncate font-manrope text-[14px] font-bold leading-[20px] text-black hover:underline sm:text-[16px] sm:leading-[24px]"
        >
          {item.title}
        </Link>
        <p className="truncate font-manrope text-[14px] font-normal leading-[20px] text-[#666] sm:text-[16px] sm:leading-[24px]">
          {`${formatUsd(subPrice)} with subscription`}
        </p>
      </div>
      <button
        type="button"
        onClick={() => onAdd(item)}
        className="shrink-0 border border-black bg-white px-[14px] py-[8px] font-geistMono text-[14px] font-bold uppercase leading-[20px] text-black transition-colors hover:bg-black hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:text-[16px] sm:leading-[24px]"
      >
        ADD
      </button>
    </div>
  )
}
