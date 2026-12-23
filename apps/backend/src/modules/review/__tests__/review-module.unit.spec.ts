import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { runReviewRequestsJob } from "../../../jobs/review-requests"
import {
  REVIEW_MODULE,
  computeProductReviewStats,
  hashReviewToken,
  resetReviewRateLimitsForTest,
  sanitizeReviewText,
  stripExifAndValidateReviewImage,
} from "../index"
import {
  executeCreateReview,
  executeDeleteReview,
  executeRestoreReview,
  executeUpdateReviewStatus,
  executeVerifyReviewEligibility,
} from "../../../workflows/review"

/**
 * Builds a minimal valid JPEG containing an APP1 EXIF segment for strip verification.
 */
function buildSampleJpegWithExif(exifText: string): Buffer {
  const soi = Buffer.from([0xff, 0xd8])
  const exifPayload = Buffer.from(`Exif\0\0${exifText}`, "utf8")
  const app1Header = Buffer.alloc(4)
  app1Header[0] = 0xff
  app1Header[1] = 0xe1
  app1Header.writeUInt16BE(exifPayload.length + 2, 2)
  const sos = Buffer.from([0xff, 0xda, 0x00, 0x08, 0x01, 0x02, 0x03, 0xff, 0xd9])
  return Buffer.concat([soi, app1Header, exifPayload, sos])
}

/**
 * Builds an in-memory mock Medusa container supporting Review, Order, Link, Notification, and Cache operations.
 */
function createMockReviewContainer() {
  const reviews: Array<Record<string, any>> = []
  const reviewImages: Array<Record<string, any>> = []
  const reviewRequests: Array<Record<string, any>> = []
  const orders: Array<Record<string, any>> = [
    {
      id: "order_1",
      display_id: 1042,
      email: "priya@haldenhealth.test",
      status: "completed",
      canceled_at: null,
      created_at: new Date("2026-11-01T10:00:00Z"),
      customer_id: "cus_1",
      customer: {
        id: "cus_1",
        first_name: "Priya",
        last_name: "Sharma",
        email: "priya@haldenhealth.test",
        metadata: {},
      },
      shipping_address: { first_name: "Priya", last_name: "Sharma" },
      items: [
        {
          id: "oi_1",
          product_id: "prod_mag",
          title: "Magnesium Glycinate",
          product: {
            id: "prod_mag",
            title: "Magnesium Glycinate",
            handle: "magnesium-glycinate",
            thumbnail: null,
            metadata: { primary_goal: "sleep" },
          },
        },
        {
          id: "oi_2",
          product_id: "prod_focus",
          title: "Focus Stack",
          product: {
            id: "prod_focus",
            title: "Focus Stack",
            handle: "focus-stack",
            thumbnail: null,
            metadata: { primary_goal: "focus" },
          },
        },
      ],
      fulfillments: [
        {
          id: "ful_1",
          shipped_at: new Date("2026-11-02T10:00:00Z"),
          delivered_at: new Date("2026-11-05T10:00:00Z"),
          canceled_at: null,
        },
      ],
    },
    {
      id: "order_unshipped",
      display_id: 1043,
      email: "priya@haldenhealth.test",
      status: "pending",
      canceled_at: null,
      created_at: new Date("2026-12-01T10:00:00Z"),
      customer_id: "cus_1",
      customer: {
        id: "cus_1",
        first_name: "Priya",
        last_name: "Sharma",
        email: "priya@haldenhealth.test",
        metadata: {},
      },
      items: [
        {
          id: "oi_3",
          product_id: "prod_mag",
          title: "Magnesium Glycinate",
        },
      ],
      fulfillments: [],
    },
  ]

  const sentNotifications: Array<Record<string, unknown>> = []
  const invalidatedKeys: string[] = []
  let seq = 1

  const reviewService = {
    listReviews: async (filters: Record<string, any> = {}, opts: Record<string, any> = {}) => {
      return reviews
        .filter((r) => {
          if (!opts.withDeleted && r.deleted_at) {
            return false
          }
          if (filters.id && r.id !== filters.id) {
            return false
          }
          if (filters.order_id && r.order_id !== filters.order_id) {
            return false
          }
          if (filters.product_id && r.product_id !== filters.product_id) {
            return false
          }
          if (filters.customer_id && r.customer_id !== filters.customer_id) {
            return false
          }
          if (filters.status && r.status !== filters.status) {
            return false
          }
          return true
        })
        .map((r) => ({
          ...r,
          images: reviewImages.filter((img) => img.review_id === r.id),
        }))
    },
    retrieveReview: async (id: string) => {
      const found = reviews.find((r) => r.id === id)
      if (!found) {
        throw new Error("Review not found")
      }
      return {
        ...found,
        images: reviewImages.filter((img) => img.review_id === found.id),
      }
    },
    createReviews: async (input: Record<string, any>) => {
      const row = {
        id: `rev_${seq++}`,
        deleted_at: null,
        created_at: new Date(),
        ...input,
      }
      reviews.push(row)
      return row
    },
    updateReviews: async (input: Record<string, any>) => {
      const row = reviews.find((r) => r.id === input.id)
      if (!row) {
        throw new Error("Review not found")
      }
      Object.assign(row, input)
      return row
    },
    softDeleteReviews: async (ids: string[]) => {
      for (const id of ids) {
        const row = reviews.find((r) => r.id === id)
        if (row) {
          row.deleted_at = new Date()
        }
      }
    },
    restoreReviews: async (ids: string[]) => {
      for (const id of ids) {
        const row = reviews.find((r) => r.id === id)
        if (row) {
          row.deleted_at = null
        }
      }
    },
    createReviewImages: async (inputs: Array<Record<string, any>>) => {
      const created = inputs.map((item) => ({
        id: `rimg_${seq++}`,
        ...item,
      }))
      reviewImages.push(...created)
      return created
    },
    deleteReviewImages: async (id: string) => {
      const idx = reviewImages.findIndex((i) => i.id === id)
      if (idx >= 0) {
        reviewImages.splice(idx, 1)
      }
    },
    listReviewRequests: async (filters: Record<string, any> = {}) => {
      return reviewRequests.filter((req) => {
        if (filters.order_id && req.order_id !== filters.order_id) {
          return false
        }
        if (filters.token_hash && req.token_hash !== filters.token_hash) {
          return false
        }
        return true
      })
    },
    createReviewRequests: async (input: Record<string, any>) => {
      const row = { id: `rreq_${seq++}`, ...input }
      reviewRequests.push(row)
      return row
    },
    updateReviewRequests: async (input: Record<string, any>) => {
      const row = reviewRequests.find((r) => r.id === input.id)
      if (row) {
        Object.assign(row, input)
      }
      return row
    },
  }

  const query = {
    graph: async ({ entity, filters }: { entity: string; filters?: Record<string, any> }) => {
      if (entity === "order") {
        const matched = orders.filter((o) => {
          if (filters?.id && o.id !== filters.id) {
            return false
          }
          if (filters?.display_id && o.display_id !== filters.display_id) {
            return false
          }
          return true
        })
        return { data: matched }
      }
      return { data: [] }
    },
  }

  const cacheStore = new Map<string, unknown>()
  const cacheService = {
    get: async (key: string) => cacheStore.get(key) ?? null,
    set: async (key: string, val: unknown) => {
      cacheStore.set(key, val)
    },
    invalidate: async (key: string) => {
      cacheStore.delete(key)
      invalidatedKeys.push(key)
    },
  }

  const notificationService = {
    createNotifications: async (input: Record<string, unknown>) => {
      sentNotifications.push(input)
      return { id: `notif_${sentNotifications.length}` }
    },
  }

  const services: Record<string, unknown> = {
    [REVIEW_MODULE]: reviewService,
    [ContainerRegistrationKeys.QUERY]: query,
    [Modules.CACHE]: cacheService,
    [Modules.NOTIFICATION]: notificationService,
  }

  const container = {
    resolve: (key: string) => services[key] ?? null,
  } as any

  return {
    container,
    reviews,
    reviewRequests,
    orders,
    sentNotifications,
    invalidatedKeys,
  }
}

