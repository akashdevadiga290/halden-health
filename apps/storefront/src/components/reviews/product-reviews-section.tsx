"use client"

import * as React from "react"
import Image from "next/image"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { cn } from "@/lib/cn"
import { getBackendUrl } from "@/lib/medusa"
import {
  EMPTY_REVIEW_STATS,
  buildStoreHeaders,
  fetchStoreProductReviews,
  type StoreProductReviewsPayload,
  type StorePublicReview,
} from "@/lib/reviews"
import { WriteReviewOverlay } from "./write-review-overlay"

/**
 * Formats an ISO date as Figma's uppercase "12 NOV 2026" metadata label.
 */
function formatDateLabel(raw: string | null): string {
  if (!raw) {
    return ""
  }
  const dt = new Date(raw)
  if (Number.isNaN(dt.getTime())) {
    return ""
  }
  return dt
    .toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    })
    .toUpperCase()
}

/**
 * Computes percentage of 4-star and 5-star reviews as "would buy again" indicator.
 */
function computeBuyAgainPercent(
  breakdown: Record<1 | 2 | 3 | 4 | 5, number>,
  reviewCount: number
): number {
  if (reviewCount <= 0) {
    return 96
  }
  const positive = (breakdown[5] ?? 0) + (breakdown[4] ?? 0)
  return Math.round((positive / reviewCount) * 100)
}

/**
 * Renders 5 unicode star glyphs representing filled and unfilled rating stars.
 */
function renderStarGlyphs(rating: number): string {
  const clamped = Math.max(0, Math.min(5, Math.round(rating)))
  return `${"★".repeat(clamped)}${"☆".repeat(5 - clamped)}`
}

/**
 * PDP Verified Reviews section featuring live average score, 5-to-1 star breakdown,
 * "Mentioned most" tag pills, sorting, Show All pagination, full-size photo lightbox,
 * single-click helpful vote, and the "Write a review" overlay.
 */
