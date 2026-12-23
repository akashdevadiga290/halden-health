"use client"

import * as React from "react"
import Image from "next/image"
import Link from "next/link"
import { formatUsd, useCart } from "@/components/cart/cart-provider"
import { cn } from "@/lib/cn"
import { resolveHealthGoal } from "@/lib/goals"
import {
  toHomeCartSuggestion,
  type HeroTaggedProduct,
} from "@/lib/home-catalog"

/**
 * Annotated product tag card rendered beside the hero group shot on desktop
 * and in the horizontal scroll strip on tablet and mobile viewports.
 */
function HeroProductTagCard({
  item,
  compact = false,
  isHighlighted = false,
  onHover,
  onAdd,
}: {
  item: HeroTaggedProduct
  compact?: boolean
  isHighlighted?: boolean
  onHover: (pin: number | null) => void
  onAdd: (item: HeroTaggedProduct) => void
}) {
  const goal = resolveHealthGoal(item.goalSlug)

  return (
    <div
      onMouseEnter={() => onHover(item.pin)}
      onMouseLeave={() => onHover(null)}
      className={cn(
        "flex flex-col items-start gap-[6px] bg-white p-[12px] transition-shadow",
        compact ? "h-[160px] w-[200px] shrink-0 sm:w-[260px]" : "w-[260px]",
        isHighlighted ? "ring-2 ring-black" : "ring-1 ring-black/0"
      )}
    >
      <div className="flex w-full items-center gap-[8px]">
        <span className="flex size-[18px] shrink-0 items-center justify-center rounded-full bg-black font-geistMono text-[12px] font-normal leading-[16px] text-white sm:text-[16px] sm:leading-[24px]">
          {item.pin}
        </span>
        <span
          aria-hidden="true"
          className="size-[8px] shrink-0"
          style={{ backgroundColor: goal.colorHex }}
        />
        <span className="truncate font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] sm:text-[16px] sm:leading-[24px]">
          {item.goalLabel}
        </span>
      </div>

      <div className="flex w-full flex-col gap-[2px]">
        <Link
          href={`/products/${item.handle}`}
          className="truncate font-manrope text-[14px] font-bold leading-[20px] text-black hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:text-[16px] sm:leading-[24px]"
        >
          {item.title}
        </Link>
        <p className="truncate font-manrope text-[14px] font-normal leading-[20px] text-[#666] sm:text-[16px] sm:leading-[24px]">
          {item.tagline}
        </p>
      </div>

      <div className="mt-auto flex w-full items-center justify-between gap-[8px] pt-[4px]">
        <span className="shrink-0 whitespace-nowrap font-manrope text-[14px] font-bold leading-[20px] text-black sm:text-[16px] sm:leading-[24px]">
          {formatUsd(item.unitPriceUsd)}
        </span>
        <button
          type="button"
          onClick={() => onAdd(item)}
          className="flex shrink-0 cursor-pointer items-center justify-center whitespace-nowrap bg-black px-[8px] py-[6px] font-geistMono text-[12px] font-normal uppercase leading-[16px] text-white transition-colors hover:bg-[#404040] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:px-[10px]"
        >
          ADD TO CART +
        </button>
      </div>
    </div>
  )
}

/**
 * Circular numbered pin overlaid on the group shot photograph matching tag numbers 1-6.
 */
function HeroPinMarker({
  pin,
  title,
  style,
  sizeClassName,
  isHighlighted,
  onSelect,
}: {
  pin: number
  title: string
  style: React.CSSProperties
  sizeClassName: string
  isHighlighted: boolean
  onSelect: (pin: number) => void
}) {
  return (
    <button
      type="button"
      aria-label={`Product ${pin}: ${title}`}
      onMouseEnter={() => onSelect(pin)}
      onClick={() => onSelect(pin)}
      style={style}
      className={cn(
        "absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-black font-geistMono font-normal uppercase text-white transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus",
        sizeClassName,
        isHighlighted && "scale-110 ring-2 ring-black"
      )}
    >
      {pin}
    </button>
  )
}

/**
 * Figma Home Hero section featuring the 6-product annotated group shot with leader lines,
 * responsive tag carousel on tablet/mobile, main headline, and Quiz/Shop CTAs.
 */