describe("Review module security, workflows, and scheduled requests", () => {
  beforeEach(() => {
    resetReviewRateLimitsForTest()
  })

  it("strips GPS EXIF data from JPEG uploads and rejects oversized (>5MB) or invalid files", () => {
    const dirtyJpeg = buildSampleJpegWithExif("GPS_LAT_37_7749_LON_122_4194")
    expect(dirtyJpeg.toString("latin1")).toContain("GPS_LAT_37_7749")

    const { cleanedBuffer, normalizedMime } = stripExifAndValidateReviewImage({
      buffer: dirtyJpeg,
      mimeType: "image/jpeg",
    })
    expect(normalizedMime).toBe("image/jpeg")
    expect(cleanedBuffer.toString("latin1")).not.toContain("GPS_LAT_37_7749")
    expect(cleanedBuffer[0]).toBe(0xff)
    expect(cleanedBuffer[1]).toBe(0xd8)

    const tooLarge = Buffer.alloc(6 * 1024 * 1024)
    expect(() =>
      stripExifAndValidateReviewImage({
        buffer: tooLarge,
        mimeType: "image/jpeg",
      })
    ).toThrow(/5 MB/i)

    expect(() =>
      stripExifAndValidateReviewImage({
        buffer: Buffer.from("abc"),
        mimeType: "application/pdf",
      })
    ).toThrow(/JPG, PNG, and WEBP/i)
  })

  it("enforces identical errors for wrong order/email, rate-limits 6th attempt, and blocks unshipped orders", async () => {
    const { container } = createMockReviewContainer()

    let badOrderMsg = ""
    try {
      await executeVerifyReviewEligibility(container, {
        order_id: "#9999",
        email: "priya@haldenhealth.test",
        product_id: "prod_mag",
        ip: "10.0.0.1",
      })
    } catch (err) {
      badOrderMsg = (err as Error).message
    }

    let wrongEmailMsg = ""
    try {
      await executeVerifyReviewEligibility(container, {
        order_id: "#1042",
        email: "other@haldenhealth.test",
        product_id: "prod_mag",
        ip: "10.0.0.1",
      })
    } catch (err) {
      wrongEmailMsg = (err as Error).message
    }

    expect(badOrderMsg).toContain("We couldn’t find that order")
    expect(wrongEmailMsg).toBe(badOrderMsg)

    // Attempts 3..5 then blocked on 6th try
    for (let i = 0; i < 3; i += 1) {
      await expect(
        executeVerifyReviewEligibility(container, {
          order_id: "#9999",
          email: "priya@haldenhealth.test",
          product_id: "prod_mag",
          ip: "10.0.0.1",
        })
      ).rejects.toThrow()
    }

    await expect(
      executeVerifyReviewEligibility(container, {
        order_id: "#1042",
        email: "priya@haldenhealth.test",
        product_id: "prod_mag",
        ip: "10.0.0.1",
      })
    ).rejects.toThrow(/Too many verification attempts/i)

    await expect(
      executeVerifyReviewEligibility(container, {
        order_id: "#1043",
        email: "priya@haldenhealth.test",
        product_id: "prod_mag",
        ip: "10.0.0.2",
      })
    ).rejects.toThrow(/once your order has arrived/i)
  })

  it("publishes verified reviews immediately, rejects duplicates, supports draft moderation and 30-day restore", async () => {
    const { container, reviews, invalidatedKeys } = createMockReviewContainer()

    const verified = await executeVerifyReviewEligibility(container, {
      order_id: "#1042",
      email: "priya@haldenhealth.test",
      product_id: "prod_mag",
      ip: "10.0.0.9",
    })

    expect(verified.display_name_preview).toBe("Priya S.")

    const created = await executeCreateReview(container, {
      session_token: verified.session_token,
      product_id: "prod_mag",
      rating: 5,
      title: "Clear <script>sleep</script> benefit",
      body: "Taking Magnesium Glycinate nightly has improved my sleep continuity cleanly without grogginess.",
      tags: ["Clear dosing", "Deeper sleep"],
    })

    expect(created.status).toBe("published")
    expect(created.title).not.toContain("<script>")
    expect(invalidatedKeys).toContain("review:stats:prod_mag")

    // Second review for the same order and product is refused
    await expect(
      executeCreateReview(container, {
        session_token: verified.session_token,
        product_id: "prod_mag",
        rating: 4,
        title: "Second try",
        body: "Trying to post a duplicate review on the exact same order and product item.",
      })
    ).rejects.toThrow(/already reviewed/i)

    // Move to draft updates live stats
    await executeUpdateReviewStatus(container, {
      id: created.id,
      status: "draft",
    })
    expect(
      computeProductReviewStats(
        reviews as Array<{
          rating: number
          tags?: unknown
          status?: string
          deleted_at?: Date | string | null
        }>
      ).review_count
    ).toBe(0)

    // Soft-delete and restore within 30 days
    await executeDeleteReview(container, created.id)
    expect(reviews[0].deleted_at).not.toBeNull()

    await executeUpdateReviewStatus(container, { id: created.id, status: "published" })
    const restored = await executeRestoreReview(container, created.id)
    expect(restored.deleted_at).toBeNull()

    // Deleting older than 30 days blocks restore
    await executeDeleteReview(container, created.id)
    reviews[0].deleted_at = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000)
    await expect(executeRestoreReview(container, created.id)).rejects.toThrow(
      /more than 30 days ago/i
    )
  })

  it("sends initial review email at +14d, one reminder at +7d, and skips repeat customer reviews & opt-outs", async () => {
    const mock = createMockReviewContainer()
    const day19 = new Date("2026-11-19T10:00:00Z") // 14 days after 2026-11-05 delivery

    const firstPass = await runReviewRequestsJob(mock.container, { now: day19 })
    expect(firstPass.initial_sent).toBe(1)
    expect(mock.reviewRequests).toHaveLength(1)
    expect(mock.sentNotifications[0]?.template).toBe("review-request")

    // Verify stored token is hashed, not plaintext
    expect(mock.reviewRequests[0].token_hash).toMatch(/^[a-f0-9]{64}$/)
    expect(hashReviewToken("raw")).not.toBe("raw")

    // Run reminder pass 7 days later
    const day26 = new Date("2026-11-26T10:00:00Z")
    const secondPass = await runReviewRequestsJob(mock.container, { now: day26 })
    expect(secondPass.reminders_sent).toBe(1)
    expect(mock.sentNotifications[1]?.template).toBe("review-reminder")

    // Opted-out customer on another order gets skipped
    mock.orders.push({
      ...mock.orders[0],
      id: "order_optout",
      display_id: 1099,
      customer: {
        ...mock.orders[0].customer,
        metadata: { review_emails: false },
      },
    })
    const thirdPass = await runReviewRequestsJob(mock.container, { now: day26 })
    expect(thirdPass.initial_sent).toBe(0)
  })

  it("sanitizes HTML tags and URLs from review text", () => {
    const clean = sanitizeReviewText(
      "Great magnesium! Visit https://spam.example.com <img src=x>"
    )
    expect(clean).toContain("[link removed]")
    expect(clean).not.toContain("<img")
  })
})
