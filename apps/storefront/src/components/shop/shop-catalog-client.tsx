"use client"

import * as React from "react"
import Image from "next/image"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { ProductCatalogCard } from "@/components/shop/product-catalog-card"
import { cn } from "@/lib/cn"
import { HEALTH_GOALS } from "@/lib/goals"
import {
  DIET_OPTIONS,
  EMPTY_SHOP_FILTERS,
  FORMAT_OPTIONS,
  GRADE_OPTIONS,
  PRICE_BAND_OPTIONS,
  SORT_OPTIONS,
  countActiveShopFilters,
  filterAndSortShopProducts,
  parseShopSearchParams,
  serializeShopSearchParams,
  type ShopDietTag,
  type ShopFiltersState,
  type ShopFormatCategory,
  type ShopPriceBand,
  type ShopProductItem,
  type ShopSortOption,
} from "@/lib/shop-catalog"

type ActiveChip = {
  id: string
  label: string
  onRemove: () => void
}

/**
 * Custom square 16x16 checkbox row matching Figma's sharp rectangular filter checkboxes.
 */
function FilterCheckboxRow({
  checked,
  label,
  colorHex,
  compact = false,
  onToggle,
}: {
  checked: boolean
  label: string
  colorHex?: string
  compact?: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={onToggle}
      className="flex w-full items-center gap-[10px] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
    >
      <span
        aria-hidden="true"
        className={cn(
          "flex size-[16px] shrink-0 items-center justify-center border border-black transition-colors",
          checked ? "bg-black" : "bg-white"
        )}
      >
        {checked && (
          <span className="size-[6px] bg-white" />
        )}
      </span>
      {colorHex && (
        <span
          aria-hidden="true"
          className="size-[8px] shrink-0"
          style={{ backgroundColor: colorHex }}
        />
      )}
      <span
        className={cn(
          "font-manrope font-normal text-black",
          compact
            ? "text-[14px] leading-[20px] sm:text-[16px] sm:leading-[24px]"
            : "text-[16px] leading-[24px]"
        )}
      >
        {label}
      </span>
    </button>
  )
}

/**
 * Reusable filter facet groups shared between the Desktop 260px sidebar and the
 * Tablet (2-column) / Mobile (1-column) filter sheet overlay.
 */