export function HeroSection({
  products,
}: {
  products: HeroTaggedProduct[]
}) {
  const { addItem } = useCart()
  const [activePin, setActivePin] = React.useState<number | null>(null)

  const handleQuickAdd = React.useCallback(
    (item: HeroTaggedProduct) => {
      void addItem(toHomeCartSuggestion(item))
    },
    [addItem]
  )

  return (
    <section
      aria-label="Featured formulas"
      className="w-full bg-[#e5e5e5]"
    >
      <div className="mx-auto flex w-full max-w-[1200px] flex-col items-center gap-[24px] pt-[12px] min-[1140px]:gap-[20px] min-[1140px]:px-[16px] min-[1140px]:pt-[24px]">
        {/* Desktop 1200px annotated stage */}
        <div className="relative hidden h-[589px] w-full overflow-hidden bg-[#e5e5e5] min-[1140px]:block">
          <div className="absolute left-1/2 top-1/2 h-[589px] w-[1168px] -translate-x-1/2 -translate-y-1/2">
            <Image
              src="/images/home/hero-group.webp"
              alt="Six Halden Health supplement bottles and pouches on studio pedestals"
              fill
              priority
              unoptimized
              className="pointer-events-none object-cover"
              loading="eager"
            />
          </div>

          {/* Edge fades matching canvas #e5e5e5 */}
          <div className="pointer-events-none absolute inset-y-0 left-0 w-[220px] bg-gradient-to-r from-[#e5e5e5] to-transparent" />
          <div className="pointer-events-none absolute inset-y-0 right-0 w-[220px] bg-gradient-to-l from-[#e5e5e5] to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[90px] bg-gradient-to-b from-[#e5e5e5] to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[90px] bg-gradient-to-t from-[#e5e5e5] to-transparent" />

          {/* Exact Figma 1px black leader lines connecting tags to pins */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0">
            {/* Leader 1 */}
            <div className="absolute left-[284px] top-[182px] h-px w-[10px] bg-black" />
            <div className="absolute left-[294px] top-[182px] h-[78px] w-px bg-black" />
            <div className="absolute left-[294px] top-[260px] h-px w-[140px] bg-black" />
            {/* Leader 2 */}
            <div className="absolute left-[284px] top-[348px] h-px w-[10px] bg-black" />
            <div className="absolute left-[294px] top-[348px] h-[87px] w-px bg-black" />
            <div className="absolute left-[294px] top-[435px] h-px w-[40px] bg-black" />
            {/* Leader 3 */}
            <div className="absolute left-[284px] top-[514px] h-px w-[10px] bg-black" />
            <div className="absolute left-[294px] top-[514px] h-[63px] w-px bg-black" />
            <div className="absolute left-[294px] top-[577px] h-px w-[240px] bg-black" />
            <div className="absolute left-[534px] top-[419px] h-[158px] w-px bg-black" />
            {/* Leader 4 */}
            <div className="absolute left-[651px] top-[175px] h-px w-[233px] bg-black" />
            <div className="absolute left-[651px] top-[175px] h-[27px] w-px bg-black" />
            {/* Leader 5 */}
            <div className="absolute left-[784px] top-[319px] h-px w-[100px] bg-black" />
            {/* Leader 6 */}
            <div className="absolute left-[687px] top-[460px] h-px w-[197px] bg-black" />
          </div>

          {products.map((item) => (
            <HeroPinMarker
              key={`pin-desktop-${item.pin}`}
              pin={item.pin}
              title={item.title}
              isHighlighted={activePin === item.pin}
              onSelect={(pin) =>
                setActivePin((prev) => (prev === pin ? null : pin))
              }
              sizeClassName="size-[24px] text-[16px] leading-[24px]"
              style={{
                left: item.pinDesktop.leftCalc,
                top: item.pinDesktop.topCalc,
              }}
            />
          ))}

          {products.map((item) => (
            <div
              key={`tag-desktop-${item.pin}`}
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={{
                left:
                  item.side === "left"
                    ? "calc(50% - 430px)"
                    : "calc(50% + 430px)",
                top: item.tagDesktopTopCalc,
              }}
            >
              <HeroProductTagCard
                item={item}
                isHighlighted={activePin === item.pin}
                onHover={setActivePin}
                onAdd={handleQuickAdd}
              />
            </div>
          ))}
        </div>

        {/* Tablet (641px - 1139px) & Mobile (<640px) pinned hero + horizontal tag scroll */}
        <div className="flex w-full flex-col items-start min-[1140px]:hidden">
          <div className="relative h-[270px] w-full overflow-hidden bg-[#e5e5e5] sm:h-[397px]">
            <div className="absolute left-[calc(50%+2.5px)] top-[calc(50%-8.5px)] h-[293px] w-[525px] -translate-x-1/2 -translate-y-1/2 sm:left-[calc(50%+4px)] sm:top-[calc(50%-14px)] sm:h-[483px] sm:w-[865px]">
              <Image
                src="/images/home/hero-group.webp"
                alt="Six Halden Health supplement bottles and pouches on studio pedestals"
                fill
                priority
                unoptimized
                className="pointer-events-none object-cover"
                loading="eager"
              />
            </div>

            <div className="pointer-events-none absolute inset-y-0 left-0 w-[56px] bg-gradient-to-r from-[#e5e5e5] to-transparent sm:w-[80px]" />
            <div className="pointer-events-none absolute inset-y-0 right-0 w-[56px] bg-gradient-to-l from-[#e5e5e5] to-transparent sm:w-[80px]" />
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[36px] bg-gradient-to-b from-[#e5e5e5] to-transparent sm:h-[48px]" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[36px] bg-gradient-to-t from-[#e5e5e5] to-transparent sm:h-[48px]" />

            {products.map((item) => (
              <React.Fragment key={`pin-touch-${item.pin}`}>
                <HeroPinMarker
                  pin={item.pin}
                  title={item.title}
                  isHighlighted={activePin === item.pin}
                  onSelect={(pin) =>
                    setActivePin((prev) => (prev === pin ? null : pin))
                  }
                  sizeClassName="flex size-[18px] text-[12px] leading-[16px] sm:hidden"
                  style={{
                    left: item.pinMobile.leftCalc,
                    top: item.pinMobile.topCalc,
                  }}
                />
                <HeroPinMarker
                  pin={item.pin}
                  title={item.title}
                  isHighlighted={activePin === item.pin}
                  onSelect={(pin) =>
                    setActivePin((prev) => (prev === pin ? null : pin))
                  }
                  sizeClassName="hidden size-[24px] text-[16px] leading-[24px] sm:flex"
                  style={{
                    left: item.pinTablet.leftCalc,
                    top: item.pinTablet.topCalc,
                  }}
                />
              </React.Fragment>
            ))}
          </div>

          <div className="flex w-full items-start gap-[8px] overflow-x-auto px-[16px] pb-[16px] sm:px-[32px]">
            {products.map((item) => (
              <HeroProductTagCard
                key={`tag-touch-${item.pin}`}
                item={item}
                compact
                isHighlighted={activePin === item.pin}
                onHover={setActivePin}
                onAdd={handleQuickAdd}
              />
            ))}
          </div>
        </div>

        {/* Hero headline, subline, and primary/secondary CTAs */}
        <div className="flex w-full flex-col items-center gap-[14px] px-[16px] pb-[60px] sm:px-[32px] min-[1140px]:gap-[16px] min-[1140px]:px-0">
          <h1 className="w-full max-w-[328px] text-center font-manrope text-[42px] font-bold leading-[50px] tracking-[-0.96px] text-black sm:max-w-[560px] sm:text-[60px] sm:leading-[66px] sm:tracking-[-1.44px] min-[1140px]:max-w-[648px]">
            Supplements that show their working.
          </h1>
          <p className="w-full max-w-[300px] text-center font-manrope text-[14px] font-normal leading-[20px] text-[#404040] sm:max-w-[480px] sm:text-[16px] sm:leading-[24px] min-[1140px]:max-w-[520px]">
            Every product shows its dose, its evidence grade and where it falls
            short. Start wherever you are.
          </p>

          <div className="flex w-full max-w-[328px] flex-col items-stretch gap-[8px] sm:w-auto sm:max-w-none sm:flex-row sm:items-start">
            <Link
              href="/quiz"
              className="inline-flex h-[48px] items-center justify-center gap-[8px] bg-black px-[24px] py-[14px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#404040] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:h-[54px] sm:text-[16px] sm:leading-[24px]"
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
              className="inline-flex h-[50px] items-center justify-center border border-[#d6d6d6] bg-white px-[24px] py-[14px] font-manrope text-[14px] font-bold leading-[20px] text-black transition-colors hover:border-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:h-[54px] sm:text-[16px] sm:leading-[24px]"
            >
              Just browsing
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}
