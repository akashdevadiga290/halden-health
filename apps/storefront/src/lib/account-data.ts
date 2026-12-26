import {
  buildCustomerAuthHeaders,
  fetchSignedInCustomer,
  type SignedInCustomerProfile,
} from "@/lib/customer-session"
import { getClientApiBaseUrl, medusa } from "@/lib/medusa"
import { buildFallbackShopCatalog, type ShopProductItem } from "@/lib/shop-catalog"

export type SubscriptionItemRecord = {
  id: string
  product_id: string | null
  variant_id: string
  title: string
  sku: string | null
  quantity: number
  price_rule: Record<string, unknown> | null
}

export type SubscriptionEventRecord = {
  id: string
  event_type: string
  created_at?: string | null
}

export type CustomerSubscriptionRecord = {
  id: string
  customer_id: string
  currency_code: string
  status: "active" | "skipped" | "paused" | "past_due" | "cancelled"
  cadence_days: number
  next_renewal_at: string
  payment_provider: string
  saved_payment_method_token: string | null
  pause_until: string | null
  skipped_until: string | null
  shipping_address: Record<string, unknown> | null
  cancel_reason: string | null
  metadata: Record<string, unknown> | null
  items: SubscriptionItemRecord[]
  events?: SubscriptionEventRecord[]
  updated_at?: string | null
}

export type CustomerOrderItemRecord = {
  id: string
  title: string
  subtitle?: string | null
  thumbnail?: string | null
  product_id?: string | null
  product_handle?: string | null
  variant_id?: string | null
  variant_sku?: string | null
  quantity: number
  unit_price: number
  total?: number
}

export type CustomerOrderRecord = {
  id: string
  display_id: number | null
  status: string
  fulfillment_status: string | null
  payment_status: string | null
  created_at: string
  currency_code: string
  total: number
  subtotal: number
  tax_total: number
  shipping_total: number
  discount_total: number
  items: CustomerOrderItemRecord[]
  shipping_address: Record<string, unknown> | null
  tracking_number: string | null
  carrier: string | null
  shipped_at: string | null
  delivered_at: string | null
}

export type LatestQuizSummary = {
  takenAt: string
  goalSummary: string
}

export type AccountDashboardPayload = {
  profile: SignedInCustomerProfile
  subscriptions: CustomerSubscriptionRecord[]
  orders: CustomerOrderRecord[]
  latestQuiz: LatestQuizSummary | null
  catalogProducts: ShopProductItem[]
}

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const

const LONG_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const

/**
 * Formats an ISO date string consistently in UTC ("17 Dec 2026" or "17 December 2026").
 */
export function formatAccountDate(
  iso: string | null | undefined,
  variant: "short" | "long" | "day-month" = "long"
): string {
  if (!iso) {
    return "—"
  }
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) {
    return "—"
  }
  const day = date.getUTCDate()
  const monthIdx = date.getUTCMonth()
  const year = date.getUTCFullYear()
  if (variant === "day-month") {
    return `${day} ${SHORT_MONTHS[monthIdx]}`
  }
  if (variant === "short") {
    return `${day} ${SHORT_MONTHS[monthIdx]} ${year}`
  }
  return `${day} ${LONG_MONTHS[monthIdx]} ${year}`
}

/**
 * Formats currency amounts cleanly for USD, GBP, and INR account totals.
 */
export function formatAccountCurrency(
  amount: number | null | undefined,
  currencyCode = "usd"
): string {
  const normalized = Number(amount ?? 0)
  const code = currencyCode.toUpperCase()
  const symbol = code === "GBP" ? "£" : code === "INR" ? "₹" : "$"
  return `${symbol}${normalized.toFixed(2)}`
}

/**
 * Formats a customer address JSON object into a single readable address line.
 */
export function formatAddressSummary(
  addr: Record<string, unknown> | null | undefined
): string {
  if (!addr) {
    return "No address saved"
  }
  const parts = [
    addr.address_1 ?? addr.address1,
    addr.address_2 ?? addr.address2,
    addr.city,
    addr.province,
    addr.postal_code ?? addr.postalCode,
  ]
    .map((part) => (typeof part === "string" ? part.trim() : ""))
    .filter(Boolean)
  return parts.length > 0 ? parts.join(", ") : "No address saved"
}

/**
 * Formats a readable payment summary label from a subscription's saved payment metadata.
 */