function FilterGroupsContent({
  filters,
  onChange,
  variant,
}: {
  filters: ShopFiltersState
  onChange: React.Dispatch<React.SetStateAction<ShopFiltersState>>
  variant: "desktop" | "sheet"
}) {
  const isSheet = variant === "sheet"

  /**
   * Toggles an array value inside a given ShopFiltersState key immutably.
   */
  function toggleArrayValue<K extends "goals" | "grades" | "formats" | "diets" | "prices">(
    key: K,
    value: ShopFiltersState[K][number]
  ) {
    onChange((prev) => {
      const current = prev[key] as Array<ShopFiltersState[K][number]>
      const exists = current.includes(value)
      return {
        ...prev,
        [key]: exists
          ? current.filter((entry) => entry !== value)
          : [...current, value],
      }
    })
  }

  return (
    <div
      className={cn(
        "flex w-full flex-col",
        isSheet && "sm:grid sm:grid-cols-2 sm:gap-x-[32px]"
      )}
    >
      {/* GOAL */}
      <div className="flex w-full flex-col gap-[10px] border-t border-black py-[16px]">
        <p
          className={cn(
            "font-geistMono font-medium uppercase text-black",
            isSheet
              ? "text-[12px] leading-[20px] sm:text-[16px] sm:leading-[24px]"
              : "text-[16px] leading-[24px]"
          )}
        >
          GOAL
        </p>
        {HEALTH_GOALS.map((goal) => (
          <FilterCheckboxRow
            key={goal.slug}
            checked={filters.goals.includes(goal.slug)}
            label={goal.label}
            colorHex={goal.colorHex}
            compact={isSheet}
            onToggle={() => toggleArrayValue("goals", goal.slug)}
          />
        ))}
      </div>

      {/* EVIDENCE GRADE */}
      <div className="flex w-full flex-col gap-[10px] border-t border-black py-[16px]">
        <p
          className={cn(
            "font-geistMono font-medium uppercase text-black",
            isSheet
              ? "text-[12px] leading-[20px] sm:text-[16px] sm:leading-[24px]"
              : "text-[16px] leading-[24px]"
          )}
        >
          EVIDENCE GRADE
        </p>
        <div className="flex flex-wrap gap-[8px]">
          {GRADE_OPTIONS.map((grade) => {
            const active = filters.grades.includes(grade)
            return (
              <button
                key={grade}
                type="button"
                aria-pressed={active}
                onClick={() => toggleArrayValue("grades", grade)}
                className={cn(
                  "border border-black px-[16px] py-[8px] font-manrope font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus",
                  isSheet
                    ? "text-[14px] leading-[20px] sm:text-[16px] sm:leading-[24px]"
                    : "text-[16px] leading-[24px]",
                  active ? "bg-black text-white" : "bg-white text-black hover:bg-[#f5f5f5]"
                )}
              >
                {grade}
              </button>
            )
          })}
        </div>
      </div>

      {/* FORMAT */}
      <div className="flex w-full flex-col gap-[10px] border-t border-black py-[16px]">
        <p
          className={cn(
            "font-geistMono font-medium uppercase text-black",
            isSheet
              ? "text-[12px] leading-[20px] sm:text-[16px] sm:leading-[24px]"
              : "text-[16px] leading-[24px]"
          )}
        >
          FORMAT
        </p>
        {FORMAT_OPTIONS.map((opt) => (
          <FilterCheckboxRow
            key={opt.value}
            checked={filters.formats.includes(opt.value)}
            label={opt.label}
            compact={isSheet}
            onToggle={() => toggleArrayValue("formats", opt.value)}
          />
        ))}
      </div>

      {/* DIET */}
      <div className="flex w-full flex-col gap-[10px] border-t border-black py-[16px]">
        <p
          className={cn(
            "font-geistMono font-medium uppercase text-black",
            isSheet
              ? "text-[12px] leading-[20px] sm:text-[16px] sm:leading-[24px]"
              : "text-[16px] leading-[24px]"
          )}
        >
          DIET
        </p>
        {DIET_OPTIONS.map((opt) => (
          <FilterCheckboxRow
            key={opt.value}
            checked={filters.diets.includes(opt.value)}
            label={opt.label}
            compact={isSheet}
            onToggle={() => toggleArrayValue("diets", opt.value)}
          />
        ))}
      </div>

      {/* PRICE */}
      <div className="flex w-full flex-col gap-[10px] border-t border-black py-[16px]">
        <p
          className={cn(
            "font-geistMono font-medium uppercase text-black",
            isSheet
              ? "text-[12px] leading-[20px] sm:text-[16px] sm:leading-[24px]"
              : "text-[16px] leading-[24px]"
          )}
        >
          PRICE
        </p>
        {PRICE_BAND_OPTIONS.map((opt) => (
          <FilterCheckboxRow
            key={opt.value}
            checked={filters.prices.includes(opt.value)}
            label={opt.label}
            compact={isSheet}
            onToggle={() => toggleArrayValue("prices", opt.value)}
          />
        ))}
      </div>

      {/* AVAILABILITY */}
      <div className="flex w-full flex-col gap-[10px] border-t border-black py-[16px]">
        <p
          className={cn(
            "font-geistMono font-medium uppercase text-black",
            isSheet
              ? "text-[12px] leading-[20px] sm:text-[16px] sm:leading-[24px]"
              : "text-[16px] leading-[24px]"
          )}
        >
          AVAILABILITY
        </p>
        <FilterCheckboxRow
          checked={filters.inStockOnly}
          label="In stock"
          compact={isSheet}
          onToggle={() =>
            onChange((prev) => ({
              ...prev,
              inStockOnly: !prev.inStockOnly,
            }))
          }
        />
      </div>
    </div>
  )
}

/**
 * Embedded black Quiz prompt tile placed inline inside the Shop All product grid
 * (slot 5 after the first 4 products), matching Desktop/Tablet cell and Mobile 2-col span.
 */
