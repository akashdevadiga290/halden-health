export type AdminReviewImage = {
  id: string
  file_id: string
  url: string
  sort: number
}

export type AdminReviewRecord = {
  id: string
  product_id: string
  product_title?: string
  product_handle?: string | null
  order_id: string | null
  line_item_id: string | null
  customer_id: string | null
  email: string | null
  display_name: string
  rating: number
  title: string
  body: string
  tags: string[]
  status: "published" | "draft"
  source: "pdp" | "email"
  helpful_count: number
  reply: string | null
  reply_updated_at: string | null
  subscribed_months: number | null
  is_demo_data: boolean
  reviewed_at: string | null
  created_at: string
  deleted_at: string | null
  images?: AdminReviewImage[]
}

export type AdminOrderReviewStatus = {
  order_id: string
  status: "not_sent" | "sent" | "reminder_sent" | "completed"
  review_request: {
    id: string
    sent_at: string | null
    reminder_sent_at: string | null
    expires_at: string | null
    completed_at: string | null
  } | null
  submitted_reviews_count: number
}

/**
 * Executes an authenticated JSON request to a Medusa Admin Reviews endpoint.
 */
export async function adminReviewFetch<T>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const res = await fetch(path, {
    credentials: "include",
    headers: {
      "content-type": "application/json",
      ...(init.headers ?? {}),
    },
    ...init,
  })

  if (!res.ok) {
    const text = await res.text()
    let message = `Request failed (${res.status})`
    try {
      const parsed = JSON.parse(text) as { message?: string }
      if (parsed.message) {
        message = parsed.message
      }
    } catch {
      if (text) {
        message = text
      }
    }
    throw new Error(message)
  }

  return (await res.json()) as T
}