export function formatSubscriptionPaymentSummary(
  sub: CustomerSubscriptionRecord | null | undefined
): string {
  if (!sub) {
    return "Add at checkout"
  }
  const provider = (sub.payment_provider || "").toLowerCase()
  const token = sub.saved_payment_method_token?.trim() ?? ""
  const digitsMatch = token.match(/(\d{4})$/)
  const last4 = digitsMatch?.[1]

  if (provider.includes("paypal")) {
    return last4 ? `PayPal ending ${last4}` : "PayPal saved method"
  }
  if (provider.includes("razorpay")) {
    return last4 ? `Razorpay card ending ${last4}` : "Razorpay saved method"
  }
  if (last4) {
    return `Card ending ${last4}`
  }
  return provider ? `${provider.replace(/^pp_/, "").toUpperCase()} saved method` : "Card on file"
}

/**
 * Resolves a product handle and local packshot image from catalog items by title or SKU.
 */
export function resolveAccountProductMeta(
  title: string,
  catalogProducts: ShopProductItem[],
  explicitHandle?: string | null,
  explicitThumbnail?: string | null
): { handle: string; thumbnail: string; subtitle: string; goal: string } {
  const cleanTitle = title.trim().toLowerCase()
  const matched =
    catalogProducts.find((item) => explicitHandle && item.handle === explicitHandle) ??
    catalogProducts.find((item) => item.title.toLowerCase() === cleanTitle)

  return {
    handle: matched?.handle ?? explicitHandle ?? "magnesium-glycinate",
    thumbnail:
      explicitThumbnail ||
      matched?.thumbnail ||
      "/images/products/magnesium-glycinate-1.webp",
    subtitle: matched?.doseSummary ?? "30 servings",
    goal: matched?.goalLabel ?? "General",
  }
}

/**
 * Resolves concise response error messages from failed backend fetch responses.
 */
async function readErrorMessage(
  res: Response,
  fallback: string
): Promise<string> {
  try {
    const body = (await res.json()) as { message?: string }
    if (body?.message) {
      return body.message
    }
  } catch {
    // Ignore invalid JSON payloads
  }
  return fallback
}

/**
 * Fetches live customer profile, subscriptions, orders, and latest quiz metadata for /account.
 */
