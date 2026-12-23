"use client"

import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { getBackendUrl } from "@/lib/medusa"
import {
  buildStoreHeaders,
  type StorePublicReview,
  type VerifyReviewResponse,
} from "@/lib/reviews"
import { SharedReviewForm } from "./shared-review-form"

type OverlayStep = "verify" | "compose" | "done"

/**
 * Two-step "Write a review" PDP overlay:
 * sheet on Mobile, centered modal on Tablet & Desktop.
 * Step 1 verifies Order ID + email; Step 2 composes & publishes; Step 3 shows live link.
 */
export function WriteReviewOverlay({
  open,
  onOpenChange,
  productId,
  productTitle,
  productThumbnail,
  defaultEmail = "",
  onReviewPublished,
}: {
  open: boolean
  onOpenChange: (next: boolean) => void
  productId: string
  productTitle: string
  productThumbnail: string | null
  defaultEmail?: string
  onReviewPublished: (review: StorePublicReview) => void
}) {
  const [step, setStep] = React.useState<OverlayStep>("verify")
  const [orderId, setOrderId] = React.useState("")
  const [email, setEmail] = React.useState(defaultEmail)
  const [verifying, setVerifying] = React.useState(false)
  const [verifyError, setVerifyError] = React.useState<string | null>(null)
  const [verifiedData, setVerifiedData] =
    React.useState<VerifyReviewResponse | null>(null)
  const [publishedReview, setPublishedReview] =
    React.useState<StorePublicReview | null>(null)

  /**
   * Resets the verification and composition wizard state cleanly when opened or closed.
   */
  function handleOpenChange(next: boolean) {
    if (next) {
      setStep("verify")
      setVerifyError(null)
      setVerifiedData(null)
      setPublishedReview(null)
      if (defaultEmail) {
        setEmail(defaultEmail)
      }
    }
    onOpenChange(next)
  }

  /**
   * Calls `POST /store/reviews/verify` to validate checks 1-5 for this product.
   */
  async function handleVerifyOrder(event: React.FormEvent) {
    event.preventDefault()
    setVerifyError(null)

    if (!orderId.trim() || !email.trim()) {
      setVerifyError("Enter both your order ID and order email address.")
      return
    }

    setVerifying(true)
    try {
      const res = await fetch(`${getBackendUrl()}/store/reviews/verify`, {
        method: "POST",
        headers: buildStoreHeaders({
          "content-type": "application/json",
        }),
        body: JSON.stringify({
          order_id: orderId.trim(),
          email: email.trim(),
          product_id: productId,
        }),
      })

      const payload = (await res.json()) as VerifyReviewResponse & {
        message?: string
      }

      if (!res.ok) {
        throw new Error(
          payload.message ||
            "We couldn’t find that order. Check the number in your confirmation email."
        )
      }

      setVerifiedData(payload)
      setStep("compose")
    } catch (err) {
      setVerifyError(
        err instanceof Error
          ? err.message
          : "Network error while checking your order. Please try again."
      )
    } finally {
      setVerifying(false)
    }
  }

  const matchedItem = verifiedData?.items.find(
    (item) => item.product_id === productId
  )

  return (
    <DialogPrimitive.Root open={open} onOpenChange={handleOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px]" />
        <DialogPrimitive.Content
          aria-label={`Write a review for ${productTitle}`}
          className="fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] w-full flex-col bg-white shadow-2xl focus:outline-none sm:inset-auto sm:left-1/2 sm:top-1/2 sm:max-w-[560px] sm:-translate-x-1/2 sm:-translate-y-1/2"
        >
          <div className="flex shrink-0 items-center justify-between border-b border-[#e5e5e5] px-[20px] py-[16px] sm:px-[28px]">
            <DialogPrimitive.Title className="font-manrope text-[20px] font-semibold leading-[28px] text-black">
              {step === "done" ? "Your review is live" : "Write a review"}
            </DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">
              Verify your Halden order to publish a verified buyer product review.
            </DialogPrimitive.Description>
            <DialogPrimitive.Close className="font-geistMono text-[12px] uppercase text-black hover:opacity-70">
              CLOSE ×
            </DialogPrimitive.Close>
          </div>

          <div className="flex-1 overflow-y-auto px-[20px] py-[20px] sm:px-[28px]">
            {step === "verify" && (
              <form
                onSubmit={(e) => void handleVerifyOrder(e)}
                className="flex flex-col gap-[16px]"
              >
                <p className="font-manrope text-[14px] leading-[20px] text-[#666]">
                  Every review comes from a verified Halden order. Enter the order number from your confirmation email to continue.
                </p>

                {verifyError && (
                  <div
                    role="alert"
                    className="border border-[#c62828] bg-[#fff5f5] p-[12px] font-manrope text-[14px] text-[#b71c1c]"
                  >
                    {verifyError}
                  </div>
                )}

                <div className="flex flex-col gap-[6px]">
                  <label
                    htmlFor="verify-order-id"
                    className="font-geistMono text-[12px] font-medium uppercase text-black"
                  >
                    ORDER ID
                  </label>
                  <input
                    id="verify-order-id"
                    type="text"
                    required
                    value={orderId}
                    onChange={(e) => setOrderId(e.target.value)}
                    placeholder="#1042 or order_..."
                    className="h-[44px] w-full border border-black bg-white px-[12px] font-manrope text-[14px] text-black focus:outline-none focus:ring-2 focus:ring-accent-focus"
                  />
                </div>

                <div className="flex flex-col gap-[6px]">
                  <label
                    htmlFor="verify-order-email"
                    className="font-geistMono text-[12px] font-medium uppercase text-black"
                  >
                    EMAIL ADDRESS
                  </label>
                  <input
                    id="verify-order-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="h-[44px] w-full border border-black bg-white px-[12px] font-manrope text-[14px] text-black focus:outline-none focus:ring-2 focus:ring-accent-focus"
                  />
                </div>

                <button
                  type="submit"
                  disabled={verifying}
                  className="mt-[8px] inline-flex h-[46px] w-full items-center justify-center bg-black px-[24px] font-manrope text-[14px] font-bold text-white transition-colors hover:bg-[#404040] disabled:opacity-50"
                >
                  {verifying ? "Checking order..." : "Find my order"}
                </button>
              </form>
            )}

            {step === "compose" && verifiedData && (
              <SharedReviewForm
                key={productId}
                sessionToken={verifiedData.session_token}
                productId={productId}
                productTitle={matchedItem?.title ?? productTitle}
                productThumbnail={matchedItem?.thumbnail ?? productThumbnail}
                displayNamePreview={verifiedData.display_name_preview}
                allowedTags={matchedItem?.allowed_tags ?? []}
                onSubmitted={(created) => {
                  setPublishedReview(created)
                  setStep("done")
                  onReviewPublished(created)
                }}
                secondaryAction={
                  <button
                    type="button"
                    onClick={() => setStep("verify")}
                    className="font-geistMono text-[12px] uppercase text-[#666] underline hover:text-black"
                  >
                    Use another order
                  </button>
                }
              />
            )}

            {step === "done" && publishedReview && (
              <div className="flex flex-col items-start gap-[16px]">
                <p className="font-manrope text-[16px] leading-[24px] text-black">
                  Thanks for sharing your verified review of{" "}
                  <strong>{productTitle}</strong>. Your feedback is now published on the product page.
                </p>
                <div className="w-full border border-[#e5e5e5] bg-[#f9f9f9] p-[16px]">
                  <p className="font-geistMono text-[12px] uppercase text-[#666]">
                    {`${publishedReview.rating} ★ · ${publishedReview.display_name} · VERIFIED BUYER`}
                  </p>
                  <p className="mt-[6px] font-manrope text-[16px] font-semibold text-black">
                    {publishedReview.title}
                  </p>
                  <p className="mt-[4px] font-manrope text-[14px] text-[#666]">
                    {publishedReview.body}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onOpenChange(false)
                    const el = document.getElementById(`review-${publishedReview.id}`)
                    el?.scrollIntoView({ behavior: "smooth" })
                  }}
                  className="inline-flex h-[46px] w-full items-center justify-center bg-black px-[24px] font-manrope text-[14px] font-bold text-white transition-colors hover:bg-[#404040]"
                >
                  View your review
                </button>
              </div>
            )}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
