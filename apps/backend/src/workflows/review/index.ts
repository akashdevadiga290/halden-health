import type {
  ICustomerModuleService,
  IEventBusModuleService,
  MedusaContainer,
  RemoteQueryFunction,
} from "@medusajs/framework/types"
import {
  ContainerRegistrationKeys,
  MedusaError,
  Modules,
} from "@medusajs/framework/utils"
import {
  StepResponse,
  WorkflowResponse,
  createStep,
  createWorkflow,
} from "@medusajs/framework/workflows-sdk"
import { dispatchHaldenEmail, resolveStorefrontBaseUrl } from "../../modules/integration/email-dispatcher"
import {
  MAX_REVIEW_IMAGES,
  REVIEW_MODULE,
  computeProductReviewStats,
  enforceReviewVerifyRateLimit,
  formatReviewerDisplayName,
  generateReviewRequestToken,
  getAllowedReviewTagsForGoal,
  hashReviewToken,
  invalidateReviewStatsCache,
  sanitizeReviewText,
  signReviewSessionToken,
  verifyReviewSessionToken,
} from "../../modules/review"
import type ReviewModuleService from "../../modules/review/service"
import { SUBSCRIPTION_MODULE } from "../../modules/subscription"
import type SubscriptionModuleService from "../../modules/subscription/service"

const BAD_ORDER_OR_EMAIL_MESSAGE =
  "We couldn’t find that order. Check the number in your confirmation email."

const SIXTY_DAYS_MS = 60 * 24 * 60 * 60 * 1000
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000

export type EligibleReviewProduct = {
  product_id: string
  line_item_id: string
  title: string
  handle: string | null
  thumbnail: string | null
  goal_slug: string | null
  allowed_tags: string[]
  already_reviewed: boolean
}

export type VerifyReviewEligibilityInput = {
  order_id?: string | null
  display_id?: number | string | null
  email?: string | null
  product_id?: string | null
  token?: string | null
  source?: "pdp" | "email"
  ip?: string | null
  skip_rate_limit?: boolean
  now?: string | Date
}

export type VerifyReviewEligibilityResult = {
  session_token: string
  order: {
    id: string
    display_id: number | null
    created_at: string | null
  }
  display_name_preview: string
  source: "pdp" | "email"
  review_request_id: string | null
  items: EligibleReviewProduct[]
  all_reviewed: boolean
}

export type CreateReviewInput = {
  session_token: string
  product_id: string
  rating: number
  title: string
  body: string
  tags?: string[]
  images?: Array<{ file_id: string; url: string }>
  now?: string | Date
}

export type AdminUpdateReviewInput = {
  id: string
  status?: "published" | "draft"
  tags?: string[]
  reply?: string | null
  remove_image_id?: string | null
}

export type SendReviewRequestInput = {
  order_id: string
  reminder?: boolean
  force_resend?: boolean
  skip_already_reviewed_check?: boolean
  now?: string | Date
}

type OrderFulfillmentRow = {
  id?: string
  shipped_at?: string | Date | null
  delivered_at?: string | Date | null
  canceled_at?: string | Date | null
}

type OrderItemRow = {
  id: string
  title?: string | null
  product_id?: string | null
  product?: {
    id?: string
    title?: string | null
    handle?: string | null
    thumbnail?: string | null
    metadata?: Record<string, unknown> | null
  } | null
}

type OrderGraphRow = {
  id: string
  display_id?: number | null
  email?: string | null
  status?: string | null
  canceled_at?: string | Date | null
  created_at?: string | Date | null
  customer_id?: string | null
  customer?: {
    id?: string
    first_name?: string | null
    last_name?: string | null
    email?: string | null
    metadata?: Record<string, unknown> | null
  } | null
  shipping_address?: {
    first_name?: string | null
    last_name?: string | null
  } | null
  items?: OrderItemRow[] | null
  fulfillments?: OrderFulfillmentRow[] | null
}

/**
 * Safely emits an event on the Medusa Event Bus when registered.
 */