export async function loadAccountDashboardData(): Promise<AccountDashboardPayload> {
  const profile = await fetchSignedInCustomer()
  const catalogProducts = buildFallbackShopCatalog()
  if (!profile.isSignedIn) {
    return {
      profile,
      subscriptions: [],
      orders: [],
      latestQuiz: null,
      catalogProducts,
    }
  }

  const backendUrl = getClientApiBaseUrl()
  const headers = buildCustomerAuthHeaders()

  const [subsResult, ordersResult, exportResult] = await Promise.allSettled([
    fetch(`${backendUrl}/store/subscriptions?limit=50`, {
      method: "GET",
      headers,
      credentials: "include",
      cache: "no-store",
    }).then(async (res) => {
      if (!res.ok) {
        return []
      }
      const data = (await res.json()) as {
        subscriptions?: CustomerSubscriptionRecord[]
      }
      return Array.isArray(data.subscriptions) ? data.subscriptions : []
    }),

    fetch(
      `${backendUrl}/store/orders?limit=50&fields=id,display_id,status,fulfillment_status,payment_status,created_at,currency_code,total,subtotal,tax_total,shipping_total,discount_total,*items,*shipping_address,*fulfillments`,
      {
        method: "GET",
        headers,
        credentials: "include",
        cache: "no-store",
      }
    ).then(async (res) => {
      if (!res.ok) {
        return []
      }
      const data = (await res.json()) as {
        orders?: Array<Record<string, unknown>>
      }
      return (Array.isArray(data.orders) ? data.orders : []).map((order) => {
        const fulfillments = Array.isArray(order.fulfillments)
          ? (order.fulfillments as Array<Record<string, unknown>>)
          : []
        const latestFulfillment = fulfillments[0]
        const labels = Array.isArray(latestFulfillment?.labels)
          ? (latestFulfillment.labels as Array<Record<string, unknown>>)
          : []
        const firstLabel = labels[0]
        const orderMetadata =
          (order.metadata as Record<string, unknown> | null) ?? null

        return {
          id: String(order.id ?? ""),
          display_id:
            typeof order.display_id === "number" ? order.display_id : null,
          status: String(order.status ?? "pending"),
          fulfillment_status:
            typeof order.fulfillment_status === "string"
              ? order.fulfillment_status
              : null,
          payment_status:
            typeof order.payment_status === "string" ? order.payment_status : null,
          created_at: String(order.created_at ?? new Date().toISOString()),
          currency_code: String(order.currency_code ?? "usd"),
          total: Number(order.total ?? 0),
          subtotal: Number(order.subtotal ?? order.total ?? 0),
          tax_total: Number(order.tax_total ?? 0),
          shipping_total: Number(order.shipping_total ?? 0),
          discount_total: Number(order.discount_total ?? 0),
          items: Array.isArray(order.items)
            ? (order.items as CustomerOrderItemRecord[])
            : [],
          shipping_address:
            (order.shipping_address as Record<string, unknown> | null) ?? null,
          tracking_number:
            typeof firstLabel?.tracking_number === "string"
              ? firstLabel.tracking_number
              : typeof orderMetadata?.tracking_number === "string"
                ? orderMetadata.tracking_number
                : null,
          carrier:
            typeof orderMetadata?.carrier === "string"
              ? orderMetadata.carrier
              : firstLabel?.tracking_number
                ? "Carrier"
                : null,
          shipped_at:
            typeof latestFulfillment?.shipped_at === "string"
              ? latestFulfillment.shipped_at
              : null,
          delivered_at:
            typeof latestFulfillment?.delivered_at === "string"
              ? latestFulfillment.delivered_at
              : null,
        } satisfies CustomerOrderRecord
      })
    }),

    fetch(`${backendUrl}/store/customers/me/data-export`, {
      method: "GET",
      headers,
      credentials: "include",
      cache: "no-store",
    }).then(async (res) => {
      if (!res.ok) {
        return null
      }
      return (await res.json()) as {
        quiz_responses?: Array<{ created_at?: string; answers?: Record<string, unknown> }>
        regimens?: Array<{ created_at?: string; goal_summary?: string }>
      }
    }),
  ])

  let latestQuiz: LatestQuizSummary | null = null
  if (exportResult.status === "fulfilled" && exportResult.value) {
    const regimen = exportResult.value.regimens?.[0]
    const quizResponse = exportResult.value.quiz_responses?.[0]
    const takenAt = regimen?.created_at ?? quizResponse?.created_at
    if (takenAt) {
      latestQuiz = {
        takenAt,
        goalSummary: regimen?.goal_summary?.trim() || "Personalized regimen",
      }
    }
  }

  return {
    profile,
    subscriptions: subsResult.status === "fulfilled" ? subsResult.value : [],
    orders: ordersResult.status === "fulfilled" ? ordersResult.value : [],
    latestQuiz,
    catalogProducts,
  }
}

/**
 * Skips the next delivery cycle of a customer subscription.
 */
export async function skipCustomerSubscription(
  subscriptionId: string
): Promise<CustomerSubscriptionRecord> {
  const res = await fetch(
    `${getClientApiBaseUrl()}/store/subscriptions/${encodeURIComponent(subscriptionId)}/skip`,
    {
      method: "POST",
      headers: buildCustomerAuthHeaders({ "Content-Type": "application/json" }),
      credentials: "include",
      body: JSON.stringify({}),
    }
  )
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, "Unable to skip next box."))
  }
  const data = (await res.json()) as { subscription: CustomerSubscriptionRecord }
  return data.subscription
}

/**
 * Pauses a customer subscription for 1 to 3 months.
 */
export async function pauseCustomerSubscription(
  subscriptionId: string,
  months: 1 | 2 | 3
): Promise<CustomerSubscriptionRecord> {
  const pauseUntil = new Date()
  pauseUntil.setMonth(pauseUntil.getMonth() + months)

  const res = await fetch(
    `${getClientApiBaseUrl()}/store/subscriptions/${encodeURIComponent(subscriptionId)}/pause`,
    {
      method: "POST",
      headers: buildCustomerAuthHeaders({ "Content-Type": "application/json" }),
      credentials: "include",
      body: JSON.stringify({ pause_until: pauseUntil.toISOString() }),
    }
  )
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, "Unable to pause subscription."))
  }
  const data = (await res.json()) as { subscription: CustomerSubscriptionRecord }
  return data.subscription
}

/**
 * Resumes a paused or skipped customer subscription.
 */
