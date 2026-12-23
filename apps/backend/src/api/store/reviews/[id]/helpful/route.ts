import { createHash } from "crypto"
import type { ICacheService } from "@medusajs/framework/types"
import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError, Modules } from "@medusajs/framework/utils"
import { REVIEW_MODULE } from "../../../../../modules/review"
import type ReviewModuleService from "../../../../../modules/review/service"
import { markReviewHelpfulWorkflow } from "../../../../../workflows/review"

const memoryHelpfulVotes = new Set<string>()
const HELPFUL_COOKIE_MAX_AGE_SECONDS = 365 * 24 * 60 * 60

/**
 * Extracts one cookie value safely without adding external cookie-parser dependencies.
 */
function readCookieValue(
  rawCookieHeader: string | undefined,
  name: string
): string | null {
  if (!rawCookieHeader) {
    return null
  }
  const parts = rawCookieHeader.split(";")
  for (const part of parts) {
    const eq = part.indexOf("=")
    if (eq <= 0) {
      continue
    }
    const key = part.slice(0, eq).trim()
    if (key === name) {
      return decodeURIComponent(part.slice(eq + 1).trim())
    }
  }
  return null
}

/**
 * Increments a published review's helpful count by 1 once per browser/voter.
 * @oas [post] /store/reviews/{id}/helpful
 * operationId: PostStoreReviewHelpful
 * summary: Mark a product review as helpful once per browser
 * tags:
 *   - Store Reviews
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const reviewId = req.params.id
  const reviewService = req.scope.resolve<ReviewModuleService>(REVIEW_MODULE)
  const existing = await reviewService.retrieveReview(reviewId)

  if (!existing || existing.status !== "published" || existing.deleted_at) {
    throw new MedusaError(MedusaError.Types.NOT_FOUND, "Review not found.")
  }

  const cookieName = `halden_helpful_${reviewId}`
  if (readCookieValue(req.headers.cookie, cookieName) === "1") {
    res.json({
      id: existing.id,
      helpful_count: Number(existing.helpful_count ?? 0),
      already_voted: true,
    })
    return
  }

  const voterIp =
    (typeof req.headers["x-forwarded-for"] === "string"
      ? req.headers["x-forwarded-for"].split(",")[0].trim()
      : req.ip) || "unknown"
  const ua = String(req.headers["user-agent"] ?? "")
  const browserHint = String(req.headers["x-halden-voter-id"] ?? "")
  const fingerprint = createHash("sha256")
    .update(`${reviewId}:${voterIp}:${ua}:${browserHint}`)
    .digest("hex")

  let cache: ICacheService | null = null
  try {
    cache = req.scope.resolve<ICacheService>(Modules.CACHE, {
      allowUnregistered: true,
    })
  } catch {
    cache = null
  }

  if (cache?.get && cache?.set) {
    const cacheKey = `review:helpful:${fingerprint}`
    const already = await cache.get<boolean>(cacheKey)
    if (already) {
      res.json({
        id: existing.id,
        helpful_count: Number(existing.helpful_count ?? 0),
        already_voted: true,
      })
      return
    }
    await cache.set(cacheKey, true, 30 * 24 * 60 * 60)
  } else {
    if (memoryHelpfulVotes.has(fingerprint)) {
      res.json({
        id: existing.id,
        helpful_count: Number(existing.helpful_count ?? 0),
        already_voted: true,
      })
      return
    }
    memoryHelpfulVotes.add(fingerprint)
  }

  const { result } = await markReviewHelpfulWorkflow(req.scope).run({
    input: { review_id: existing.id },
  })

  res.setHeader(
    "Set-Cookie",
    `${cookieName}=1; Path=/; Max-Age=${HELPFUL_COOKIE_MAX_AGE_SECONDS}; SameSite=Lax`
  )

  res.json({
    id: result.id,
    helpful_count: result.helpful_count,
    already_voted: false,
  })
}