async function emitReviewEvent(
  container: MedusaContainer,
  name: string,
  data: Record<string, unknown>
): Promise<void> {
  try {
    const eventBus = container.resolve<IEventBusModuleService>(
      Modules.EVENT_BUS,
      { allowUnregistered: true }
    )
    if (eventBus?.emit) {
      await eventBus.emit({ name, data })
    }
  } catch {
    // Do not fail mutations when event bus is absent in lightweight unit containers
  }
}

/**
 * Parses an order lookup key supporting numeric display IDs (e.g. "#1042" or "1042") or order IDs ("order_...").
 */
function parseOrderLookup(rawOrderKey: string): {
  displayId: number | null
  orderId: string | null
} {
  const cleaned = rawOrderKey.trim()
  if (!cleaned) {
    return { displayId: null, orderId: null }
  }
  const stripped = cleaned.replace(/^#/, "")
  if (/^\d+$/.test(stripped)) {
    return { displayId: Number(stripped), orderId: null }
  }
  return { displayId: null, orderId: cleaned }
}

/**
 * Loads an order graph row including items, fulfillments, shipping address, and customer metadata.
 */
async function fetchOrderForReview(
  container: MedusaContainer,
  lookup: { orderId?: string | null; displayId?: number | null }
): Promise<OrderGraphRow | null> {
  const query = container.resolve<RemoteQueryFunction>(
    ContainerRegistrationKeys.QUERY
  )

  const filters: Record<string, unknown> = {}
  if (lookup.orderId) {
    filters.id = lookup.orderId
  } else if (typeof lookup.displayId === "number") {
    filters.display_id = lookup.displayId
  } else {
    return null
  }

  const { data } = await query.graph({
    entity: "order",
    fields: [
      "id",
      "display_id",
      "email",
      "status",
      "canceled_at",
      "created_at",
      "customer_id",
      "customer.id",
      "customer.first_name",
      "customer.last_name",
      "customer.email",
      "customer.metadata",
      "shipping_address.first_name",
      "shipping_address.last_name",
      "items.id",
      "items.title",
      "items.product_id",
      "items.product.id",
      "items.product.title",
      "items.product.handle",
      "items.product.thumbnail",
      "items.product.metadata",
      "fulfillments.id",
      "fulfillments.shipped_at",
      "fulfillments.delivered_at",
      "fulfillments.canceled_at",
    ],
    filters,
  })

  return (data?.[0] as OrderGraphRow | undefined) ?? null
}

/**
 * Runs checks 1-6 against an order or review-request token, returning eligible items
 * and a signed 30-minute review session token.
 */
export async function executeVerifyReviewEligibility(
  container: MedusaContainer,
  input: VerifyReviewEligibilityInput
): Promise<VerifyReviewEligibilityResult> {
  const reviewService = container.resolve<ReviewModuleService>(REVIEW_MODULE)
  const now = input.now ? new Date(input.now) : new Date()

  let reviewRequestId: string | null = null
  let orderLookup: { orderId?: string | null; displayId?: number | null } = {}
  let source: "pdp" | "email" = input.source ?? "pdp"
  let skipEmailMatch = false

  if (input.token) {
    source = "email"
    skipEmailMatch = true
    const tokenHash = hashReviewToken(input.token)
    const requests = await reviewService.listReviewRequests({
      token_hash: tokenHash,
    })
    const reqRecord = requests[0]
    if (!reqRecord) {
      throw new MedusaError(
        MedusaError.Types.NOT_FOUND,
        "This link has expired. Review from the product page instead."
      )
    }

    // Check 6: Request freshness (60 days max)
    if (new Date(reqRecord.expires_at).getTime() <= now.getTime()) {
      throw new MedusaError(
        MedusaError.Types.NOT_ALLOWED,
        "This link has expired. Review from the product page instead."
      )
    }

    reviewRequestId = reqRecord.id
    orderLookup = { orderId: reqRecord.order_id }
  } else {
    const rawOrderRef = String(
      input.order_id ?? input.display_id ?? ""
    ).trim()

    if (!input.skip_rate_limit) {
      await enforceReviewVerifyRateLimit(container, {
        ip: input.ip ?? "unknown",
        orderKey: rawOrderRef,
      })
    }

    orderLookup = parseOrderLookup(rawOrderRef)
  }

  // Check 1: Order exists
  const order = await fetchOrderForReview(container, orderLookup)
  if (!order) {
    throw new MedusaError(
      MedusaError.Types.NOT_FOUND,
      BAD_ORDER_OR_EMAIL_MESSAGE
    )
  }

  // Check 2: Email matches order's email (identical error message prevents probing)
  const orderEmail = String(order.email ?? order.customer?.email ?? "")
    .trim()
    .toLowerCase()
  if (!skipEmailMatch) {
    const enteredEmail = String(input.email ?? "")
      .trim()
      .toLowerCase()
    if (!orderEmail || !enteredEmail || enteredEmail !== orderEmail) {
      throw new MedusaError(
        MedusaError.Types.NOT_FOUND,
        BAD_ORDER_OR_EMAIL_MESSAGE
      )
    }
  }

  // Deduplicate order items by product_id (two variants of same product = one review)
  const itemByProduct = new Map<string, OrderItemRow>()
  for (const item of order.items ?? []) {
    const pid = item.product_id ?? item.product?.id ?? null
    if (pid && !itemByProduct.has(pid)) {
      itemByProduct.set(pid, item)
    }
  }

  // Check 3: Product is in the order (when verifying for a specific PDP product)
  if (input.product_id && !itemByProduct.has(input.product_id)) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "This product isn’t in that order."
    )
  }

  // Check 4: Order has shipped / not cancelled
  const activeFulfillments = (order.fulfillments ?? []).filter(
    (f) => !f.canceled_at
  )
  const hasShipped = activeFulfillments.some(
    (f) => Boolean(f.shipped_at) || Boolean(f.delivered_at)
  )
  if (order.status === "canceled" || Boolean(order.canceled_at) || !hasShipped) {
    throw new MedusaError(
      MedusaError.Types.NOT_ALLOWED,
      "You can review this once your order has arrived."
    )
  }

  // Check 5: Existing reviews on this order
  const existingReviews = await reviewService.listReviews({
    order_id: order.id,
  })
  const reviewedProductIds = new Set(
    existingReviews.map((rev) => rev.product_id)
  )

  if (input.product_id && reviewedProductIds.has(input.product_id)) {
    throw new MedusaError(
      MedusaError.Types.DUPLICATE_ERROR,
      "You’ve already reviewed this product for this order."
    )
  }

  const items: EligibleReviewProduct[] = Array.from(itemByProduct.entries()).map(
    ([productId, item]) => {
      const meta = (item.product?.metadata ?? {}) as Record<string, unknown>
      const goalSlug =
        typeof meta.primary_goal === "string" ? meta.primary_goal : null
      return {
        product_id: productId,
        line_item_id: item.id,
        title: item.product?.title ?? item.title ?? "Halden supplement",
        handle: item.product?.handle ?? null,
        thumbnail: item.product?.thumbnail ?? null,
        goal_slug: goalSlug,
        allowed_tags: getAllowedReviewTagsForGoal(goalSlug),
        already_reviewed: reviewedProductIds.has(productId),
      }
    }
  )

  const eligibleIds = items
    .filter((item) => !item.already_reviewed)
    .map((item) => item.product_id)

  const sessionToken = signReviewSessionToken(
    {
      order_id: order.id,
      display_id: order.display_id ?? null,
      email: orderEmail,
      customer_id: order.customer_id ?? order.customer?.id ?? null,
      eligible_product_ids: eligibleIds,
      source,
      review_request_id: reviewRequestId,
    },
    now.getTime()
  )

  const displayName = formatReviewerDisplayName({
    firstName: order.customer?.first_name ?? order.shipping_address?.first_name,
    lastName: order.customer?.last_name ?? order.shipping_address?.last_name,
    email: orderEmail,
  })

  return {
    session_token: sessionToken,
    order: {
      id: order.id,
      display_id: order.display_id ?? null,
      created_at: order.created_at
        ? new Date(order.created_at).toISOString()
        : null,
    },
    display_name_preview: displayName,
    source,
    review_request_id: reviewRequestId,
    items,
    all_reviewed: items.length > 0 && eligibleIds.length === 0,
  }
}