export async function resumeCustomerSubscription(
  subscriptionId: string
): Promise<CustomerSubscriptionRecord> {
  const res = await fetch(
    `${getClientApiBaseUrl()}/store/subscriptions/${encodeURIComponent(subscriptionId)}/resume`,
    {
      method: "POST",
      headers: buildCustomerAuthHeaders({ "Content-Type": "application/json" }),
      credentials: "include",
      body: JSON.stringify({}),
    }
  )
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, "Unable to resume subscription."))
  }
  const data = (await res.json()) as { subscription: CustomerSubscriptionRecord }
  return data.subscription
}

/**
 * Changes the delivery frequency (30, 60, or 90 days) of a customer subscription.
 */
export async function updateCustomerSubscriptionCadence(
  subscriptionId: string,
  cadenceDays: 30 | 60 | 90
): Promise<CustomerSubscriptionRecord> {
  const res = await fetch(
    `${getClientApiBaseUrl()}/store/subscriptions/${encodeURIComponent(subscriptionId)}/cadence`,
    {
      method: "POST",
      headers: buildCustomerAuthHeaders({ "Content-Type": "application/json" }),
      credentials: "include",
      body: JSON.stringify({ cadence_days: cadenceDays }),
    }
  )
  if (!res.ok) {
    throw new Error(
      await readErrorMessage(res, "Unable to update delivery frequency.")
    )
  }
  const data = (await res.json()) as { subscription: CustomerSubscriptionRecord }
  return data.subscription
}

/**
 * Replaces the saved payment provider and method token on a customer subscription.
 */
export async function updateCustomerSubscriptionPaymentMethod(
  subscriptionId: string,
  paymentProvider: string,
  savedPaymentMethodToken: string
): Promise<CustomerSubscriptionRecord> {
  const res = await fetch(
    `${getClientApiBaseUrl()}/store/subscriptions/${encodeURIComponent(subscriptionId)}/payment-method`,
    {
      method: "POST",
      headers: buildCustomerAuthHeaders({ "Content-Type": "application/json" }),
      credentials: "include",
      body: JSON.stringify({
        payment_provider: paymentProvider,
        saved_payment_method_token: savedPaymentMethodToken,
      }),
    }
  )
  if (!res.ok) {
    throw new Error(
      await readErrorMessage(res, "Unable to update payment method.")
    )
  }
  const data = (await res.json()) as { subscription: CustomerSubscriptionRecord }
  return data.subscription
}

/**
 * Cancels or applies a save offer (pause / discount) on a customer subscription.
 */
export async function cancelCustomerSubscription(
  subscriptionId: string,
  payload: {
    reason?: string | null
    save_action?: "offer" | "accept_pause" | "accept_discount" | "confirm"
    pause_until?: string
  }
): Promise<CustomerSubscriptionRecord> {
  const res = await fetch(
    `${getClientApiBaseUrl()}/store/subscriptions/${encodeURIComponent(subscriptionId)}/cancel`,
    {
      method: "POST",
      headers: buildCustomerAuthHeaders({ "Content-Type": "application/json" }),
      credentials: "include",
      body: JSON.stringify(payload),
    }
  )
  if (!res.ok) {
    throw new Error(
      await readErrorMessage(res, "Unable to update cancellation request.")
    )
  }
  const data = (await res.json()) as { subscription: CustomerSubscriptionRecord }
  return data.subscription
}

/**
 * Reactivates a previously cancelled subscription back to active status.
 */
export async function reactivateCustomerSubscription(
  subscriptionId: string
): Promise<CustomerSubscriptionRecord> {
  const res = await fetch(
    `${getClientApiBaseUrl()}/store/subscriptions/${encodeURIComponent(subscriptionId)}/reactivate`,
    {
      method: "POST",
      headers: buildCustomerAuthHeaders({ "Content-Type": "application/json" }),
      credentials: "include",
      body: JSON.stringify({}),
    }
  )
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, "Unable to restart plan."))
  }
  const data = (await res.json()) as { subscription: CustomerSubscriptionRecord }
  return data.subscription
}

/**
 * Updates the signed-in customer's name or email on `/store/customers/me`.
 */
export async function updateCustomerProfileDetails(payload: {
  first_name?: string
  last_name?: string
  email?: string
}): Promise<void> {
  await medusa.store.customer.update(payload, {}, buildCustomerAuthHeaders())
}

/**
 * Requests a 6-digit verification code sent to a customer's new email address.
 */
