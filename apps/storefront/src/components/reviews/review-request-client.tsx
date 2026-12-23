"use client"

import * as React from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { getBackendUrl } from "@/lib/medusa"
import {
  buildStoreHeaders,
  type StorePublicReview,
  type VerifyReviewResponse,
} from "@/lib/reviews"
import { SharedReviewForm } from "./shared-review-form"

/**
 * Interactive tokenized order review experience for `/review/[token]`:
 * loads eligible order products, supports deep-linked product + star prefill,
 * tracks per-step submissions independently, allows Skip/Back, and supports email unsubscribe.
 */
export function ReviewRequestClient({ token }: { token: string }) {
  const searchParams = useSearchParams()
  const prefillProduct = searchParams.get("product")
  const prefillRatingRaw = Number(searchParams.get("rating") ?? 0)
  const prefillRating =
    prefillRatingRaw >= 1 && prefillRatingRaw <= 5 ? prefillRatingRaw : 0
  const isUnsubscribe = searchParams.get("unsubscribe") === "1"

  const [loading, setLoading] = React.useState(true)
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null)
  const [data, setData] = React.useState<VerifyReviewResponse | null>(null)
  const [currentIndex, setCurrentIndex] = React.useState(0)
  const [postedReviews, setPostedReviews] = React.useState<
    Array<{ productTitle: string; handle: string | null; review: StorePublicReview }>
  >([])
  const [unsubscribedDone, setUnsubscribedDone] = React.useState(false)

  React.useEffect(() => {
    let active = true
    const run = async () => {
      setLoading(true)
      setErrorMsg(null)
      try {
        if (isUnsubscribe) {
          const res = await fetch(
            `${getBackendUrl()}/store/review-requests/${encodeURIComponent(
              token
            )}/unsubscribe`,
            {
              method: "POST",
              headers: buildStoreHeaders(),
            }
          )
          if (!res.ok) {
            throw new Error("This unsubscribe link is invalid or expired.")
          }
          if (active) {
            setUnsubscribedDone(true)
          }
          return
        }

        const res = await fetch(
          `${getBackendUrl()}/store/review-requests/${encodeURIComponent(token)}`,
          {
            headers: buildStoreHeaders(),
            cache: "no-store",
          }
        )
        const payload = (await res.json()) as VerifyReviewResponse & {
          message?: string
        }
        if (!res.ok) {
          throw new Error(
            payload.message ||
              "This link has expired. Review from the product page instead."
          )
        }
        if (!active) {
          return
        }

        setData(payload)
        const unreviewedItems = payload.items.filter(
          (item) => !item.already_reviewed
        )
        if (prefillProduct) {
          const targetIdx = unreviewedItems.findIndex(
            (item) => item.product_id === prefillProduct
          )
          setCurrentIndex(targetIdx >= 0 ? targetIdx : 0)
        } else {
          setCurrentIndex(0)
        }
      } catch (err) {
        if (active) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : "This link has expired. Review from the product page instead."
          )
        }
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }
    void run()
    return () => {
      active = false
    }
  }, [token, prefillProduct, isUnsubscribe])

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-[680px] px-[16px] py-[64px] font-geistMono text-[14px] uppercase text-[#666]">
        Loading your order...
      </main>
    )
  }

  if (unsubscribedDone) {
    return (
      <main className="mx-auto flex w-full max-w-[680px] flex-col gap-[16px] px-[16px] py-[64px]">
        <p className="font-geistMono text-[12px] uppercase text-[#666]">
          EMAIL PREFERENCES UPDATED
        </p>
        <h1 className="font-manrope text-[32px] font-bold leading-[36px] text-black">
          You’re unsubscribed from review emails
        </h1>
        <p className="font-manrope text-[16px] leading-[24px] text-[#666]">
          We won’t send future post-purchase review reminders to your email address.
        </p>
        <Link
          href="/shop"
          className="mt-[8px] inline-flex h-[46px] w-fit items-center justify-center bg-black px-[24px] font-manrope text-[14px] font-bold text-white"
        >
          Back to shop
        </Link>
      </main>
    )
  }

  if (errorMsg || !data) {
    return (
      <main className="mx-auto flex w-full max-w-[680px] flex-col gap-[16px] px-[16px] py-[64px]">
        <p className="font-geistMono text-[12px] uppercase text-[#666]">
          REVIEW LINK EXPIRED
        </p>
        <h1 className="font-manrope text-[32px] font-bold leading-[36px] text-black">
          {errorMsg || "This link has expired. Review from the product page instead."}
        </h1>
        <Link
          href="/shop"
          className="mt-[8px] inline-flex h-[46px] w-fit items-center justify-center bg-black px-[24px] font-manrope text-[14px] font-bold text-white"
        >
          Browse products
        </Link>
      </main>
    )
  }

  const remainingItems = data.items.filter((item) => !item.already_reviewed)
  const isDone = data.all_reviewed || currentIndex >= remainingItems.length

  if (isDone) {
    return (
      <main className="mx-auto flex w-full max-w-[680px] flex-col gap-[20px] px-[16px] py-[64px]">
        <p className="font-geistMono text-[12px] uppercase text-[#666]">
          {`THANK YOU · ORDER ${data.order.display_id ? `#${data.order.display_id}` : ""}`}
        </p>
        <h1 className="font-manrope text-[36px] font-bold leading-[42px] text-black">
          Thank you for reviewing your order
        </h1>
        <p className="font-manrope text-[16px] leading-[24px] text-[#666]">
          {postedReviews.length > 0
            ? `Your verified feedback (${postedReviews.length} product${postedReviews.length === 1 ? "" : "s"}) is live immediately.`
            : "Every item in this order has already been reviewed."}
        </p>

        {postedReviews.length > 0 && (
          <div className="flex flex-col gap-[12px] border-t border-black pt-[16px]">
            {postedReviews.map((entry) => (
              <div
                key={entry.review.id}
                className="flex flex-col gap-[4px] border border-[#e5e5e5] bg-[#f9f9f9] p-[16px]"
              >
                <p className="font-geistMono text-[12px] uppercase text-[#666]">
                  {`${entry.productTitle} · ${entry.review.rating} ★`}
                </p>
                <p className="font-manrope text-[16px] font-semibold text-black">
                  {entry.review.title}
                </p>
                {entry.handle && (
                  <Link
                    href={`/products/${entry.handle}`}
                    className="font-geistMono text-[12px] uppercase text-black underline"
                  >
                    View on product page →
                  </Link>
                )}
              </div>
            ))}
          </div>
        )}

        <Link
          href="/shop"
          className="inline-flex h-[46px] w-fit items-center justify-center bg-black px-[24px] font-manrope text-[14px] font-bold text-white"
        >
          Continue shopping
        </Link>
      </main>
    )
  }

  const currentItem = remainingItems[currentIndex]

  return (
    <main className="mx-auto flex w-full max-w-[680px] flex-col gap-[24px] px-[16px] py-[48px]">
      <div className="flex flex-col gap-[8px] border-b border-black pb-[16px]">
        <p className="font-geistMono text-[12px] uppercase text-[#666]">
          {`ORDER ${data.order.display_id ? `#${data.order.display_id}` : ""} · PRODUCT ${currentIndex + 1} OF ${remainingItems.length}`}
        </p>
        <h1 className="font-manrope text-[32px] font-bold leading-[38px] text-black">
          How’s {currentItem.title}?
        </h1>
      </div>

      <SharedReviewForm
        key={`${currentItem.product_id}:${prefillRating}`}
        sessionToken={data.session_token}
        productId={currentItem.product_id}
        productTitle={currentItem.title}
        productThumbnail={currentItem.thumbnail}
        displayNamePreview={data.display_name_preview}
        allowedTags={currentItem.allowed_tags}
        initialRating={
          prefillProduct === currentItem.product_id ? prefillRating : 0
        }
        submitLabel={
          currentIndex + 1 < remainingItems.length
            ? "Publish & next product"
            : "Publish & finish"
        }
        onSubmitted={(review) => {
          setPostedReviews((prev) => [
            ...prev,
            {
              productTitle: currentItem.title,
              handle: currentItem.handle,
              review,
            },
          ])
          setCurrentIndex((prev) => prev + 1)
        }}
        secondaryAction={
          <div className="flex items-center gap-[12px]">
            {currentIndex > 0 && (
              <button
                type="button"
                onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
                className="font-geistMono text-[12px] uppercase text-black underline"
              >
                ← Back
              </button>
            )}
            <button
              type="button"
              onClick={() => setCurrentIndex((prev) => prev + 1)}
              className="font-geistMono text-[12px] uppercase text-[#666] underline hover:text-black"
            >
              Skip this product
            </button>
          </div>
        }
      />
    </main>
  )
}