/**
 * Computes subscription tenure in whole months for a customer + product when subscribed.
 */
async function resolveSubscribedMonths(
  container: MedusaContainer,
  customerId: string | null,
  productId: string,
  now: Date
): Promise<number | null> {
  if (!customerId) {
    return null
  }

  let subService: SubscriptionModuleService | null = null
  try {
    subService = container.resolve<SubscriptionModuleService>(
      SUBSCRIPTION_MODULE,
      { allowUnregistered: true }
    )
  } catch {
    subService = null
  }

  if (!subService?.listSubscriptions) {
    return null
  }

  try {
    const subs = await subService.listSubscriptions(
      { customer_id: customerId },
      { relations: ["items"] }
    )
    const matching = subs.filter((sub) =>
      ((sub as { items?: Array<{ product_id: string }> }).items ?? []).some(
        (item) => item.product_id === productId
      )
    )
    if (matching.length === 0) {
      return null
    }

    const earliestMs = Math.min(
      ...matching.map((sub) =>
        new Date(
          (sub as { created_at?: string | Date }).created_at ?? now
        ).getTime()
      )
    )
    const diffMonths = Math.floor(
      Math.max(0, now.getTime() - earliestMs) / (30 * 24 * 60 * 60 * 1000)
    )
    return Math.max(1, diffMonths)
  } catch {
    return null
  }
}