function QuizPromptTile() {
  return (
    <div className="col-span-2 flex flex-col justify-center gap-[16px] bg-black p-[16px] sm:col-span-1 sm:px-[24px] sm:py-[60px]">
      <div className="flex flex-col gap-[12px]">
        <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-white lg:text-[16px] lg:leading-[24px]">
          3 MINUTES
        </p>
        <p className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-white lg:text-[42px] lg:leading-[50px] lg:tracking-[-0.64px]">
          Not sure what to pick?
        </p>
        <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#d6d6d6] lg:text-[16px] lg:leading-[24px]">
          The 3-minute quiz builds a plan and explains every product.
        </p>
      </div>

      <Link
        href="/quiz"
        className="inline-flex w-full items-center justify-center border border-[#d6d6d6] bg-white px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-black transition-colors hover:bg-[#f5f5f5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
      >
        Find my plan
      </Link>
    </div>
  )
}

/**
 * Interactive Shop All view implementing Figma 1023:2665 with URL-synced sidebar filters,
 * responsive Tablet/Mobile filter sheet, active removable chips, sort menu, Quiz prompt tile,
 * and instant Quick Add to Side Cart.
 */
export function ShopCatalogClient({
  initialProducts,
}: {
  initialProducts: ShopProductItem[]
}) {
  const searchParams = useSearchParams()
  const resultsRef = React.useRef<HTMLDivElement>(null)

  const initialParsed = React.useMemo(
    () => parseShopSearchParams(searchParams),
    // Read once on mount/SSR hydration; user actions keep URL updated below
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  )

  const [filters, setFilters] = React.useState<ShopFiltersState>(
    initialParsed.filters
  )
  const [sort, setSort] = React.useState<ShopSortOption>(initialParsed.sort)
  const [sheetOpen, setSheetOpen] = React.useState(false)

  // Keep browser URL query string synchronized without triggering full route navigation
  React.useEffect(() => {
    const nextQuery = serializeShopSearchParams(filters, sort)
    const nextUrl = nextQuery ? `/shop?${nextQuery}` : "/shop"
    if (
      typeof window !== "undefined" &&
      window.location.pathname === "/shop" &&
      `${window.location.pathname}${window.location.search}` !== nextUrl
    ) {
      window.history.replaceState(null, "", nextUrl)
    }
  }, [filters, sort])

  const filteredProducts = React.useMemo(
    () => filterAndSortShopProducts(initialProducts, filters, sort),
    [initialProducts, filters, sort]
  )

  const activeCount = countActiveShopFilters(filters)

  const activeChips: ActiveChip[] = React.useMemo(() => {
    const chips: ActiveChip[] = []
    for (const goalSlug of filters.goals) {
      const label =
        HEALTH_GOALS.find((g) => g.slug === goalSlug)?.label.toUpperCase() ??
        goalSlug.toUpperCase()
      chips.push({
        id: `goal-${goalSlug}`,
        label,
        onRemove: () =>
          setFilters((p) => ({
            ...p,
            goals: p.goals.filter((g) => g !== goalSlug),
          })),
      })
    }
    for (const grade of filters.grades) {
      chips.push({
        id: `grade-${grade}`,
        label: `GRADE ${grade}`,
        onRemove: () =>
          setFilters((p) => ({
            ...p,
            grades: p.grades.filter((g) => g !== grade),
          })),
      })
    }
    for (const fmt of filters.formats) {
      const label =
        FORMAT_OPTIONS.find((f) => f.value === fmt)?.label.toUpperCase() ??
        fmt.toUpperCase()
      chips.push({
        id: `format-${fmt}`,
        label,
        onRemove: () =>
          setFilters((p) => ({
            ...p,
            formats: p.formats.filter((f: ShopFormatCategory) => f !== fmt),
          })),
      })
    }
    for (const diet of filters.diets) {
      const label =
        DIET_OPTIONS.find((d) => d.value === diet)?.label.toUpperCase() ??
        diet.toUpperCase()
      chips.push({
        id: `diet-${diet}`,
        label,
        onRemove: () =>
          setFilters((p) => ({
            ...p,
            diets: p.diets.filter((d: ShopDietTag) => d !== diet),
          })),
      })
    }
    for (const price of filters.prices) {
      const label =
        PRICE_BAND_OPTIONS.find((b) => b.value === price)?.label.toUpperCase() ??
        price.toUpperCase()
      chips.push({
        id: `price-${price}`,
        label,
        onRemove: () =>
          setFilters((p) => ({
            ...p,
            prices: p.prices.filter((b: ShopPriceBand) => b !== price),
          })),
      })
    }
    if (filters.inStockOnly) {
      chips.push({
        id: "in-stock",
        label: "IN STOCK",
        onRemove: () =>
          setFilters((p) => ({
            ...p,
            inStockOnly: false,
          })),
      })
    }
    return chips
  }, [filters])

  const quizInsertIndex = Math.min(4, filteredProducts.length)

  return (
    <main className="mx-auto w-full max-w-[1200px] px-[16px] pb-[64px] pt-[24px] sm:px-[32px] sm:pb-[80px] sm:pt-[32px] lg:px-[60px] lg:pb-[100px] lg:pt-[48px]">
      {/* Page Title & Desktop Sort Row */}
      <div className="flex items-end justify-between gap-[24px]">
        <div className="flex flex-col gap-[8px]">
          <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] sm:text-[16px] sm:leading-[24px]">
            SHOP
          </p>
          <div className="flex flex-wrap items-baseline gap-x-[16px] gap-y-[4px]">
            <h1 className="font-manrope text-[42px] font-bold leading-[50px] tracking-[-0.96px] text-black sm:text-[60px] sm:leading-[66px] sm:tracking-[-1.44px]">
              All products
            </h1>
            <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] whitespace-nowrap sm:text-[16px] sm:leading-[24px]">
              {`${initialProducts.length} PRODUCTS`}
            </p>
          </div>
        </div>

        {/* Desktop Sort Dropdown */}
        <div className="relative hidden w-[259px] shrink-0 lg:block">
          <label htmlFor="shop-sort-desktop" className="sr-only">
            Sort products
          </label>
          <select
            id="shop-sort-desktop"
            value={sort}
            onChange={(e) => setSort(e.target.value as ShopSortOption)}
            className="h-[50px] w-full appearance-none border border-black bg-white pl-[16px] pr-[36px] font-manrope text-[16px] font-normal leading-[24px] text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.desktopLabel}
              </option>
            ))}
          </select>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-[16px] top-1/2 -translate-y-1/2 text-[14px] text-black"
          >
            ▾
          </span>
        </div>
      </div>

      {/* Tablet & Mobile Filter + Sort Toolbar */}
      <div className="mt-[20px] flex w-full items-center gap-[8px] lg:hidden">
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          className="flex h-[44px] flex-1 items-center justify-center bg-black px-[16px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#404040] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:h-[48px] sm:text-[16px] sm:leading-[24px]"
        >
          {activeCount > 0 ? `Filter (${activeCount})` : "Filter"}
        </button>

        <div className="relative flex-1">
          <label htmlFor="shop-sort-mobile" className="sr-only">
            Sort products
          </label>
          <select
            id="shop-sort-mobile"
            value={sort}
            onChange={(e) => setSort(e.target.value as ShopSortOption)}
            className="h-[44px] w-full appearance-none border border-black bg-white pl-[14px] pr-[32px] font-manrope text-[14px] font-normal leading-[20px] text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:h-[48px] sm:px-[16px] sm:pr-[36px] sm:text-[16px] sm:leading-[24px]"
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.mobileLabel}
              </option>
            ))}
          </select>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-[14px] top-1/2 -translate-y-1/2 text-[12px] text-black"
          >
            ▾
          </span>
        </div>
      </div>

      {/* Main Content Layout: 260px Sidebar on Desktop + Results Grid */}
      <div className="mt-[16px] flex flex-col gap-[40px] sm:mt-[24px] lg:mt-[40px] lg:flex-row lg:items-start">
        {/* Desktop Sidebar Filter Panel */}
        <aside
          aria-label="Product filters"
          className="hidden w-[260px] shrink-0 flex-col lg:flex"
        >
          <div className="flex items-baseline justify-between pb-[16px]">
            <p className="font-manrope text-[24px] font-semibold leading-[32px] tracking-[-0.24px] text-black">
              Filter
            </p>
            <button
              type="button"
              disabled={activeCount === 0}
              onClick={() => setFilters(EMPTY_SHOP_FILTERS)}
              className="font-geistMono text-[16px] font-normal uppercase leading-[24px] text-[#666] transition-colors hover:text-black disabled:cursor-default disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
            >
              CLEAR ALL
            </button>
          </div>

          <FilterGroupsContent
            filters={filters}
            onChange={setFilters}
            variant="desktop"
          />

          <button
            type="button"
            onClick={() =>
              resultsRef.current?.scrollIntoView({ behavior: "smooth" })
            }
            className="mt-[8px] flex h-[46px] w-full items-center justify-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#404040] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
          >
            <span>{`Show ${filteredProducts.length} products`}</span>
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
        </aside>

        {/* Results Column */}
        <div
          ref={resultsRef}
          className="flex min-w-0 flex-1 flex-col gap-[24px]"
        >
          {/* Active Filter Chips & Result Count */}
          <div className="flex flex-wrap items-center gap-[8px]">
            <p className="mr-auto font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] sm:text-[16px] sm:leading-[24px]">
              {activeChips.length > 0
                ? `${filteredProducts.length} RESULTS ·`
                : `${filteredProducts.length} RESULTS`}
            </p>
            {activeChips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={chip.onRemove}
                aria-label={`Remove filter ${chip.label}`}
                className="bg-[#f5f5f5] px-[8px] py-[4px] font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black transition-colors hover:bg-[#e5e5e5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:text-[16px] sm:leading-[24px]"
              >
                {`${chip.label} ×`}
              </button>
            ))}
          </div>

          {filteredProducts.length === 0 ? (
            <div className="flex flex-col items-start gap-[16px] border border-[#d6d6d6] bg-[#f5f5f5] p-[32px]">
              <p className="font-manrope text-[24px] font-semibold leading-[32px] text-black">
                No products match those filters
              </p>
              <p className="font-manrope text-[16px] leading-[24px] text-[#666]">
                Try clearing a grade, format, or price filter to see more Halden formulations.
              </p>
              <button
                type="button"
                onClick={() => setFilters(EMPTY_SHOP_FILTERS)}
                className="inline-flex h-[46px] items-center justify-center bg-black px-[24px] font-manrope text-[14px] font-bold text-white transition-colors hover:bg-[#404040]"
              >
                Clear all filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-x-[12px] gap-y-[24px] sm:gap-[32px] lg:grid-cols-3 lg:gap-x-[24px] lg:gap-y-[32px]">
              {filteredProducts.slice(0, quizInsertIndex).map((item) => (
                <ProductCatalogCard key={item.handle} product={item} />
              ))}
              <QuizPromptTile />
              {filteredProducts.slice(quizInsertIndex).map((item) => (
                <ProductCatalogCard key={item.handle} product={item} />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Tablet & Mobile Filter Sheet Overlay */}
      <DialogPrimitive.Root open={sheetOpen} onOpenChange={setSheetOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px]" />
          <DialogPrimitive.Content
            className="fixed inset-y-0 left-0 z-50 flex w-full max-w-[641px] flex-col bg-white shadow-2xl focus:outline-none"
          >
            <div className="flex shrink-0 items-center justify-between px-[16px] py-[20px] sm:px-[32px] sm:py-[24px]">
              <DialogPrimitive.Title className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black sm:text-[24px] sm:leading-[32px] sm:tracking-[-0.24px]">
                Filter
              </DialogPrimitive.Title>
              <DialogPrimitive.Description className="sr-only">
                Filter Halden Health supplements by goal, evidence grade, format, diet, price, and stock availability.
              </DialogPrimitive.Description>
              <DialogPrimitive.Close className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black hover:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:text-[16px] sm:leading-[24px]">
                CLOSE ×
              </DialogPrimitive.Close>
            </div>

            <div className="flex-1 overflow-y-auto px-[16px] pb-[24px] pt-[8px] sm:px-[32px]">
              <FilterGroupsContent
                filters={filters}
                onChange={setFilters}
                variant="sheet"
              />
            </div>

            <div className="flex shrink-0 items-center gap-[8px] border-t border-black bg-white px-[16px] py-[17px] sm:px-[32px] sm:py-[20px]">
              <button
                type="button"
                onClick={() => setFilters(EMPTY_SHOP_FILTERS)}
                className="flex items-center justify-center border border-black bg-white px-[16px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-black transition-colors hover:bg-[#f5f5f5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:text-[16px] sm:leading-[24px]"
              >
                Clear all
              </button>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                className="flex flex-1 items-center justify-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#404040] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:text-[16px] sm:leading-[24px]"
              >
                <span>{`Show ${filteredProducts.length} products`}</span>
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
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </main>
  )
}
