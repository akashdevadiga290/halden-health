"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useCart } from "@/components/cart/cart-provider"
import { cn } from "@/lib/cn"
import {
  buildAllCompareGoalDatasets,
  type CompareGoalDataset,
  type CompareProductEntry,
} from "@/lib/compare-catalog"
import { HEALTH_GOALS } from "@/lib/goals"
import type { ShopProductItem } from "@/lib/shop-catalog"

type CompareSpecRowKey =
  | "ingredients"
  | "grade"
  | "format"
  | "whenToTake"
  | "diet"
  | "doctorNotice"
  | "pricePerDay"
  | "pricePerMonth"

const COMPARE_SPEC_ROWS: Array<{
  key: CompareSpecRowKey
  label: string
}> = [
  { key: "ingredients", label: "INGREDIENTS AND DOSE" },
  { key: "grade", label: "EVIDENCE GRADE" },
  { key: "format", label: "FORMAT" },
  { key: "whenToTake", label: "WHEN TO TAKE" },
  { key: "diet", label: "DIET" },
  { key: "doctorNotice", label: "ASK YOUR DOCTOR FIRST IF" },
  { key: "pricePerDay", label: "PRICE PER DAY" },
  { key: "pricePerMonth", label: "PRICE A MONTH" },
]

/**
 * Formats a numeric USD amount cleanly to 2 decimal places for compare table cells.
 */
function formatCompareUsd(amount: number): string {
  return `$${amount.toFixed(2)}`
}

/**
 * Renders the cell value for a given comparison specification row and product entry.
 */
