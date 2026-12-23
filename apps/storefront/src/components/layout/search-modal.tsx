"use client"

import * as React from "react"
import Image from "next/image"
import Link from "next/link"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { CartThumb } from "@/components/cart/cart-primitives"
import { formatUsd, useCart } from "@/components/cart/cart-provider"
import { HEALTH_GOALS, resolveHealthGoal, type HealthGoal } from "@/lib/goals"
import {
  resolveFallbackThumbnail,
  runFallbackCatalogSearch,
} from "@/lib/home-catalog"
import { getBackendUrl } from "@/lib/medusa"

type SearchProductHit = {
  id: string
  handle: string
  title: string
  goal: string
  doseSummary: string
  grade: string
  priceUsd: number
  thumbnail: string | null
  variantId?: string
}

type SearchIngredientHit = {
  slug: string
  name: string
  productCount: number
}

type RawCatalogSearchResponse = {
  products?: {
    hits?: Array<{
      id?: string
      handle?: string
      title?: string
      goal_slugs?: string[]
      goals?: string[]
      lead_dose_summary?: string | null
      doses_summary?: string | null
      evidence_grade?: string | null
      min_price_usd?: number | null
      thumbnail?: string | null
      default_variant_id?: string | null
    }>
    estimated_total_hits?: number
  }
  ingredients?: {
    hits?: Array<{
      slug?: string
      name?: string
      product_count?: number
    }>
    estimated_total_hits?: number
  }
  goals?: {
    hits?: Array<{
      slug?: string
      name?: string
    }>
    estimated_total_hits?: number
  }
}

type SearchModalProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const RECENT_SEARCHES_KEY = "halden_recent_searches"
const DEFAULT_RECENT_SEARCHES = [
  "magnesium",
  "ashwagandha",
  "sleep",
  "vitamin d",
]

/**
 * Reads persisted recent searches safely from localStorage with Figma defaults.
 */
function readStoredRecentSearches(): string[] {
  if (typeof window === "undefined") {
    return DEFAULT_RECENT_SEARCHES
  }
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_KEY)
    if (!raw) {
      return DEFAULT_RECENT_SEARCHES
    }
    const parsed = JSON.parse(raw) as unknown
    if (Array.isArray(parsed)) {
      return parsed
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean)
        .slice(0, 6)
    }
  } catch {
    // Ignore storage read errors
  }
  return DEFAULT_RECENT_SEARCHES
}

/**
 * Renders the Figma Search/Goal tile linking directly to /goals/:slug.
 */
function SearchGoalTile({
  goal,
  variant = "grid",
  onNavigate,
}: {
  goal: HealthGoal
  variant?: "grid" | "sidebar"
  onNavigate: () => void
}) {
  return (
    <Link
      href={`/goals/${goal.slug}`}
      onClick={onNavigate}
      className={
        variant === "sidebar"
          ? "group flex w-full flex-col items-start gap-[8px] border border-[#d6d6d6] bg-white p-[16px] transition-colors hover:border-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
          : "group flex flex-col items-start gap-[8px] border border-[#d6d6d6] bg-white p-[12px] transition-colors hover:border-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:p-[16px]"
      }
    >
      <div className="flex w-full items-center gap-[8px]">
        <span
          aria-hidden="true"
          className="size-[10px] shrink-0"
          style={{ backgroundColor: goal.colorHex }}
        />
        <span className="min-w-0 flex-1 font-geistMono text-[12px] font-medium uppercase leading-[16px] text-black sm:text-[16px] sm:leading-[24px]">
          {goal.label}
        </span>
        <Image
          src="/images/search/goal-arrow.svg"
          alt=""
          width={14}
          height={14}
          unoptimized
          aria-hidden="true"
          className="size-[14px] shrink-0 transition-transform duration-150 group-hover:translate-x-0.5"
          loading="eager"
        />
      </div>
      <p className="w-full font-manrope text-[14px] font-normal leading-[20px] text-[#666] sm:text-[16px] sm:leading-[24px]">
        {goal.description}
      </p>
    </Link>
  )
}