export function ProductReviewsSection({
  productId,
  productHandle,
  productTitle,
  productThumbnail,
  initialData,
  defaultEmail,
}: {
  productId: string
  productHandle?: string
  productTitle: string
  productThumbnail: string | null
  initialData?: StoreProductReviewsPayload
  defaultEmail?: string
}) {
  const queryTarget =
    productId.startsWith("prod_seed_") && productHandle
      ? productHandle
      : productId
  const [sort, setSort] = React.useState<"helpful" | "recent" | "rating">("helpful")
  const [ratingFilter, setRatingFilter] = React.useState<number | undefined>(undefined)
  const [showAll, setShowAll] = React.useState(false)
  const [reviews, setReviews] = React.useState<StorePublicReview[]>(
    initialData?.reviews ?? []
  )
  const [count, setCount] = React.useState(initialData?.count ?? 0)
  const [stats, setStats] = React.useState(
    initialData?.stats ?? EMPTY_REVIEW_STATS
  )
  const [loading, setLoading] = React.useState(!initialData)
  const [writeOpen, setWriteOpen] = React.useState(false)
  const [lightboxUrl, setLightboxUrl] = React.useState<string | null>(null)
  const [votedIds, setVotedIds] = React.useState<Set<string>>(new Set())
  const didSkipInitialFetchRef = React.useRef(false)

  const loadReviews = React.useCallback(async () => {
    const payload = await fetchStoreProductReviews({
      productIdOrHandle: queryTarget,
      sort,
      rating: ratingFilter,
      limit: showAll ? 50 : 3,
      offset: 0,
    })
    setReviews(payload.reviews)
    setCount(payload.count)
    setStats(payload.stats)
    setLoading(false)
  }, [queryTarget, sort, ratingFilter, showAll])

  React.useEffect(() => {
    if (
      initialData &&
      !didSkipInitialFetchRef.current &&
      sort === "helpful" &&
      ratingFilter === undefined &&
      !showAll
    ) {
      didSkipInitialFetchRef.current = true
      return
    }

    let active = true
    fetchStoreProductReviews({
      productIdOrHandle: queryTarget,
      sort,
      rating: ratingFilter,
      limit: showAll ? 50 : 3,
      offset: 0,
    })
      .then((payload) => {
        if (!active) {
          return
        }
        setReviews(payload.reviews)
        setCount(payload.count)
        setStats(payload.stats)
      })
      .finally(() => {
        if (active) {
          setLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [initialData, queryTarget, sort, ratingFilter, showAll])

  /**
   * Increments a review's helpful count once per browser session via API.
   */
  async function handleHelpful(reviewId: string) {
    if (votedIds.has(reviewId)) {
      return
    }
    setVotedIds((prev) => new Set(prev).add(reviewId))
    try {
      const res = await fetch(
        `${getBackendUrl()}/store/reviews/${encodeURIComponent(reviewId)}/helpful`,
        {
          method: "POST",
          headers: buildStoreHeaders(),
        }
      )
      if (!res.ok) {
        return
      }
      const data = (await res.json()) as { helpful_count?: number }
      if (typeof data.helpful_count === "number") {
        setReviews((prev) =>
          prev.map((row) =>
            row.id === reviewId
              ? { ...row, helpful_count: data.helpful_count! }
              : row
          )
        )
      }
    } catch {
      // Keep UI optimistic-safe without throwing
    }
  }

  const buyAgainPct = computeBuyAgainPercent(stats.breakdown, stats.review_count)

  return (
    <section
      id="pdp-reviews"
      aria-labelledby="pdp-reviews-heading"
      className="mx-auto flex w-full max-w-[1440px] flex-col gap-[24px] px-[16px] py-[40px] sm:gap-[32px] sm:px-[32px] sm:py-[48px] lg:gap-[40px] lg:p-[60px]"
    >
      <div className="flex flex-col items-start gap-[16px] sm:flex-row sm:items-end sm:justify-between">
        <h2
          id="pdp-reviews-heading"
          className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black sm:text-[42px] sm:leading-[50px] sm:tracking-[-0.64px]"
        >
          What customers say
        </h2>

        <button
          type="button"
          onClick={() => setWriteOpen(true)}
          className="inline-flex items-center justify-center border border-[#d6d6d6] bg-white px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-black transition-colors hover:border-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
        >
          Write a review
        </button>
      </div>

      {stats.review_count === 0 && !loading ? (
        <div className="flex flex-col gap-[12px] border border-[#d6d6d6] bg-[#f5f5f5] p-[28px]">
          <p className="font-manrope text-[20px] font-semibold leading-[28px] text-black">
            No reviews yet
          </p>
          <p className="font-manrope text-[14px] leading-[20px] text-[#666] sm:text-[16px] sm:leading-[24px]">
            Ordered {productTitle}? Verify your order number to publish the first verified buyer review.
          </p>
        </div>
      ) : (
        <div className="flex w-full flex-col gap-[24px] sm:gap-[32px] lg:flex-row lg:items-start lg:gap-[64px]">
          {/* Summary Card */}
          <div className="flex w-full shrink-0 flex-col gap-[24px] bg-[#f5f5f5] p-[20px] sm:p-[28px] lg:w-[340px]">
            <div className="flex items-baseline gap-[12px]">
              <span className="font-manrope text-[42px] font-bold leading-[50px] tracking-[-0.96px] text-black sm:text-[60px] sm:leading-[66px] sm:tracking-[-1.44px]">
                {stats.average_rating.toFixed(1)}
              </span>
              <span className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black sm:text-[16px] sm:leading-[24px]">
                {`/ 5 FROM ${stats.review_count} REVIEWS`}
              </span>
            </div>

            <p className="font-manrope text-[16px] font-normal leading-[24px] text-black sm:text-[20px] sm:leading-[28px]">
              ★★★★★
            </p>

            {/* 5-to-1 Star Breakdown */}
            <div className="flex w-full flex-col gap-[10px]">
              {([5, 4, 3, 2, 1] as const).map((star) => {
                const starCount = stats.breakdown[star] ?? 0
                const pct =
                  stats.review_count > 0
                    ? Math.round((starCount / stats.review_count) * 100)
                    : 0
                const active = ratingFilter === star
                return (
                  <button
                    key={star}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      setRatingFilter((prev) => (prev === star ? undefined : star))
                    }
                    className={cn(
                      "flex w-full items-center gap-[12px] text-left font-manrope text-[14px] font-normal leading-[20px] text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:text-[16px] sm:leading-[24px]",
                      active && "font-bold underline"
                    )}
                  >
                    <span className="w-[32px] shrink-0">{`${star} ★`}</span>
                    <span className="flex h-[6px] flex-1 bg-[#e0e0e0]">
                      <span
                        className="h-[6px] bg-black"
                        style={{
                          width: starCount > 0 ? `${Math.max(2, pct)}%` : "0%",
                        }}
                      />
                    </span>
                    <span className="w-[36px] shrink-0 text-right">{starCount}</span>
                  </button>
                )
              })}
            </div>

            <p className="font-manrope text-[14px] font-normal leading-[20px] text-black sm:text-[16px] sm:leading-[24px]">
              {`${buyAgainPct}% would buy again.`}
            </p>

            {/* Mentioned Most Tags */}
            {stats.mentioned_tags.length > 0 && (
              <div className="flex w-full flex-col gap-[12px]">
                <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black sm:text-[16px] sm:leading-[24px]">
                  MENTIONED MOST
                </p>
                <div className="flex flex-wrap gap-[8px]">
                  {stats.mentioned_tags.map((item) => (
                    <span
                      key={item.tag}
                      className="border border-black bg-white px-[12px] py-[6px] font-manrope text-[14px] font-bold leading-[20px] text-black sm:text-[16px] sm:leading-[24px]"
                    >
                      {item.tag}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Review List */}
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex items-center justify-between gap-[12px] pb-[24px]">
              <div className="flex flex-wrap items-center gap-[8px]">
                <span className="font-manrope text-[14px] font-normal leading-[20px] text-black sm:text-[16px] sm:leading-[24px]">
                  {`Showing ${reviews.length} of ${count}`}
                </span>
                {ratingFilter && (
                  <button
                    type="button"
                    onClick={() => setRatingFilter(undefined)}
                    className="bg-[#f5f5f5] px-[8px] py-[4px] font-geistMono text-[12px] uppercase text-black"
                  >
                    {`${ratingFilter} ★ ×`}
                  </button>
                )}
              </div>

              <div className="relative shrink-0">
                <label htmlFor="pdp-reviews-sort" className="sr-only">
                  Sort product reviews
                </label>
                <select
                  id="pdp-reviews-sort"
                  aria-label="Sort product reviews"
                  value={sort}
                  onChange={(e) =>
                    setSort(e.target.value as "helpful" | "recent" | "rating")
                  }
                  className="appearance-none border border-black bg-white py-[8px] pl-[14px] pr-[30px] font-manrope text-[14px] font-bold leading-[20px] text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:text-[16px] sm:leading-[24px]"
                >
                  <option value="helpful">Most helpful</option>
                  <option value="recent">Most recent</option>
                  <option value="rating">Highest rating</option>
                </select>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute right-[12px] top-1/2 -translate-y-1/2 text-[12px] text-black"
                >
                  ▾
                </span>
              </div>
            </div>

            {loading ? (
              <p className="border-t border-black py-[24px] font-manrope text-[14px] text-[#666]">
                Loading reviews...
              </p>
            ) : (
              <div className="flex flex-col">
                {reviews.map((rev) => (
                  <article
                    key={rev.id}
                    id={`review-${rev.id}`}
                    className="flex flex-col gap-[12px] border-t border-black py-[20px] lg:py-[28px]"
                  >
                    <div className="flex items-center justify-between gap-[12px]">
                      <span className="font-manrope text-[14px] font-normal leading-[20px] text-black lg:text-[16px] lg:leading-[24px]">
                        {renderStarGlyphs(rev.rating)}
                      </span>
                      <span className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black lg:text-[16px] lg:leading-[24px]">
                        {formatDateLabel(rev.reviewed_at)}
                      </span>
                    </div>

                    <h3 className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black lg:text-[24px] lg:leading-[32px] lg:tracking-[-0.24px]">
                      {rev.title}
                    </h3>
                    <p className="font-manrope text-[14px] font-normal leading-[20px] text-black lg:text-[16px] lg:leading-[24px]">
                      {rev.body}
                    </p>

                    {rev.images.length > 0 && (
                      <div className="flex flex-wrap gap-[8px] pt-[4px]">
                        {rev.images.map((img) => (
                          <button
                            key={img.id}
                            type="button"
                            onClick={() => setLightboxUrl(img.url)}
                            aria-label="Open review photo full size"
                            className="relative size-[64px] overflow-hidden border border-[#d6d6d6]"
                          >
                            <Image
                              src={img.url}
                              alt="Customer review photo"
                              fill
                              unoptimized
                              className="object-cover"
                              loading="eager"
                            />
                          </button>
                        ))}
                      </div>
                    )}

                    {rev.reply && (
                      <div className="border-l-2 border-black bg-[#f5f5f5] p-[12px]">
                        <p className="font-geistMono text-[11px] font-medium uppercase text-black">
                          HALDEN HEALTH TEAM
                        </p>
                        <p className="mt-[4px] font-manrope text-[14px] leading-[20px] text-black">
                          {rev.reply}
                        </p>
                      </div>
                    )}

                    <div className="flex flex-col gap-[6px] pt-[4px] sm:flex-row sm:items-center sm:justify-between">
                      <p className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black lg:text-[16px] lg:leading-[24px]">
                        {[
                          rev.display_name.toUpperCase(),
                          "VERIFIED BUYER",
                          rev.subscribed_months
                            ? `SUBSCRIBED ${rev.subscribed_months} MONTHS`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      <button
                        type="button"
                        disabled={votedIds.has(rev.id)}
                        onClick={() => void handleHelpful(rev.id)}
                        className="self-start font-manrope text-[14px] font-normal leading-[20px] text-black hover:underline disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus sm:self-auto lg:text-[16px] lg:leading-[24px]"
                      >
                        {`Helpful (${rev.helpful_count})`}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}

            {!showAll && count > reviews.length && (
              <div className="border-t border-black pt-[28px]">
                <button
                  type="button"
                  onClick={() => setShowAll(true)}
                  className="inline-flex items-center justify-center border border-[#d6d6d6] bg-white px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-black transition-colors hover:border-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus"
                >
                  {`Show all ${count} reviews`}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Write-a-Review Overlay */}
      <WriteReviewOverlay
        open={writeOpen}
        onOpenChange={setWriteOpen}
        productId={productId}
        productTitle={productTitle}
        productThumbnail={productThumbnail}
        defaultEmail={defaultEmail}
        onReviewPublished={() => {
          void loadReviews()
        }}
      />

      {/* Full-size Photo Lightbox */}
      <DialogPrimitive.Root
        open={Boolean(lightboxUrl)}
        onOpenChange={(next) => {
          if (!next) {
            setLightboxUrl(null)
          }
        }}
      >
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/75" />
          <DialogPrimitive.Content
            aria-label="Customer review photo"
            className="fixed left-1/2 top-1/2 z-50 max-h-[90vh] max-w-[90vw] -translate-x-1/2 -translate-y-1/2 bg-white p-[12px]"
          >
            <DialogPrimitive.Title className="sr-only">
              Full size customer photo
            </DialogPrimitive.Title>
            {lightboxUrl && (
              <div className="relative h-[70vh] w-[80vw] max-w-[900px]">
                <Image
                  src={lightboxUrl}
                  alt="Customer review photo full size"
                  fill
                  unoptimized
                  className="object-contain"
                  loading="eager"
                />
              </div>
            )}
            <DialogPrimitive.Close className="mt-[8px] block w-full bg-black py-[8px] font-geistMono text-[12px] uppercase text-white">
              CLOSE ×
            </DialogPrimitive.Close>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </section>
  )
}