/**
 * Re-validates order eligibility and creates a published verified buyer review with images and links.
 */
export async function executeCreateReview(
  container: MedusaContainer,
  input: CreateReviewInput
) {
  const now = input.now ? new Date(input.now) : new Date()
  const claims = verifyReviewSessionToken(input.session_token, now.getTime())

  const verification = await executeVerifyReviewEligibility(container, {
    order_id: claims.order_id,
    email: claims.email,
    product_id: input.product_id,
    source: claims.source,
    skip_rate_limit: true,
    now,
  })

  const targetItem = verification.items.find(
    (item) => item.product_id === input.product_id
  )
  if (!targetItem) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "This product isn’t in that order."
    )
  }

  const cleanTitle = sanitizeReviewText(input.title).slice(0, 80)
  const cleanBody = sanitizeReviewText(input.body)
  if (!cleanTitle) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Review title is required."
    )
  }
  if (cleanBody.length < 20 || cleanBody.length > 2000) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Review text must be between 20 and 2,000 characters."
    )
  }

  const rating = Math.round(Number(input.rating))
  if (Number.isNaN(rating) || rating < 1 || rating > 5) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Rating must be between 1 and 5."
    )
  }

  const allowedTagSet = new Set(targetItem.allowed_tags)
  const filteredTags = (input.tags ?? [])
    .map((tag) => String(tag).trim())
    .filter((tag) => allowedTagSet.has(tag))
    .slice(0, 5)

  const uploadedImages = (input.images ?? []).slice(0, MAX_REVIEW_IMAGES)
  const subscribedMonths = await resolveSubscribedMonths(
    container,
    claims.customer_id,
    input.product_id,
    now
  )

  const reviewService = container.resolve<ReviewModuleService>(REVIEW_MODULE)
  const created = await reviewService.createReviews({
    product_id: input.product_id,
    order_id: claims.order_id,
    line_item_id: targetItem.line_item_id,
    customer_id: claims.customer_id,
    email: claims.email,
    display_name: verification.display_name_preview,
    rating,
    title: cleanTitle,
    body: cleanBody,
    tags: filteredTags as unknown as Record<string, unknown>,
    status: "published",
    source: claims.source,
    helpful_count: 0,
    subscribed_months: subscribedMonths,
    is_demo_data: false,
    reviewed_at: now,
  })

  if (uploadedImages.length > 0) {
    await reviewService.createReviewImages(
      uploadedImages.map((img, idx) => ({
        review_id: created.id,
        file_id: img.file_id,
        url: img.url,
        sort: idx,
      }))
    )
  }

  // Create Medusa Remote Links safely
  try {
    const remoteLink = container.resolve(ContainerRegistrationKeys.LINK, {
      allowUnregistered: true,
    }) as {
      create?: (links: Array<Record<string, Record<string, string>>>) => Promise<unknown>
    } | null
    if (remoteLink?.create) {
      const links: Array<Record<string, Record<string, string>>> = [
        {
          [Modules.PRODUCT]: { product_id: input.product_id },
          [REVIEW_MODULE]: { review_id: created.id },
        },
        {
          [Modules.ORDER]: { order_id: claims.order_id },
          [REVIEW_MODULE]: { review_id: created.id },
        },
      ]
      if (claims.customer_id) {
        links.push({
          [Modules.CUSTOMER]: { customer_id: claims.customer_id },
          [REVIEW_MODULE]: { review_id: created.id },
        })
      }
      await remoteLink.create(links)
    }
  } catch {
    // Do not fail review creation if link registration is stubbed in isolated tests
  }

  // Mark review request completed when every item on the order has been reviewed
  if (claims.review_request_id) {
    const remainingCount = verification.items.filter(
      (item) => !item.already_reviewed && item.product_id !== input.product_id
    ).length
    if (remainingCount === 0) {
      await reviewService.updateReviewRequests({
        id: claims.review_request_id,
        completed_at: now,
      })
    }
  }

  await invalidateReviewStatsCache(container, input.product_id)
  await emitReviewEvent(container, "review.created", {
    id: created.id,
    product_id: input.product_id,
    order_id: claims.order_id,
    rating,
    source: claims.source,
  })

  const fullReview = await reviewService.retrieveReview(created.id, {
    relations: ["images"],
  })
  return fullReview
}