export async function requestCustomerEmailChangeCode(
  newEmail: string
): Promise<{ sent: boolean; expiresInMinutes: number }> {
  const res = await fetch(
    `${getClientApiBaseUrl()}/store/customers/me/email-change/request`,
    {
      method: "POST",
      headers: buildCustomerAuthHeaders({ "Content-Type": "application/json" }),
      credentials: "include",
      body: JSON.stringify({ new_email: newEmail.trim().toLowerCase() }),
    }
  )
  if (!res.ok) {
    throw new Error(
      await readErrorMessage(res, "Unable to send verification code.")
    )
  }
  const data = (await res.json()) as {
    sent?: boolean
    expires_in_minutes?: number
  }
  return {
    sent: Boolean(data.sent),
    expiresInMinutes: data.expires_in_minutes ?? 10,
  }
}

/**
 * Confirms the 6-digit verification code and updates the signed-in customer's email address.
 */
export async function confirmCustomerEmailChangeCode(
  newEmail: string,
  code: string
): Promise<{ email: string }> {
  const res = await fetch(
    `${getClientApiBaseUrl()}/store/customers/me/email-change/confirm`,
    {
      method: "POST",
      headers: buildCustomerAuthHeaders({ "Content-Type": "application/json" }),
      credentials: "include",
      body: JSON.stringify({
        new_email: newEmail.trim().toLowerCase(),
        code: code.trim(),
      }),
    }
  )
  if (!res.ok) {
    throw new Error(
      await readErrorMessage(
        res,
        "That code isn’t right. Check your email and try again."
      )
    )
  }
  const data = (await res.json()) as { email: string }
  return data
}

/**
 * Creates or updates the customer's default shipping address on `/store/customers/me/addresses`.
 */
export async function upsertCustomerDefaultAddress(
  existingAddressId: string | null,
  address: {
    first_name: string
    last_name: string
    address_1: string
    address_2?: string
    city: string
    province: string
    postal_code: string
    country_code: string
    phone?: string
  }
): Promise<void> {
  const headers = buildCustomerAuthHeaders()
  const normalized = {
    first_name: address.first_name,
    last_name: address.last_name,
    address_1: address.address_1,
    address_2: address.address_2 || "",
    city: address.city,
    province: address.province,
    postal_code: address.postal_code,
    country_code: address.country_code.toLowerCase(),
    phone: address.phone || "",
    is_default_shipping: true,
  }

  if (existingAddressId) {
    await medusa.store.customer.updateAddress(
      existingAddressId,
      normalized,
      {},
      headers
    )
    return
  }
  await medusa.store.customer.createAddress(normalized, {}, headers)
}

/**
 * Updates the signed-in customer's password after verifying their current password.
 */
export async function changeCustomerPassword(payload: {
  currentPassword: string
  newPassword: string
}): Promise<void> {
  const res = await fetch(`${getClientApiBaseUrl()}/store/customers/me/password`, {
    method: "POST",
    headers: buildCustomerAuthHeaders({ "Content-Type": "application/json" }),
    credentials: "include",
    body: JSON.stringify({
      current_password: payload.currentPassword,
      new_password: payload.newPassword,
    }),
  })
  if (!res.ok) {
    throw new Error(
      await readErrorMessage(res, "Unable to change your password.")
    )
  }
}

/**
 * Fetches and returns the customer's GDPR portable JSON data payload for download.
 */
export async function fetchCustomerGdprExport(): Promise<string> {
  const res = await fetch(`${getClientApiBaseUrl()}/store/customers/me/data-export`, {
    method: "GET",
    headers: buildCustomerAuthHeaders(),
    credentials: "include",
  })
  if (!res.ok) {
    throw new Error(
      await readErrorMessage(res, "Unable to export your data right now.")
    )
  }
  const payload = await res.json()
  return JSON.stringify(payload, null, 2)
}

/**
 * Deletes the customer's quiz responses and health profile while retaining accounting order records.
 */
export async function deleteCustomerHealthData(): Promise<void> {
  const res = await fetch(`${getClientApiBaseUrl()}/store/customers/me/health-data`, {
    method: "DELETE",
    headers: buildCustomerAuthHeaders(),
    credentials: "include",
  })
  if (!res.ok) {
    throw new Error(
      await readErrorMessage(res, "Unable to delete your quiz answers.")
    )
  }
}
