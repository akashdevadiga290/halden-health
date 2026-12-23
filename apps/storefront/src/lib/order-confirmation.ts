import type { CartItemModel } from "@/components/cart/cart-provider"
import { CATALOG_CLINICAL_BY_HANDLE } from "@/lib/compare-catalog"
import { getBackendUrl } from "@/lib/medusa"

export type OrderScheduleEntry = {
  productTitle: string
  instruction: string
  timing: "morning" | "evening"
  handle: string
}

export type OrderConfirmationData = {
  orderId: string
  displayId: string
  customerFirstName: string
  email: string
  estimatedArrival: string
  hasSubscription: boolean
  firstRenewalDate: string | null
  isGuestOrder: boolean
  totalUsd: number
  morningSchedule: OrderScheduleEntry[]
  eveningSchedule: OrderScheduleEntry[]
}

const ORDER_CONFIRMATION_STORAGE_PREFIX = "halden_order_receipt_"

const MONTH_NAMES = [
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

const EVENING_HANDLES = new Set([
  "magnesium-glycinate",
  "deep-rest-complex",
  "glycine-sleep-powder",
  "calm-night-gummies",
  "tart-cherry-magnesium",
  "taurine-glycine-powder",
  "caffeine-scalp-serum",
])

/**
 * Resolves concise dosing schedule text for an order confirmation card item.
 */
function resolveScheduleInstruction(
  handle: string,
  whenToTake?: string,
  formatDetail?: string
): string {
  if (handle === "ashwagandha-root") {
    return "1 capsule with breakfast"
  }
  if (handle === "magnesium-glycinate") {
    return "2 capsules"
  }
  if (handle === "glycine-sleep-powder") {
    return "1 scoop"
  }
  const doseCount = formatDetail?.split("·")[1]?.trim()
  if (whenToTake && doseCount) {
    return `${doseCount} · ${whenToTake.toLowerCase()}`
  }
  return whenToTake ?? "1 serving daily"
}

/**
 * Splits ordered cart items cleanly into Morning and Evening daily schedule cards.
 */
export function buildDailyScheduleFromItems(items: CartItemModel[]): {
  morningSchedule: OrderScheduleEntry[]
  eveningSchedule: OrderScheduleEntry[]
} {
  const morningSchedule: OrderScheduleEntry[] = []
  const eveningSchedule: OrderScheduleEntry[] = []

  for (const item of items) {
    const meta = CATALOG_CLINICAL_BY_HANDLE.get(item.handle)
    const inferredTiming: "morning" | "evening" =
      item.timing === "evening" ||
      (!item.timing && EVENING_HANDLES.has(item.handle))
        ? "evening"
        : "morning"

    const entry: OrderScheduleEntry = {
      productTitle: item.title,
      instruction: resolveScheduleInstruction(
        item.handle,
        meta?.whenToTake,
        meta?.formatDetail
      ),
      timing: inferredTiming,
      handle: item.handle,
    }

    if (inferredTiming === "evening") {
      eveningSchedule.push(entry)
    } else {
      morningSchedule.push(entry)
    }
  }

  return { morningSchedule, eveningSchedule }
}

/**
 * Formats an estimated arrival date range and initial subscription renewal date deterministically.
 */
export function formatDeliveryAndRenewalDates(
  shippingMethod: "ground" | "two_day",
  cadenceDays: number,
  referenceDate = new Date()
): { estimatedArrival: string; firstRenewalDate: string } {
  const startOffsetDays = shippingMethod === "two_day" ? 2 : 3
  const endOffsetDays = shippingMethod === "two_day" ? 3 : 5

  const startDate = new Date(
    referenceDate.getTime() + startOffsetDays * 86_400_000
  )
  const endDate = new Date(
    referenceDate.getTime() + endOffsetDays * 86_400_000
  )
  const renewalDate = new Date(
    referenceDate.getTime() + cadenceDays * 86_400_000
  )

  const startMonth = MONTH_NAMES[startDate.getUTCMonth()] ?? "December"
  const endMonth = MONTH_NAMES[endDate.getUTCMonth()] ?? "December"

  const estimatedArrival =
    startMonth === endMonth
      ? `${startDate.getUTCDate()}–${endDate.getUTCDate()} ${endMonth.toUpperCase()}`
      : `${startDate.getUTCDate()} ${startMonth.toUpperCase()}–${endDate.getUTCDate()} ${endMonth.toUpperCase()}`

  const renewalMonth = MONTH_NAMES[renewalDate.getUTCMonth()] ?? "January"
  const firstRenewalDate = `${renewalDate.getUTCDate()} ${renewalMonth}`

  return { estimatedArrival, firstRenewalDate }
}

/**
 * Persists a completed checkout order snapshot locally so `/order/confirmed/[id]`
 * renders full schedule and renewal details immediately after redirect even in offline/demo mode.
 */
export function saveOrderConfirmationReceipt(
  receipt: OrderConfirmationData
): void {
  if (typeof window === "undefined") {
    return
  }
  try {
    window.sessionStorage.setItem(
      `${ORDER_CONFIRMATION_STORAGE_PREFIX}${receipt.orderId}`,
      JSON.stringify(receipt)
    )
    window.localStorage.setItem(
      `${ORDER_CONFIRMATION_STORAGE_PREFIX}${receipt.orderId}`,
      JSON.stringify(receipt)
    )
  } catch {
    // Ignore storage quota restrictions
  }
}

/**
 * Reads a persisted order confirmation snapshot from browser storage by order ID.
 */
export function readSavedOrderConfirmationReceipt(
  orderId: string
): OrderConfirmationData | null {
  if (typeof window === "undefined") {
    return null
  }
  try {
    const raw =
      window.sessionStorage.getItem(
        `${ORDER_CONFIRMATION_STORAGE_PREFIX}${orderId}`
      ) ??
      window.localStorage.getItem(
        `${ORDER_CONFIRMATION_STORAGE_PREFIX}${orderId}`
      )
    if (!raw) {
      return null
    }
    return JSON.parse(raw) as OrderConfirmationData
  } catch {
    return null
  }
}

/**
 * Builds the default showcase order confirmation payload matching Figma (`HL-10482`)
 * when an order ID cannot be retrieved from Medusa or local checkout storage.
 */
export function buildFallbackOrderConfirmation(
  orderId: string
): OrderConfirmationData {
  const cleanDisplayId = orderId.toUpperCase().startsWith("HL-")
    ? orderId.toUpperCase()
    : orderId.startsWith("order_")
      ? `HL-${orderId.slice(-5).toUpperCase()}`
      : orderId.toUpperCase()

  return {
    orderId,
    displayId: cleanDisplayId || "HL-10482",
    customerFirstName: "Priya",
    email: "priya@example.com",
    estimatedArrival: "22–24 DECEMBER",
    hasSubscription: true,
    firstRenewalDate: "17 January",
    isGuestOrder: true,
    totalUsd: 66.63,
    morningSchedule: [
      {
        productTitle: "Ashwagandha Root",
        instruction: "1 capsule with breakfast",
        timing: "morning",
        handle: "ashwagandha-root",
      },
    ],
    eveningSchedule: [
      {
        productTitle: "Magnesium Glycinate",
        instruction: "2 capsules",
        timing: "evening",
        handle: "magnesium-glycinate",
      },
      {
        productTitle: "Glycine Sleep Powder",
        instruction: "1 scoop",
        timing: "evening",
        handle: "glycine-sleep-powder",
      },
    ],
  }
}

type BackendOrderRecord = {
  id: string
  display_id?: number
  email?: string | null
  total?: number
  shipping_address?: {
    first_name?: string | null
  } | null
  items?: Array<{
    title?: string | null
    product_handle?: string | null
    quantity?: number
    metadata?: Record<string, unknown> | null
  }>
}

/**
 * Fetches an order confirmation summary from Medusa (`GET /store/orders/:id`) on the server
 * and falls back cleanly if the backend or publishable key is unavailable.
 */
export async function fetchOrderConfirmationServerData(
  orderId: string
): Promise<OrderConfirmationData | null> {
  const backendUrl = getBackendUrl()
  const publishableKey = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY
  if (!publishableKey || !orderId) {
    return null
  }

  try {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 2200)
    const res = await fetch(
      `${backendUrl}/store/orders/${encodeURIComponent(orderId)}`,
      {
        headers: { "x-publishable-api-key": publishableKey },
        cache: "no-store",
        signal: controller.signal,
      }
    )
    clearTimeout(timeout)

    if (!res.ok) {
      return null
    }
    const payload = (await res.json()) as { order?: BackendOrderRecord }
    const order = payload.order
    if (!order) {
      return null
    }

    const items = (order.items ?? []).map((line, index): CartItemModel => {
      const handle = line.product_handle ?? "magnesium-glycinate"
      const purchaseType =
        line.metadata?.purchase_type === "one_time"
          ? "one_time"
          : "subscription"
      const rawTiming = line.metadata?.timing
      const timing =
        rawTiming === "morning" || rawTiming === "evening"
          ? rawTiming
          : undefined

      return {
        id: `${order.id}-${index}`,
        productId: handle,
        handle,
        title: line.title ?? handle,
        subtitle: "",
        goal: "",
        thumbnail: null,
        unitPriceUsd: 0,
        quantity: line.quantity ?? 1,
        purchaseType,
        cadenceDays: 30,
        isRegimen: false,
        timing,
      }
    })

    const { morningSchedule, eveningSchedule } =
      buildDailyScheduleFromItems(items)
    const hasSubscription = items.some((i) => i.purchaseType === "subscription")
    const dates = formatDeliveryAndRenewalDates("ground", 30)

    return {
      orderId: order.id,
      displayId:
        typeof order.display_id === "number"
          ? `HL-${order.display_id}`
          : order.id.toUpperCase(),
      customerFirstName: order.shipping_address?.first_name?.trim() || "there",
      email: order.email ?? "customer@haldenhealth.com",
      estimatedArrival: dates.estimatedArrival,
      hasSubscription,
      firstRenewalDate: hasSubscription ? dates.firstRenewalDate : null,
      isGuestOrder: true,
      totalUsd: typeof order.total === "number" ? order.total : 0,
      morningSchedule,
      eveningSchedule,
    }
  } catch {
    return null
  }
}