/**
 * Updates moderation status, tags, staff reply, or removes a single photo, then invalidates cache.
 */
export async function executeUpdateReviewStatus(
  container: MedusaContainer,
  input: AdminUpdateReviewInput
) {
  const reviewService = container.resolve<ReviewModuleService>(REVIEW_MODULE)
  const existing = await reviewService.retrieveReview(input.id, {
    relations: ["images"],
  })

  if (input.remove_image_id) {
    const targetImg = (existing.images ?? []).find(
      (img) => img.id === input.remove_image_id
    )
    if (targetImg) {
      await reviewService.deleteReviewImages(targetImg.id)
    }
  }

  const updatePayload: Record<string, unknown> = { id: input.id }
  if (input.status !== undefined) {
    updatePayload.status = input.status
  }
  if (input.tags !== undefined) {
    updatePayload.tags = input.tags.map((t) => String(t).trim()).filter(Boolean)
  }
  if (input.reply !== undefined) {
    const cleanReply = input.reply ? sanitizeReviewText(input.reply) : null
    updatePayload.reply = cleanReply
    updatePayload.reply_updated_at = cleanReply ? new Date() : null
  }

  const updated =
    Object.keys(updatePayload).length > 1
      ? await reviewService.updateReviews(
          updatePayload as { id: string; [key: string]: unknown }
        )
      : existing

  await invalidateReviewStatsCache(container, existing.product_id)
  await emitReviewEvent(container, "review.updated", {
    id: existing.id,
    product_id: existing.product_id,
    status: updated.status,
  })

  return reviewService.retrieveReview(existing.id, { relations: ["images"] })
}

/**
 * Soft-deletes a review (restorable for 30 days) and invalidates product review stats cache.
 */
export async function executeDeleteReview(
  container: MedusaContainer,
  reviewId: string
) {
  const reviewService = container.resolve<ReviewModuleService>(REVIEW_MODULE)
  const existing = await reviewService.retrieveReview(reviewId)

  await reviewService.softDeleteReviews([reviewId])
  await invalidateReviewStatsCache(container, existing.product_id)
  await emitReviewEvent(container, "review.deleted", {
    id: existing.id,
    product_id: existing.product_id,
  })

  return { id: existing.id, deleted: true }
}

/**
 * Restores a soft-deleted review when deleted within the last 30 days.
 */
export async function executeRestoreReview(
  container: MedusaContainer,
  reviewId: string,
  now = new Date()
) {
  const reviewService = container.resolve<ReviewModuleService>(REVIEW_MODULE)
  const rows = await reviewService.listReviews(
    { id: reviewId },
    { withDeleted: true }
  )
  const existing = rows[0]
  if (!existing) {
    throw new MedusaError(MedusaError.Types.NOT_FOUND, "Review not found.")
  }

  if (!existing.deleted_at) {
    return reviewService.retrieveReview(reviewId, { relations: ["images"] })
  }

  const ageMs = now.getTime() - new Date(existing.deleted_at).getTime()
  if (ageMs > THIRTY_DAYS_MS) {
    throw new MedusaError(
      MedusaError.Types.NOT_ALLOWED,
      "This review was deleted more than 30 days ago and can no longer be restored."
    )
  }

  await reviewService.restoreReviews([reviewId])
  await invalidateReviewStatsCache(container, existing.product_id)
  await emitReviewEvent(container, "review.restored", {
    id: existing.id,
    product_id: existing.product_id,
  })

  return reviewService.retrieveReview(reviewId, { relations: ["images"] })
}

