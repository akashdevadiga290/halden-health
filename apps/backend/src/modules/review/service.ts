import { createHash, randomBytes } from "crypto"
import { MedusaService } from "@medusajs/framework/utils"
import Review from "./models/review"
import ReviewImage from "./models/review-image"
import ReviewRequest from "./models/review-request"

export const DEFAULT_REVIEW_TAGS = [
  "Clear dosing",
  "Easy to digest",
  "Gentle on stomach",
  "Zero aftertaste",
  "Clean label",
  "Easy to swallow",
  "Consistent results",
  "Transparent batch COA",
] as const

const GOAL_SPECIFIC_TAGS: Record<string, string[]> = {
  sleep: ["Deeper sleep", "Calmer evenings", "No morning grogginess"],
  stress: ["Calmer baseline", "Steady mood", "Less tension"],
  focus: ["Sustained focus", "Zero jitters", "Clearer recall"],
  energy: ["Steady energy", "No afternoon crash", "Easy daily routine"],
  gut: ["Comfortable digestion", "Zero bloating", "Gentle fibre"],
  immunity: ["Daily resilience", "Well tolerated", "Clean formula"],
  "hair-and-skin": ["Skin hydration", "Stronger nails", "Easy to mix"],
  "healthy-ageing": ["Recovery support", "Joint comfort", "Daily staple"],
}

export type ReviewStarBreakdown = {
  5: number
  4: number
  3: number
  2: number
  1: number
}

export type ProductReviewStats = {
  average_rating: number
  review_count: number
  breakdown: ReviewStarBreakdown
  mentioned_tags: Array<{ tag: string; count: number }>
}

/**
 * Returns the fixed allowed review tag options for a product given its primary goal slug.
 */
export function getAllowedReviewTagsForGoal(goalSlug?: string | null): string[] {
  const normalized = String(goalSlug ?? "")
    .trim()
    .toLowerCase()
  const goalTags = GOAL_SPECIFIC_TAGS[normalized] ?? []
  return Array.from(new Set([...goalTags, ...DEFAULT_REVIEW_TAGS]))
}

/**
 * Escapes HTML special characters and strips embedded URLs from review text for safe rendering.
 */
export function sanitizeReviewText(raw: string): string {
  const withoutUrls = raw.replace(/https?:\/\/\S+|www\.\S+/gi, "[link removed]")
  return withoutUrls
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/\s+/g, " ")
    .trim()
}

/**
 * Formats a customer name into public display form ("Priya S."), falling back cleanly to email prefix.
 */
export function formatReviewerDisplayName(params: {
  firstName?: string | null
  lastName?: string | null
  email?: string | null
}): string {
  const first = String(params.firstName ?? "").trim()
  const last = String(params.lastName ?? "").trim()

  if (first && last) {
    return `${capitalizeWord(first)} ${last[0].toUpperCase()}.`
  }
  if (first) {
    return capitalizeWord(first)
  }

  const localPart = String(params.email ?? "")
    .split("@")[0]
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim()
  if (localPart) {
    const parts = localPart.split(/\s+/).filter(Boolean)
    if (parts.length >= 2) {
      return `${capitalizeWord(parts[0])} ${parts[1][0].toUpperCase()}.`
    }
    return capitalizeWord(parts[0])
  }

  return "Verified buyer"
}

/**
 * Capitalizes a single name segment cleanly.
 */
function capitalizeWord(word: string): string {
  if (!word) {
    return ""
  }
  return word[0].toUpperCase() + word.slice(1).toLowerCase()
}

/**
 * Computes live average rating, total count, 5-to-1 star breakdown, and top "Mentioned most" tags
 * from published reviews.
 */
export function computeProductReviewStats(
  reviews: Array<{
    rating: number
    tags?: unknown
    status?: string
    deleted_at?: Date | string | null
  }>
): ProductReviewStats {
  const published = reviews.filter(
    (row) => row.status === "published" && !row.deleted_at
  )
  const breakdown: ReviewStarBreakdown = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 }
  const tagCounts = new Map<string, number>()

  let ratingSum = 0
  for (const row of published) {
    const stars = Math.min(5, Math.max(1, Math.round(Number(row.rating) || 0))) as
      | 1
      | 2
      | 3
      | 4
      | 5
    breakdown[stars] += 1
    ratingSum += stars

    const rawTags = Array.isArray(row.tags) ? row.tags : []
    for (const tag of rawTags) {
      const clean = String(tag ?? "").trim()
      if (clean) {
        tagCounts.set(clean, (tagCounts.get(clean) ?? 0) + 1)
      }
    }
  }

  const count = published.length
  const average = count > 0 ? Math.round((ratingSum / count) * 10) / 10 : 0
  const mentioned_tags = Array.from(tagCounts.entries())
    .map(([tag, tagCount]) => ({ tag, count: tagCount }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
    .slice(0, 8)

  return {
    average_rating: average,
    review_count: count,
    breakdown,
    mentioned_tags,
  }
}

/**
 * Generates a 32-byte cryptographically random review-request token and its SHA-256 hash.
 */
export function generateReviewRequestToken(): {
  token: string
  tokenHash: string
} {
  const token = randomBytes(32).toString("base64url")
  return {
    token,
    tokenHash: hashReviewToken(token),
  }
}

/**
 * Computes the SHA-256 hex digest used to store and look up review-request tokens safely.
 */
export function hashReviewToken(token: string): string {
  return createHash("sha256").update(token.trim()).digest("hex")
}

/**
 * Medusa service providing CRUD operations for verified product reviews, review images,
 * and post-delivery review requests.
 */
class ReviewModuleService extends MedusaService({
  Review,
  ReviewImage,
  ReviewRequest,
}) {}

export default ReviewModuleService
