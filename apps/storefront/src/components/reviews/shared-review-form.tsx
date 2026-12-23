"use client"

import * as React from "react"
import Image from "next/image"
import { cn } from "@/lib/cn"
import { getBackendUrl } from "@/lib/medusa"
import { buildStoreHeaders, type StorePublicReview } from "@/lib/reviews"

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
])
const MAX_FILE_BYTES = 5 * 1024 * 1024
const MAX_PHOTOS = 4

export type UploadedPhotoItem = {
  file_id: string
  url: string
}

/**
 * Shared Step 2 review composer used by both the PDP "Write a review" overlay
 * and the email `/review/[token]` step-by-step page.
 */
export function SharedReviewForm({
  sessionToken,
  productId,
  productTitle,
  productThumbnail,
  displayNamePreview,
  allowedTags,
  initialRating = 0,
  submitLabel = "Submit review",
  onSubmitted,
  secondaryAction,
}: {
  sessionToken: string
  productId: string
  productTitle: string
  productThumbnail: string | null
  displayNamePreview: string
  allowedTags: string[]
  initialRating?: number
  submitLabel?: string
  onSubmitted: (review: StorePublicReview) => void
  secondaryAction?: React.ReactNode
}) {
  const [rating, setRating] = React.useState<number>(initialRating)
  const [title, setTitle] = React.useState("")
  const [body, setBody] = React.useState("")
  const [selectedTags, setSelectedTags] = React.useState<string[]>([])
  const [photos, setPhotos] = React.useState<UploadedPhotoItem[]>([])
  const [uploading, setUploading] = React.useState(false)
  const [submitting, setSubmitting] = React.useState(false)
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null)

  /**
   * Toggles a single fixed-taxonomy tag on the review draft (max 5 tags).
   */
  function toggleTag(tag: string) {
    setSelectedTags((prev) =>
      prev.includes(tag)
        ? prev.filter((item) => item !== tag)
        : prev.length < 5
          ? [...prev, tag]
          : prev
    )
  }

  /**
   * Validates selected image files (JPG/PNG/WEBP <= 5 MB, max 4 total) and uploads
   * immediately via `/store/reviews/uploads` with server-side EXIF stripping.
   */
  async function handleFileSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(event.target.files ?? [])
    event.target.value = ""
    if (picked.length === 0) {
      return
    }
    setErrorMsg(null)

    if (photos.length + picked.length > MAX_PHOTOS) {
      setErrorMsg(`You can attach up to ${MAX_PHOTOS} photos per review.`)
      return
    }

    for (const file of picked) {
      if (!ALLOWED_MIME_TYPES.has(file.type.toLowerCase())) {
        setErrorMsg("Only JPG, PNG, or WEBP photos are supported.")
        return
      }
      if (file.size > MAX_FILE_BYTES) {
        setErrorMsg(`${file.name} is larger than 5 MB. Please pick a smaller photo.`)
        return
      }
    }

    setUploading(true)
    try {
      const formData = new FormData()
      formData.append("session_token", sessionToken)
      for (const file of picked) {
        formData.append("files", file)
      }

      const res = await fetch(`${getBackendUrl()}/store/reviews/uploads`, {
        method: "POST",
        headers: buildStoreHeaders({
          "x-review-session-token": sessionToken,
        }),
        body: formData,
      })

      const payload = (await res.json()) as {
        files?: UploadedPhotoItem[]
        message?: string
      }

      if (!res.ok) {
        throw new Error(payload.message || "Could not upload photos.")
      }

      setPhotos((prev) => [...prev, ...(payload.files ?? [])].slice(0, MAX_PHOTOS))
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Network error while uploading photos. Please try again."
      )
    } finally {
      setUploading(false)
    }
  }

  /**
   * Validates star rating, title, and body length and publishes the verified review.
   */
  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    setErrorMsg(null)

    if (rating < 1 || rating > 5) {
      setErrorMsg("Please choose a star rating from 1 to 5.")
      return
    }
    if (!title.trim() || title.trim().length > 80) {
      setErrorMsg("Add a short review title (up to 80 characters).")
      return
    }
    const bodyLen = body.trim().length
    if (bodyLen < 20 || bodyLen > 2000) {
      setErrorMsg("Please write between 20 and 2,000 characters.")
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch(`${getBackendUrl()}/store/reviews`, {
        method: "POST",
        headers: buildStoreHeaders({
          "content-type": "application/json",
        }),
        body: JSON.stringify({
          session_token: sessionToken,
          product_id: productId,
          rating,
          title: title.trim(),
          body: body.trim(),
          tags: selectedTags,
          image_ids: photos.map((p) => p.file_id),
          images: photos,
        }),
      })

      const payload = (await res.json()) as {
        review?: StorePublicReview
        message?: string
      }

      if (!res.ok || !payload.review) {
        throw new Error(payload.message || "Could not publish review.")
      }

      onSubmitted(payload.review)
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Network error while submitting your review."
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-[20px]">
      {/* Product context */}
      <div className="flex items-center gap-[12px] border border-[#e5e5e5] bg-[#f9f9f9] p-[12px]">
        <div className="relative size-[48px] shrink-0 overflow-hidden bg-white">
          <Image
            src={productThumbnail || "/images/products/magnesium-glycinate-1.webp"}
            alt={productTitle}
            fill
            unoptimized
            className="object-cover"
            loading="eager"
          />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-manrope text-[16px] font-semibold text-black">
            {productTitle}
          </p>
          <p className="font-geistMono text-[12px] uppercase text-[#666]">
            {`Posting as "${displayNamePreview}" · Verified buyer`}
          </p>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="border border-[#c62828] bg-[#fff5f5] p-[12px] font-manrope text-[14px] text-[#b71c1c]"
        >
          {errorMsg}
        </div>
      )}

      {/* Star Rating */}
      <div className="flex flex-col gap-[8px]">
        <span className="font-geistMono text-[12px] font-medium uppercase text-black">
          OVERALL RATING
        </span>
        <div className="flex items-center gap-[8px]" role="radiogroup" aria-label="Star rating">
          {[1, 2, 3, 4, 5].map((star) => {
            const active = star <= rating
            return (
              <button
                key={star}
                type="button"
                role="radio"
                aria-checked={rating === star}
                aria-label={`${star} star${star === 1 ? "" : "s"}`}
                onClick={() => setRating(star)}
                className={cn(
                  "flex size-[40px] items-center justify-center border text-[20px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus",
                  active
                    ? "border-black bg-black text-white"
                    : "border-[#d6d6d6] bg-white text-[#666] hover:border-black"
                )}
              >
                ★
              </button>
            )
          })}
        </div>
      </div>

      {/* Title */}
      <div className="flex flex-col gap-[6px]">
        <div className="flex items-baseline justify-between">
          <label
            htmlFor="review-title-input"
            className="font-geistMono text-[12px] font-medium uppercase text-black"
          >
            HEADLINE
          </label>
          <span className="font-geistMono text-[12px] text-[#666]">
            {`${title.length}/80`}
          </span>
        </div>
        <input
          id="review-title-input"
          type="text"
          maxLength={80}
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Sum up your experience in a few words"
          className="h-[44px] w-full border border-black bg-white px-[12px] font-manrope text-[14px] text-black focus:outline-none focus:ring-2 focus:ring-accent-focus"
        />
      </div>

      {/* Review Body */}
      <div className="flex flex-col gap-[6px]">
        <div className="flex items-baseline justify-between">
          <label
            htmlFor="review-body-input"
            className="font-geistMono text-[12px] font-medium uppercase text-black"
          >
            YOUR REVIEW
          </label>
          <span className="font-geistMono text-[12px] text-[#666]">
            {`${body.trim().length}/2000 (min 20)`}
          </span>
        </div>
        <textarea
          id="review-body-input"
          rows={4}
          minLength={20}
          maxLength={2000}
          required
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Share dosing experience, digestion, or consistency..."
          className="w-full border border-black bg-white p-[12px] font-manrope text-[14px] text-black focus:outline-none focus:ring-2 focus:ring-accent-focus"
        />
      </div>

      {/* Optional Tags */}
      {allowedTags.length > 0 && (
        <div className="flex flex-col gap-[8px]">
          <span className="font-geistMono text-[12px] font-medium uppercase text-black">
            HIGHLIGHTS (OPTIONAL)
          </span>
          <div className="flex flex-wrap gap-[8px]">
            {allowedTags.map((tag) => {
              const selected = selectedTags.includes(tag)
              return (
                <button
                  key={tag}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleTag(tag)}
                  className={cn(
                    "border px-[10px] py-[6px] font-geistMono text-[12px] uppercase transition-colors",
                    selected
                      ? "border-black bg-black text-white"
                      : "border-[#d6d6d6] bg-white text-black hover:border-black"
                  )}
                >
                  {tag}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Optional Photo Upload */}
      <div className="flex flex-col gap-[8px]">
        <div className="flex items-baseline justify-between">
          <label
            htmlFor="review-photo-input"
            className="font-geistMono text-[12px] font-medium uppercase text-black"
          >
            PHOTOS (OPTIONAL, MAX 4 · 5 MB EACH)
          </label>
          <span className="font-geistMono text-[12px] text-[#666]">
            {`${photos.length}/4`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-[10px]">
          {photos.map((photo) => (
            <div
              key={photo.file_id}
              className="relative size-[72px] border border-[#d6d6d6] bg-[#f5f5f5]"
            >
              <Image
                src={photo.url}
                alt="Uploaded review preview"
                fill
                unoptimized
                className="object-cover"
                loading="eager"
              />
              <button
                type="button"
                aria-label="Remove photo"
                onClick={() =>
                  setPhotos((prev) =>
                    prev.filter((item) => item.file_id !== photo.file_id)
                  )
                }
                className="absolute right-[2px] top-[2px] flex size-[20px] items-center justify-center bg-black text-[12px] text-white"
              >
                ×
              </button>
            </div>
          ))}

          {photos.length < MAX_PHOTOS && (
            <label
              htmlFor="review-photo-input"
              className={cn(
                "flex h-[72px] cursor-pointer items-center justify-center border border-dashed border-black px-[14px] font-geistMono text-[12px] uppercase text-black hover:bg-[#f5f5f5]",
                uploading && "pointer-events-none opacity-50"
              )}
            >
              {uploading ? "Uploading..." : "+ Add photo"}
            </label>
          )}
          <input
            id="review-photo-input"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            disabled={uploading || photos.length >= MAX_PHOTOS}
            onChange={(e) => void handleFileSelect(e)}
            className="sr-only"
          />
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-between gap-[12px] border-t border-[#e5e5e5] pt-[16px]">
        <div className="flex items-center gap-[8px]">{secondaryAction}</div>
        <button
          type="submit"
          disabled={submitting || uploading}
          className="inline-flex h-[46px] items-center justify-center bg-black px-[24px] font-manrope text-[14px] font-bold text-white transition-colors hover:bg-[#404040] disabled:opacity-50"
        >
          {submitting ? "Publishing..." : submitLabel}
        </button>
      </div>
    </form>
  )
}