/**
 * Creates or updates a single ReviewRequest per order, generates a 32-byte token (stored hashed),
 * and dispatches the review request or 7-day reminder email through Medusa's Notification Module.
 */
export async function executeSendReviewRequest(
  container: MedusaContainer,
  input: SendReviewRequestInput
) {
  const now = input.now ? new Date(input.now) : new Date()
  const reviewService = container.resolve<ReviewModuleService>(REVIEW_MODULE)
  const order = await fetchOrderForReview(container, { orderId: input.order_id })

  if (!order) {
    throw new MedusaError(MedusaError.Types.NOT_FOUND, "Order not found.")
  }

  const email = String(order.email ?? order.customer?.email ?? "").trim()
  if (!email) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Order has no customer email address."
    )
  }

  // Respect customer review email opt-out flag (`review_emails: false`) unless forced by admin
  const customerMeta = (order.customer?.metadata ?? {}) as Record<
    string,
    unknown
  >
  if (customerMeta.review_emails === false && !input.force_resend) {
    return {
      sent: false,
      skipped_reason: "Customer opted out of review emails.",
      order_id: order.id,
      review_request_id: null,
    }
  }

  const itemByProduct = new Map<string, OrderItemRow>()
  for (const item of order.items ?? []) {
    const pid = item.product_id ?? item.product?.id ?? null
    if (pid && !itemByProduct.has(pid)) {
      itemByProduct.set(pid, item)
    }
  }

  const existingOrderReviews = await reviewService.listReviews({
    order_id: order.id,
  })
  const reviewedOnOrder = new Set(
    existingOrderReviews.map((rev) => rev.product_id)
  )

  // Skip products customer reviewed within last 180 days (unless admin forces resend)
  const customerReviewedRecently = new Set<string>()
  const customerId = order.customer_id ?? order.customer?.id ?? null
  if (customerId && !input.force_resend && !input.skip_already_reviewed_check) {
    const cutoff = now.getTime() - 180 * 24 * 60 * 60 * 1000
    const recentCustomerReviews = await reviewService.listReviews({
      customer_id: customerId,
    })
    for (const rev of recentCustomerReviews) {
      const reviewedTime = new Date(
        rev.reviewed_at ?? (rev as { created_at?: string | Date }).created_at ?? now
      ).getTime()
      if (reviewedTime >= cutoff) {
        customerReviewedRecently.add(rev.product_id)
      }
    }
  }

  const eligibleProducts = Array.from(itemByProduct.entries())
    .filter(([pid]) => {
      if (reviewedOnOrder.has(pid)) {
        return false
      }
      if (!input.reminder && customerReviewedRecently.has(pid)) {
        return false
      }
      return true
    })
    .map(([pid, item]) => ({
      product_id: pid,
      title: item.product?.title ?? item.title ?? "Halden supplement",
      thumbnail: item.product?.thumbnail ?? null,
    }))

  if (eligibleProducts.length === 0) {
    return {
      sent: false,
      skipped_reason: "All products in this order were already reviewed.",
      order_id: order.id,
      review_request_id: null,
    }
  }

  const { token, tokenHash } = generateReviewRequestToken()
  const expiresAt = new Date(now.getTime() + SIXTY_DAYS_MS)
  const existingReqs = await reviewService.listReviewRequests({
    order_id: order.id,
  })

  let requestRecord = existingReqs[0]
  if (!requestRecord) {
    requestRecord = await reviewService.createReviewRequests({
      order_id: order.id,
      customer_id: customerId,
      email,
      token_hash: tokenHash,
      sent_at: now,
      reminder_sent_at: input.reminder ? now : null,
      expires_at: expiresAt,
      completed_at: null,
    })
  } else {
    requestRecord = await reviewService.updateReviewRequests({
      id: requestRecord.id,
      email,
      token_hash: tokenHash,
      expires_at: expiresAt,
      ...(input.reminder ? { reminder_sent_at: now } : { sent_at: now }),
    })
  }

  // Link Order <-> ReviewRequest
  try {
    const remoteLink = container.resolve(ContainerRegistrationKeys.LINK, {
      allowUnregistered: true,
    }) as {
      create?: (links: Array<Record<string, Record<string, string>>>) => Promise<unknown>
    } | null
    if (remoteLink?.create && existingReqs.length === 0) {
      await remoteLink.create([
        {
          [Modules.ORDER]: { order_id: order.id },
          [REVIEW_MODULE]: { review_request_id: requestRecord.id },
        },
      ])
    }
  } catch {
    // Non-fatal in lightweight test containers
  }

  const baseUrl = resolveStorefrontBaseUrl()
  const reviewUrl = `${baseUrl}/review/${encodeURIComponent(token)}`
  const unsubscribeUrl = `${reviewUrl}?unsubscribe=1`

  const productsPayload = eligibleProducts.map((p) => ({
    ...p,
    star_urls: [1, 2, 3, 4, 5].map((rating) => ({
      rating,
      url: `${reviewUrl}?product=${encodeURIComponent(p.product_id)}&rating=${rating}`,
    })),
  }))

  const emailResult = await dispatchHaldenEmail(container, {
    to: email,
    template: input.reminder ? "review-reminder" : "review-request",
    operation: input.reminder ? "review_reminder" : "review_request",
    entity_type: "review_request",
    entity_id: requestRecord.id,
    idempotency_key: `review-${input.reminder ? "reminder" : "request"}-${order.id}-${tokenHash.slice(0, 8)}`,
    data: {
      order_id: order.id,
      display_id: order.display_id ?? null,
      review_url: reviewUrl,
      unsubscribe_url: unsubscribeUrl,
      products: productsPayload,
    },
  })

  return {
    sent: emailResult.sent,
    provider: emailResult.provider,
    skipped_reason: emailResult.skipped_reason,
    error: emailResult.error,
    order_id: order.id,
    review_request_id: requestRecord.id,
    review_url: reviewUrl,
  }
}