/**
 * Figma Search Overlay modal supporting Default (recent searches + popular goals),
 * Live grouped Results (products with quick add, ingredients, goals), and No Results states
 * across desktop and mobile breakpoints.
 */
export function SearchModal({ open, onOpenChange }: SearchModalProps) {
  const { addItem } = useCart()
  const [query, setQuery] = React.useState("")
  const [recentSearches, setRecentSearches] = React.useState<string[]>(
    DEFAULT_RECENT_SEARCHES
  )
  const [productHits, setProductHits] = React.useState<SearchProductHit[]>([])
  const [ingredientHits, setIngredientHits] = React.useState<
    SearchIngredientHit[]
  >([])
  const [goalHits, setGoalHits] = React.useState<HealthGoal[]>([])
  const [productTotalCount, setProductTotalCount] = React.useState(0)
  const [ingredientTotalCount, setIngredientTotalCount] = React.useState(0)
  const [goalTotalCount, setGoalTotalCount] = React.useState(0)
  const [isSearching, setIsSearching] = React.useState(false)
  const [hasCompletedSearch, setHasCompletedSearch] = React.useState(false)

  React.useEffect(() => {
    if (!open) {
      return
    }
    const timer = window.setTimeout(() => {
      setRecentSearches(readStoredRecentSearches())
    }, 0)
    return () => window.clearTimeout(timer)
  }, [open])

  const handleQueryChange = React.useCallback((nextValue: string) => {
    setQuery(nextValue)
    if (!nextValue.trim()) {
      setProductHits([])
      setIngredientHits([])
      setGoalHits([])
      setProductTotalCount(0)
      setIngredientTotalCount(0)
      setGoalTotalCount(0)
      setIsSearching(false)
      setHasCompletedSearch(false)
    }
  }, [])

  const persistRecentSearch = React.useCallback((term: string) => {
    const cleaned = term.trim()
    if (!cleaned) {
      return
    }
    setRecentSearches((prev) => {
      const next = [
        cleaned,
        ...prev.filter((item) => item.toLowerCase() !== cleaned.toLowerCase()),
      ].slice(0, 6)
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next))
        } catch {
          // Ignore storage quota issues
        }
      }
      return next
    })
  }, [])

  const removeRecentSearch = React.useCallback((term: string) => {
    setRecentSearches((prev) => {
      const next = prev.filter(
        (item) => item.toLowerCase() !== term.toLowerCase()
      )
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next))
        } catch {
          // Ignore storage errors
        }
      }
      return next
    })
  }, [])

  const applyFallbackResults = React.useCallback((trimmed: string) => {
    const fallback = runFallbackCatalogSearch(trimmed)
    setProductHits(
      fallback.products.map((hit) => ({
        id: hit.id,
        handle: hit.handle,
        title: hit.title,
        goal: hit.goalSlug,
        doseSummary: hit.doseSummary,
        grade: hit.grade,
        priceUsd: hit.unitPriceUsd,
        thumbnail: hit.thumbnail,
      }))
    )
    setProductTotalCount(fallback.products.length)
    setIngredientHits(fallback.ingredients)
    setIngredientTotalCount(fallback.ingredients.length)
    setGoalHits(fallback.goals)
    setGoalTotalCount(fallback.goals.length)
    setHasCompletedSearch(true)
  }, [])

  React.useEffect(() => {
    if (!open) {
      return
    }
    const trimmed = query.trim()
    if (!trimmed) {
      return
    }

    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      const publishableKey = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY
      if (!publishableKey) {
        applyFallbackResults(trimmed)
        return
      }

      setIsSearching(true)
      try {
        const res = await fetch(
          `${getBackendUrl()}/store/catalog/search?q=${encodeURIComponent(trimmed)}&limit=6`,
          {
            headers: {
              "x-publishable-api-key": publishableKey,
            },
            signal: controller.signal,
          }
        )
        if (!res.ok) {
          applyFallbackResults(trimmed)
          return
        }

        const data = (await res.json()) as RawCatalogSearchResponse
        const rawProducts = data.products?.hits ?? []
        const rawIngredients = data.ingredients?.hits ?? []
        const rawGoals = data.goals?.hits ?? []

        setProductHits(
          rawProducts.map((hit) => {
            const handle = hit.handle ?? hit.id ?? "product"
            return {
              id: hit.id ?? handle,
              handle,
              title: hit.title ?? "Supplement",
              goal: hit.goal_slugs?.[0] ?? hit.goals?.[0] ?? "sleep",
              doseSummary:
                hit.lead_dose_summary ?? hit.doses_summary ?? "Clinical dose",
              grade: hit.evidence_grade ?? "B",
              priceUsd:
                typeof hit.min_price_usd === "number" ? hit.min_price_usd : 24,
              thumbnail: hit.thumbnail ?? resolveFallbackThumbnail(handle),
              variantId: hit.default_variant_id ?? undefined,
            }
          })
        )
        setProductTotalCount(
          data.products?.estimated_total_hits ?? rawProducts.length
        )

        setIngredientHits(
          rawIngredients.map((ing) => ({
            slug: ing.slug ?? "ingredient",
            name: ing.name ?? "Ingredient",
            productCount:
              typeof ing.product_count === "number" ? ing.product_count : 1,
          }))
        )
        setIngredientTotalCount(
          data.ingredients?.estimated_total_hits ?? rawIngredients.length
        )

        setGoalHits(
          rawGoals
            .map((goal) => resolveHealthGoal(goal.slug ?? goal.name))
            .filter(
              (goal, idx, arr) =>
                arr.findIndex((other) => other.slug === goal.slug) === idx
            )
        )
        setGoalTotalCount(data.goals?.estimated_total_hits ?? rawGoals.length)
        setHasCompletedSearch(true)
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return
        }
        applyFallbackResults(trimmed)
      } finally {
        setIsSearching(false)
      }
    }, 150)

    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [applyFallbackResults, open, query])

  const trimmedQuery = query.trim()
  const hasAnyResults =
    productHits.length > 0 || ingredientHits.length > 0 || goalHits.length > 0
  const showDefaultState = !trimmedQuery
  const showNoResultsState =
    Boolean(trimmedQuery) && hasCompletedSearch && !isSearching && !hasAnyResults

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px]" />
        <DialogPrimitive.Content
          aria-label="Search catalog"
          className="fixed inset-x-0 top-0 z-50 mx-auto max-h-[100dvh] w-full max-w-[1200px] overflow-y-auto bg-[#e0e0e0] p-[8px] shadow-2xl focus:outline-none sm:top-[64px] sm:max-h-[calc(100dvh-72px)] lg:top-[72px] lg:max-h-[calc(100dvh-80px)]"
        >
          <DialogPrimitive.Title className="sr-only">
            Search catalog
          </DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            Search supplements, active ingredients, or health goals.
          </DialogPrimitive.Description>

          <div className="flex flex-col gap-[8px]">
            {/* Search input header bar */}
            <div className="flex items-center gap-[8px] bg-white p-[12px] sm:p-[24px]">
              <div className="flex min-w-0 flex-1 items-center gap-[10px] border-[1.5px] border-black bg-white p-[12px] sm:gap-[16px] sm:px-[20px] sm:py-[16px]">
                <Image
                  src="/images/search/search-icon.svg"
                  alt=""
                  width={24}
                  height={24}
                  unoptimized
                  aria-hidden="true"
                  className="size-[24px] shrink-0"
                  loading="eager"
                />
                <input
                  type="search"
                  autoFocus
                  value={query}
                  onChange={(event) => handleQueryChange(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && trimmedQuery) {
                      persistRecentSearch(trimmedQuery)
                    }
                  }}
                  placeholder="Search products, ingredients or goals"
                  aria-label="Search products, ingredients or goals"
                  className="min-w-0 flex-1 bg-transparent font-manrope text-[14px] font-normal leading-[20px] text-black placeholder:text-[#666] focus:outline-none sm:text-[20px] sm:leading-[28px] [&::-webkit-search-cancel-button]:hidden"
                />
                {query ? (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => handleQueryChange("")}
                    className="flex shrink-0 items-center justify-center transition-opacity hover:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
                  >
                    <Image
                      src="/images/search/clear.svg"
                      alt=""
                      width={20}
                      height={20}
                      unoptimized
                      aria-hidden="true"
                      className="size-[20px]"
                      loading="eager"
                    />
                  </button>
                ) : null}
                <DialogPrimitive.Close
                  aria-label="Close search"
                  className="hidden shrink-0 border border-[#d6d6d6] px-[6px] py-[2px] font-geistMono text-[16px] font-normal uppercase leading-[24px] text-[#666] transition-colors hover:border-black hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:inline-flex"
                >
                  ESC
                </DialogPrimitive.Close>
              </div>

              <DialogPrimitive.Close
                aria-label="Close mobile search"
                className="flex shrink-0 border border-[#d6d6d6] p-[10px] transition-colors hover:border-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:hidden"
              >
                <Image
                  src="/images/icons/close.svg"
                  alt=""
                  width={24}
                  height={24}
                  unoptimized
                  aria-hidden="true"
                  className="size-[24px]"
                  loading="eager"
                />
              </DialogPrimitive.Close>
            </div>

            {/* State 1: Default (Recent searches + Popular goals) */}
            {showDefaultState ? (
              <div className="flex flex-col gap-[8px] md:flex-row">
                <div className="flex w-full shrink-0 flex-col bg-white p-[16px] sm:p-[24px] md:w-[380px]">
                  <div className="flex items-start justify-between pb-[12px]">
                    <p className="font-geistMono text-[14px] font-medium uppercase leading-[20px] text-black sm:text-[16px] sm:leading-[24px]">
                      RECENT SEARCHES
                    </p>
                  </div>
                  {recentSearches.length > 0 ? (
                    recentSearches.map((term) => (
                      <div
                        key={term}
                        className="flex items-center gap-[12px] border-t border-[#d6d6d6] bg-white py-[12px]"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setQuery(term)
                            persistRecentSearch(term)
                          }}
                          className="flex min-w-0 flex-1 items-center gap-[12px] text-left font-manrope text-[14px] font-normal leading-[20px] text-black hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:text-[16px] sm:leading-[24px]"
                        >
                          <Image
                            src="/images/search/recent-clock.svg"
                            alt=""
                            width={16}
                            height={16}
                            unoptimized
                            aria-hidden="true"
                            className="size-[16px] shrink-0"
                            loading="eager"
                          />
                          <span className="truncate">{term}</span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${term} from recent searches`}
                          onClick={() => removeRecentSearch(term)}
                          className="flex shrink-0 items-center justify-center p-[2px] opacity-80 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
                        >
                          <Image
                            src="/images/search/recent-remove.svg"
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
                    ))
                  ) : (
                    <p className="border-t border-[#d6d6d6] py-[12px] font-manrope text-[14px] text-[#666]">
                      No recent searches yet.
                    </p>
                  )}
                </div>

                <div className="flex min-w-0 flex-1 flex-col bg-white p-[16px] sm:p-[24px]">
                  <div className="flex items-start justify-between pb-[12px]">
                    <p className="font-geistMono text-[14px] font-medium uppercase leading-[20px] text-black sm:text-[16px] sm:leading-[24px]">
                      POPULAR GOALS
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-[8px] lg:grid-cols-4">
                    {HEALTH_GOALS.map((goal) => (
                      <SearchGoalTile
                        key={goal.slug}
                        goal={goal}
                        onNavigate={() => onOpenChange(false)}
                      />
                    ))}
                  </div>
                </div>
              </div>
            ) : null}

            {/* Searching indicator */}
            {trimmedQuery && isSearching && !hasAnyResults ? (
              <div className="bg-white p-[24px]">
                <p className="font-geistMono text-[12px] uppercase leading-[16px] text-[#666] sm:text-[14px]">
                  Searching catalog...
                </p>
              </div>
            ) : null}

            {/* State 2: Results (Products left, Ingredients + Goals right) */}
            {trimmedQuery && hasAnyResults ? (
              <div className="flex flex-col gap-[8px] md:flex-row md:items-start">
                {productHits.length > 0 ? (
                  <div className="flex min-w-0 flex-1 flex-col bg-white p-[16px] sm:p-[24px]">
                    <div className="flex items-baseline justify-between pb-[12px] uppercase">
                      <p className="font-geistMono text-[14px] font-medium leading-[20px] text-black sm:text-[16px] sm:leading-[24px]">
                        PRODUCTS
                      </p>
                      <span className="font-geistMono text-[12px] font-normal leading-[16px] text-[#666] sm:text-[16px] sm:leading-[24px]">
                        {productTotalCount}
                      </span>
                    </div>

                    {productHits.map((hit) => {
                      const goal = resolveHealthGoal(hit.goal)
                      return (
                        <div
                          key={hit.id}
                          className="flex items-center gap-[12px] border-t border-[#d6d6d6] bg-white py-[12px] sm:gap-[16px]"
                        >
                          <CartThumb
                            src={hit.thumbnail}
                            alt={hit.title}
                            className="size-[72px]"
                          />
                          <div className="flex min-w-0 flex-1 flex-col gap-[4px]">
                            <div className="flex items-center gap-[8px]">
                              <span
                                aria-hidden="true"
                                className="size-[10px] shrink-0"
                                style={{ backgroundColor: goal.colorHex }}
                              />
                              <span className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] sm:text-[16px] sm:leading-[24px]">
                                {goal.label}
                              </span>
                            </div>
                            <Link
                              href={`/products/${hit.handle}`}
                              onClick={() => {
                                persistRecentSearch(trimmedQuery)
                                onOpenChange(false)
                              }}
                              className="truncate font-manrope text-[14px] font-bold leading-[20px] text-black hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:text-[24px] sm:font-semibold sm:leading-[32px] sm:tracking-[-0.24px]"
                            >
                              {hit.title}
                            </Link>
                            <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] sm:hidden">
                              {`${hit.doseSummary} · Grade ${hit.grade} · ${formatUsd(hit.priceUsd)}`}
                            </p>
                            <p className="hidden font-manrope text-[16px] font-normal leading-[24px] text-[#666] sm:block">
                              {`${hit.doseSummary} · Grade ${hit.grade}`}
                            </p>
                          </div>

                          <span className="hidden shrink-0 font-geistMono text-[16px] font-medium uppercase leading-[24px] text-black sm:block">
                            {formatUsd(hit.priceUsd)}
                          </span>

                          <button
                            type="button"
                            onClick={() => {
                              persistRecentSearch(trimmedQuery)
                              onOpenChange(false)
                              void addItem({
                                productId: hit.id,
                                variantId: hit.variantId,
                                handle: hit.handle,
                                title: hit.title,
                                subtitle: `${hit.doseSummary} · Grade ${hit.grade}`,
                                goal: goal.slug,
                                thumbnail: hit.thumbnail,
                                unitPriceUsd: hit.priceUsd,
                              })
                            }}
                            className="shrink-0 border border-black bg-white px-[10px] py-[8px] font-geistMono text-[12px] font-medium uppercase leading-[16px] text-black transition-colors hover:bg-black hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:px-[16px] sm:py-[10px] sm:text-[16px] sm:font-bold sm:leading-[24px]"
                          >
                            QUICK ADD
                          </button>
                        </div>
                      )
                    })}
                  </div>
                ) : null}

                {ingredientHits.length > 0 || goalHits.length > 0 ? (
                  <div className="flex w-full shrink-0 flex-col gap-[8px] md:w-[380px]">
                    {ingredientHits.length > 0 ? (
                      <div className="flex flex-col bg-white p-[16px] sm:p-[24px]">
                        <div className="flex items-baseline justify-between pb-[12px] uppercase">
                          <p className="font-geistMono text-[14px] font-medium leading-[20px] text-black sm:text-[16px] sm:leading-[24px]">
                            INGREDIENTS
                          </p>
                          <span className="font-geistMono text-[12px] font-normal leading-[16px] text-[#666] sm:text-[16px] sm:leading-[24px]">
                            {ingredientTotalCount}
                          </span>
                        </div>
                        {ingredientHits.map((ing) => (
                          <Link
                            key={ing.slug}
                            href={`/ingredients/${ing.slug}`}
                            onClick={() => {
                              persistRecentSearch(trimmedQuery)
                              onOpenChange(false)
                            }}
                            className="group flex items-center gap-[12px] border-t border-[#d6d6d6] bg-white py-[12px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
                          >
                            <span className="min-w-0 flex-1 font-manrope text-[14px] font-normal leading-[20px] text-black group-hover:underline sm:text-[16px] sm:leading-[24px]">
                              {ing.name}
                            </span>
                            <span className="shrink-0 font-geistMono text-[12px] font-normal uppercase leading-[16px] text-[#666] sm:text-[16px] sm:leading-[24px]">
                              {`${ing.productCount} ${ing.productCount === 1 ? "product" : "products"}`}
                            </span>
                            <Image
                              src="/images/search/goal-arrow.svg"
                              alt=""
                              width={14}
                              height={14}
                              unoptimized
                              aria-hidden="true"
                              className="size-[14px] shrink-0 transition-transform duration-150 group-hover:translate-x-0.5"
                              loading="eager"
                            />
                          </Link>
                        ))}
                      </div>
                    ) : null}

                    {goalHits.length > 0 ? (
                      <div className="flex flex-col gap-[8px] bg-white p-[16px] sm:p-[24px]">
                        <div className="flex items-baseline justify-between pb-[4px] uppercase">
                          <p className="font-geistMono text-[14px] font-medium leading-[20px] text-black sm:text-[16px] sm:leading-[24px]">
                            GOALS
                          </p>
                          <span className="font-geistMono text-[12px] font-normal leading-[16px] text-[#666] sm:text-[16px] sm:leading-[24px]">
                            {goalTotalCount}
                          </span>
                        </div>
                        {goalHits.map((goal) => (
                          <SearchGoalTile
                            key={goal.slug}
                            goal={goal}
                            variant="sidebar"
                            onNavigate={() => {
                              persistRecentSearch(trimmedQuery)
                              onOpenChange(false)
                            }}
                          />
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* State 3: No results */}
            {showNoResultsState ? (
              <div className="flex flex-col gap-[8px]">
                <div className="flex flex-col gap-[6px] bg-white p-[20px] sm:gap-[8px] sm:p-[32px]">
                  <p className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black sm:text-[24px] sm:leading-[32px] sm:tracking-[-0.24px]">
                    {`No matches for "${trimmedQuery}".`}
                  </p>
                  <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] sm:text-[16px] sm:leading-[24px]">
                    Try an ingredient or browse by goal.
                  </p>
                </div>

                <div className="flex flex-col bg-white p-[16px] sm:p-[24px]">
                  <div className="flex items-start justify-between pb-[12px]">
                    <p className="font-geistMono text-[14px] font-medium uppercase leading-[20px] text-black sm:text-[16px] sm:leading-[24px]">
                      POPULAR GOALS
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-[8px] lg:grid-cols-4">
                    {HEALTH_GOALS.map((goal) => (
                      <SearchGoalTile
                        key={goal.slug}
                        goal={goal}
                        onNavigate={() => onOpenChange(false)}
                      />
                    ))}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