function renderCompareSpecCell(
  rowKey: CompareSpecRowKey,
  product: CompareProductEntry
): React.ReactNode {
  switch (rowKey) {
    case "ingredients":
      return (
        <div className="flex flex-col font-manrope text-[14px] font-normal leading-[20px] text-black md:text-[16px] md:leading-[24px]">
          {product.ingredientsAndDoses.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      )
    case "grade":
      return (
        <span className="inline-flex bg-[#666] px-[8px] py-[4px] font-geistMono text-[12px] font-normal uppercase leading-[16px] text-white md:text-[16px] md:leading-[24px]">
          {`GRADE ${product.grade}`}
        </span>
      )
    case "format":
      return (
        <p className="font-manrope text-[14px] font-normal leading-[20px] text-black md:text-[16px] md:leading-[24px]">
          {product.formatDetail}
        </p>
      )
    case "whenToTake":
      return (
        <p className="font-manrope text-[14px] font-normal leading-[20px] text-black md:text-[16px] md:leading-[24px]">
          {product.whenToTake}
        </p>
      )
    case "diet":
      return (
        <p className="font-manrope text-[14px] font-normal leading-[20px] text-black md:text-[16px] md:leading-[24px]">
          {product.dietSummary}
        </p>
      )
    case "doctorNotice":
      return (
        <p className="font-manrope text-[14px] font-normal leading-[20px] text-black md:text-[16px] md:leading-[24px]">
          {product.doctorNotice}
        </p>
      )
    case "pricePerDay":
      return (
        <p className="font-manrope text-[16px] font-normal leading-[24px] text-black md:text-[20px] md:leading-[28px]">
          {formatCompareUsd(product.dailyCostUsd)}
        </p>
      )
    case "pricePerMonth":
      return (
        <div className="flex flex-col font-manrope text-[14px] font-normal leading-[20px] text-black md:text-[16px] md:leading-[24px]">
          <p>{`${formatCompareUsd(product.subscribedUsd)} subscribed`}</p>
          <p>{`${formatCompareUsd(product.oneTimeUsd)} one-time`}</p>
        </div>
      )
  }
}

/**
 * Reusable Quick Add button for a product column in the Compare table.
 */
function CompareQuickAddButton({
  product,
  isAdding,
  onQuickAdd,
}: {
  product: CompareProductEntry
  isAdding: boolean
  onQuickAdd: (product: CompareProductEntry) => Promise<void>
}) {
  return (
    <button
      type="button"
      disabled={!product.inStock || isAdding}
      onClick={() => void onQuickAdd(product)}
      aria-label={`Quick add ${product.title}`}
      className={cn(
        "inline-flex w-full items-center justify-center gap-[8px] border border-black bg-black px-[16px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#1a1a1a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus disabled:cursor-not-allowed disabled:opacity-60",
        "xl:px-[24px]"
      )}
    >
      <span>{isAdding ? "Adding..." : "Quick add"}</span>
      <img
        src="/images/icons/arrow-white.svg"
        alt=""
        aria-hidden="true"
        className="size-[18px]"
        loading="eager"
      />
    </button>
  )
}

/**
 * Side-by-side product comparison view matching Figma Desktop 1200, Tablet 641,
 * and Mobile 360 designs with a compact switcher to compare any of the 8 health goals.
 */
export function ComparePageClient({
  initialDataset,
  catalog,
}: {
  initialDataset: CompareGoalDataset
  catalog: ShopProductItem[]
}) {
  const router = useRouter()
  const { addItem, openSideCart } = useCart()

  const datasetsByGoal = React.useMemo(() => {
    const built = buildAllCompareGoalDatasets(catalog)
    built[initialDataset.goal.slug] = initialDataset
    return built
  }, [catalog, initialDataset])

  const [activeGoalSlug, setActiveGoalSlug] = React.useState<string>(
    initialDataset.goal.slug
  )
  const [addingHandle, setAddingHandle] = React.useState<string | null>(null)

  const activeDataset =
    datasetsByGoal[activeGoalSlug] ?? datasetsByGoal.sleep ?? initialDataset
  const { goal, products } = activeDataset
  const goalLower = goal.label.toLowerCase()

  /**
   * Switches the active comparison goal immediately and syncs the URL query string.
   */
  const handleSelectGoal = (nextSlug: string) => {
    setActiveGoalSlug(nextSlug)
    router.replace(`/compare?goal=${encodeURIComponent(nextSlug)}`, {
      scroll: false,
    })
  }

  /**
   * Adds the selected product as a monthly subscription item and opens the slide-out cart.
   */
  const handleQuickAdd = async (product: CompareProductEntry) => {
    setAddingHandle(product.handle)
    try {
      await addItem(
        {
          productId: product.id,
          variantId: product.variantId,
          handle: product.handle,
          title: product.title,
          subtitle: `${product.doseSummary} · Grade ${product.grade}`,
          goal: product.goalLabel,
          thumbnail: product.thumbnail,
          unitPriceUsd: product.oneTimeUsd,
        },
        {
          purchaseType: "subscription",
          quantity: 1,
          cadenceDays: 30,
        }
      )
      openSideCart()
    } finally {
      setAddingHandle(null)
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1440px] bg-white">
      <div className="flex flex-col gap-[32px] pb-[72px] pt-[121px] md:pb-[96px] xl:gap-[48px] xl:pb-[120px] xl:pt-[140px]">
        {/* Header & Compact Goal Switcher */}
        <header className="flex flex-col gap-[12px] px-[16px] md:px-[32px] xl:px-[60px]">
          <Link
            href={`/goals/${encodeURIComponent(goal.slug)}`}
            className="inline-flex w-fit items-center font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus md:text-[16px] md:leading-[24px]"
          >
            {`← BACK TO ${goal.label.toUpperCase()}`}
          </Link>
          <h1 className="font-manrope text-[42px] font-bold leading-[50px] tracking-[-0.96px] text-black md:text-[60px] md:leading-[66px] md:tracking-[-1.44px]">
            {`Compare ${goalLower} products`}
          </h1>
          <p className="font-manrope text-[16px] font-normal leading-[24px] text-[#666] md:text-[20px] md:leading-[28px]">
            {`All ${products.length} ${goalLower} products side by side: doses, evidence, format and price.`}
          </p>

          <nav
            aria-label="Compare by health goal"
            className="flex flex-wrap items-center gap-[8px] pt-[8px]"
          >
            {HEALTH_GOALS.map((item) => {
              const isSelected = item.slug === goal.slug
              return (
                <button
                  key={item.slug}
                  type="button"
                  onClick={() => handleSelectGoal(item.slug)}
                  aria-pressed={isSelected}
                  className={cn(
                    "inline-flex items-center gap-[6px] border px-[12px] py-[6px] font-geistMono text-[12px] font-normal uppercase leading-[16px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus md:text-[14px] md:leading-[20px]",
                    isSelected
                      ? "border-black bg-black text-white"
                      : "border-[#d6d6d6] bg-white text-black hover:border-black"
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="size-[8px] shrink-0"
                    style={{ backgroundColor: item.colorHex }}
                  />
                  <span>{item.label}</span>
                </button>
              )
            })}
          </nav>
        </header>

        {/* Desktop Side-by-Side Comparison Matrix (xl+) */}
        <section
          aria-label="Product comparison table"
          className="hidden flex-col px-[60px] xl:flex"
        >
          {/* Product Cards Header Row */}
          <div className="flex items-start gap-[24px] pb-[24px]">
            <div className="w-[200px] shrink-0">
              <p className="font-geistMono text-[16px] font-normal uppercase leading-[24px] text-[#666]">
                {`${products.length} PRODUCTS`}
              </p>
            </div>
            {products.map((product) => (
              <div
                key={product.handle}
                className="flex min-w-0 flex-1 flex-col gap-[12px]"
              >
                <Link
                  href={`/products/${encodeURIComponent(product.handle)}`}
                  className="group relative block h-[152px] w-full overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
                  style={{ backgroundColor: goal.lighterHex }}
                >
                  {product.thumbnail ? (
                    <img
                      src={product.thumbnail}
                      alt={product.title}
                      className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      loading="eager"
                    />
                  ) : (
                    <span className="flex size-full items-center justify-center font-geistMono text-[14px] uppercase text-black">
                      IMAGE TO COME
                    </span>
                  )}
                </Link>
                <Link
                  href={`/products/${encodeURIComponent(product.handle)}`}
                  className="font-manrope text-[16px] font-bold leading-[24px] text-black underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
                >
                  {product.title}
                </Link>
                <p className="font-manrope text-[16px] font-normal leading-[24px] text-[#666]">
                  {`${formatCompareUsd(product.dailyCostUsd)} a day`}
                </p>
              </div>
            ))}
          </div>

          {/* Specification Comparison Rows */}
          {COMPARE_SPEC_ROWS.map((row) => (
            <div
              key={row.key}
              className="flex items-start gap-[24px] border-t border-[#d6d6d6] py-[18px]"
            >
              <p className="w-[200px] shrink-0 font-geistMono text-[16px] font-normal uppercase leading-[24px] text-black">
                {row.label}
              </p>
              {products.map((product) => (
                <div
                  key={`${row.key}-${product.handle}`}
                  className="flex min-w-0 flex-1 flex-col items-start"
                >
                  {renderCompareSpecCell(row.key, product)}
                </div>
              ))}
            </div>
          ))}

          {/* Action Row */}
          <div className="flex items-start gap-[24px] border-t border-[#d6d6d6] pt-[24px]">
            <div aria-hidden="true" className="h-[10px] w-[200px] shrink-0" />
            {products.map((product) => (
              <div
                key={`action-${product.handle}`}
                className="flex min-w-0 flex-1 flex-col items-start"
              >
                <CompareQuickAddButton
                  product={product}
                  isAdding={addingHandle === product.handle}
                  onQuickAdd={handleQuickAdd}
                />
              </div>
            ))}
          </div>
        </section>

        {/* Tablet & Mobile Horizontal Swipe Comparison Table (<xl) */}
        <section
          aria-label="Swipeable product comparison table"
          className="flex flex-col gap-[16px] pl-[16px] md:pl-[32px] xl:hidden"
        >
          <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] md:text-[16px] md:leading-[24px]">
            {`SWIPE TO SEE ALL ${products.length} →`}
          </p>

          <div className="w-full overflow-x-auto pr-[16px] md:pr-[32px]">
            <div className="inline-flex min-w-max flex-col">
              {/* Product Cards Row */}
              <div className="flex items-start gap-[16px] pb-[24px]">
                {products.map((product) => (
                  <div
                    key={product.handle}
                    className="flex w-[156px] shrink-0 flex-col gap-[12px] md:w-[200px]"
                  >
                    <Link
                      href={`/products/${encodeURIComponent(product.handle)}`}
                      className="relative block size-[156px] overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus md:size-[200px]"
                      style={{ backgroundColor: goal.lighterHex }}
                    >
                      {product.thumbnail ? (
                        <img
                          src={product.thumbnail}
                          alt={product.title}
                          className="size-full object-cover"
                          loading="eager"
                        />
                      ) : (
                        <span className="flex size-full items-center justify-center font-geistMono text-[12px] uppercase text-black md:text-[16px]">
                          IMAGE TO COME
                        </span>
                      )}
                    </Link>
                    <Link
                      href={`/products/${encodeURIComponent(product.handle)}`}
                      className="font-manrope text-[14px] font-bold leading-[20px] text-black underline-offset-4 hover:underline md:text-[16px] md:leading-[24px]"
                    >
                      {product.title}
                    </Link>
                    <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] md:text-[16px] md:leading-[24px]">
                      {`${formatCompareUsd(product.dailyCostUsd)} a day`}
                    </p>
                  </div>
                ))}
              </div>

              {/* Specification Rows */}
              {COMPARE_SPEC_ROWS.map((row) => (
                <div key={`mobile-${row.key}`} className="flex flex-col">
                  <div className="border-t border-[#d6d6d6] pb-[8px] pt-[16px]">
                    <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black md:text-[16px] md:leading-[24px]">
                      {row.label}
                    </p>
                  </div>
                  <div className="flex items-start gap-[16px] pb-[18px]">
                    {products.map((product) => (
                      <div
                        key={`mobile-${row.key}-${product.handle}`}
                        className="flex w-[156px] shrink-0 flex-col items-start md:w-[200px]"
                      >
                        {renderCompareSpecCell(row.key, product)}
                      </div>
                    ))}
                  </div>
                </div>
              ))}

              {/* Action Buttons Row */}
              <div className="flex items-start gap-[16px] border-t border-[#d6d6d6] pt-[24px]">
                {products.map((product) => (
                  <div
                    key={`mobile-action-${product.handle}`}
                    className="flex w-[156px] shrink-0 flex-col items-start md:w-[200px]"
                  >
                    <CompareQuickAddButton
                      product={product}
                      isAdding={addingHandle === product.handle}
                      onQuickAdd={handleQuickAdd}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Footer Disclaimer Note */}
        <footer className="px-[16px] md:px-[32px] xl:px-[60px]">
          <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] md:text-[16px] md:leading-[24px]">
            Grades rate the research behind each ingredient, not the product.
            Price per day is with subscription.
          </p>
        </footer>
      </div>
    </div>
  )
}