const verifyEligibilityStep = createStep(
  "verify-eligibility",
  async (input: VerifyReviewEligibilityInput, { container }) => {
    const result = await executeVerifyReviewEligibility(container, input)
    return new StepResponse(result)
  }
)

/**
 * Verifies order eligibility (checks 1-6) for PDP or email token review entry.
 */
export const verifyReviewEligibilityWorkflow = createWorkflow(
  "verify-review-eligibility",
  (input: VerifyReviewEligibilityInput) => {
    const result = verifyEligibilityStep(input)
    return new WorkflowResponse(result)
  }
)

const createReviewStep = createStep(
  "create-review",
  async (input: CreateReviewInput, { container }) => {
    const review = await executeCreateReview(container, input)
    return new StepResponse(review, review.id)
  },
  async (createdId, { container }) => {
    if (!createdId) {
      return
    }
    const reviewService = container.resolve<ReviewModuleService>(REVIEW_MODULE)
    await reviewService.deleteReviews([createdId])
  }
)

/**
 * Creates a published verified review, saves photos, clears stats cache, and emits review.created.
 */
export const createReviewWorkflow = createWorkflow(
  "create-review",
  (input: CreateReviewInput) => {
    const review = createReviewStep(input)
    return new WorkflowResponse(review)
  }
)

const updateReviewStatusStep = createStep(
  "update-review-status",
  async (input: AdminUpdateReviewInput, { container }) => {
    const updated = await executeUpdateReviewStatus(container, input)
    return new StepResponse(updated)
  }
)

/**
 * Moderates review status, tags, staff reply, or single image removal.
 */
export const updateReviewStatusWorkflow = createWorkflow(
  "update-review-status",
  (input: AdminUpdateReviewInput) => {
    const updated = updateReviewStatusStep(input)
    return new WorkflowResponse(updated)
  }
)

const deleteReviewStep = createStep(
  "delete-review",
  async (input: { id: string }, { container }) => {
    const deleted = await executeDeleteReview(container, input.id)
    return new StepResponse(deleted)
  }
)

/**
 * Soft-deletes a review (30-day restore window) and clears stats cache.
 */
export const deleteReviewWorkflow = createWorkflow(
  "delete-review",
  (input: { id: string }) => {
    const deleted = deleteReviewStep(input)
    return new WorkflowResponse(deleted)
  }
)

const restoreReviewStep = createStep(
  "restore-review",
  async (input: { id: string }, { container }) => {
    const restored = await executeRestoreReview(container, input.id)
    return new StepResponse(restored)
  }
)

/**
 * Restores a soft-deleted review within 30 days of deletion.
 */
export const restoreReviewWorkflow = createWorkflow(
  "restore-review",
  (input: { id: string }) => {
    const restored = restoreReviewStep(input)
    return new WorkflowResponse(restored)
  }
)

const sendReviewRequestStep = createStep(
  "send-review-request",
  async (input: SendReviewRequestInput, { container }) => {
    const sent = await executeSendReviewRequest(container, input)
    return new StepResponse(sent)
  }
)

/**
 * Creates a ReviewRequest record and sends the verification review email (or 7-day reminder).
 */
export const sendReviewRequestWorkflow = createWorkflow(
  "send-review-request",
  (input: SendReviewRequestInput) => {
    const sent = sendReviewRequestStep(input)
    return new WorkflowResponse(sent)
  }
)

const markReviewHelpfulStep = createStep(
  "mark-review-helpful",
  async (input: { review_id: string }, { container }) => {
    const reviewService = container.resolve<ReviewModuleService>(REVIEW_MODULE)
    const existing = await reviewService.retrieveReview(input.review_id)
    if (!existing || existing.status !== "published" || existing.deleted_at) {
      throw new MedusaError(MedusaError.Types.NOT_FOUND, "Review not found.")
    }
    const nextCount = Number(existing.helpful_count ?? 0) + 1
    const updated = await reviewService.updateReviews({
      id: existing.id,
      helpful_count: nextCount,
    })
    return new StepResponse({
      id: updated.id,
      helpful_count: Number(updated.helpful_count ?? nextCount),
    })
  }
)

/**
 * Increments a published review's helpful counter inside a workflow step.
 */
export const markReviewHelpfulWorkflow = createWorkflow(
  "mark-review-helpful",
  (input: { review_id: string }) => {
    const res = markReviewHelpfulStep(input)
    return new WorkflowResponse(res)
  }
)

const unsubscribeReviewRequestStep = createStep(
  "unsubscribe-review-request",
  async (input: { token: string }, { container }) => {
    const reviewService = container.resolve<ReviewModuleService>(REVIEW_MODULE)
    const tokenHash = hashReviewToken(input.token)
    const requests = await reviewService.listReviewRequests({
      token_hash: tokenHash,
    })
    const requestRecord = requests[0]
    if (!requestRecord) {
      throw new MedusaError(
        MedusaError.Types.NOT_FOUND,
        "Invalid unsubscribe token."
      )
    }

    if (requestRecord.customer_id) {
      const customerModule = container.resolve<ICustomerModuleService>(
        Modules.CUSTOMER
      )
      const customer = await customerModule.retrieveCustomer(
        requestRecord.customer_id
      )
      const existingMeta = (customer.metadata ?? {}) as Record<string, unknown>
      await customerModule.updateCustomers(customer.id, {
        metadata: {
          ...existingMeta,
          review_emails: false,
        },
      })
    }

    if (!requestRecord.completed_at) {
      await reviewService.updateReviewRequests({
        id: requestRecord.id,
        completed_at: new Date(),
      })
    }

    return new StepResponse({ unsubscribed: true, review_emails: false })
  }
)

/**
 * Opts the customer owning a review-request token out of future review emails.
 */
export const unsubscribeReviewRequestWorkflow = createWorkflow(
  "unsubscribe-review-request",
  (input: { token: string }) => {
    const res = unsubscribeReviewRequestStep(input)
    return new WorkflowResponse(res)
  }
)

export { computeProductReviewStats }
