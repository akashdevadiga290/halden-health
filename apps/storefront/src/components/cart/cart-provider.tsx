"use client"

import * as React from "react"
import { buildCustomerAuthHeaders } from "@/lib/customer-session"
import { getClientApiBaseUrl, medusa } from "@/lib/medusa"

export type PurchaseType = "subscription" | "one_time"
export type CadenceDays = 30 | 60 | 90
export type RegimenTiming = "morning" | "evening"
export type RegimenPlanBilling = "monthly" | "prepaid_3m" | "one_time"

export type RegimenPlanCartItemInput = {
  productId: string
  variantId?: string
  sku: string
  handle: string
  title: string
  subtitle: string
  goal: string
  thumbnail: string | null
  unitPriceUsd: number
  quantity?: number
  timing?: RegimenTiming
}

export type AddRegimenPlanInput = {
  responseId?: string | null
  regimenId?: string | null
  billingPlan: RegimenPlanBilling
  anonymousId?: string | null
  resumeToken?: string | null
  items: RegimenPlanCartItemInput[]
}

export type CartItemModel = {
  id: string
  productId: string
  variantId?: string
  handle: string
  title: string
  subtitle: string
  goal: string
  thumbnail: string | null
  unitPriceUsd: number
  quantity: number
  purchaseType: PurchaseType
  cadenceDays: CadenceDays
  isRegimen: boolean
  timing?: RegimenTiming
  interactionWarning?: string
}

export type CartSuggestion = {
  productId: string
  variantId?: string
  handle: string
  title: string
  subtitle: string
  goal: string
  thumbnail: string | null
  unitPriceUsd: number
}

export type SafetyNotice = {
  title: string
  message: string
}

export type CartTotals = {
  itemCount: number
  baseSubtotal: number
  subscribeDiscount: number
  firstMonthOffer: number
  promoDiscount: number
  estimatedShipping: number
  estimatedTax: number
  total: number
  totalSavings: number
  freeShippingThreshold: number
  freeShippingProgressAmount: number
  amountToFreeShipping: number
  freeShippingUnlocked: boolean
}

export type CartContextValue = {
  cartId: string | null
  isSideCartOpen: boolean
  isLoading: boolean
  items: CartItemModel[]
  savedItems: CartItemModel[]
  suggestions: CartSuggestion[]
  promoCode: string | null
  promoFeedback: { type: "idle" | "error" | "success"; message: string }
  safetyNotice: SafetyNotice | null
  totals: CartTotals
  openSideCart: () => void
  closeSideCart: () => void
  setSideCartOpen: (open: boolean) => void
  addItem: (
    item: CartSuggestion,
    options?: {
      purchaseType?: PurchaseType
      quantity?: number
      cadenceDays?: CadenceDays
    }
  ) => Promise<void>
  addRegimenPlan: (input: AddRegimenPlanInput) => Promise<void>
  updateQuantity: (itemId: string, nextQuantity: number) => Promise<void>
  updatePurchaseType: (itemId: string, purchaseType: PurchaseType) => Promise<void>
  updateCadenceDays: (itemId: string, cadenceDays: CadenceDays) => Promise<void>
  removeItem: (itemId: string) => Promise<void>
  saveForLater: (itemId: string) => Promise<void>
  moveToCart: (itemId: string) => Promise<void>
  removeSavedItem: (itemId: string) => void
  applyPromoCode: (code: string) => void
  clearPromoCode: () => void
  clearCart: () => void
  refreshCart: () => Promise<void>
}

const CART_ID_STORAGE_KEY = "halden_cart_id"
const CART_ITEMS_STORAGE_KEY = "halden_cart_items"
const SAVED_ITEMS_STORAGE_KEY = "halden_saved_items"
const PROMO_STORAGE_KEY = "halden_promo_code"
const FREE_SHIPPING_THRESHOLD_USD = 40
const TAX_RATE = 0.08

const DEFAULT_SUGGESTIONS: CartSuggestion[] = [
  {
    productId: "saffron-mood",
    handle: "saffron-mood",
    title: "Saffron Mood",
    subtitle: "Saffron extract 30 mg · Grade B",
    goal: "stress",
    thumbnail: null,
    unitPriceUsd: 34,
  },
  {
    productId: "glycine-sleep-powder",
    handle: "glycine-sleep-powder",
    title: "Glycine Sleep Powder",
    subtitle: "Glycine 3 g · Grade B",
    goal: "sleep",
    thumbnail: null,
    unitPriceUsd: 24,
  },
  {
    productId: "psyllium-fibre",
    handle: "psyllium-fibre",
    title: "Psyllium Fibre",
    subtitle: "Psyllium husk 5 g · Grade A",
    goal: "gut",
    thumbnail: null,
    unitPriceUsd: 18,
  },
  {
    productId: "vitamin-d3-2000",
    handle: "vitamin-d3-2000",
    title: "Vitamin D3 2000",
    subtitle: "Vitamin D3 50 mcg · Grade B",
    goal: "immunity",
    thumbnail: null,
    unitPriceUsd: 16,
  },
]

const CartContext = React.createContext<CartContextValue | null>(null)

/**
 * Formats a USD currency amount cleanly with 2 decimal places.
 */
export function formatUsd(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, amount) : 0
  return `$${safe.toFixed(2)}`
}

/**
 * Computes unit net price after the 15% subscription discount when subscribed.
 */
export function getLineUnitPrice(item: CartItemModel): number {
  return item.purchaseType === "subscription"
    ? Number((item.unitPriceUsd * 0.85).toFixed(2))
    : Number(item.unitPriceUsd.toFixed(2))
}

/**
 * Calculates full cart pricing totals matching Halden pricing rules.
 */
function calculateCartTotals(
  items: CartItemModel[],
  promoCode: string | null
): CartTotals {
  let itemCount = 0
  let baseSubtotal = 0
  let subscribeDiscount = 0

  for (const item of items) {
    const lineBase = item.unitPriceUsd * item.quantity
    itemCount += item.quantity
    baseSubtotal += lineBase
    if (item.purchaseType === "subscription") {
      subscribeDiscount += lineBase * 0.15
    }
  }

  baseSubtotal = Number(baseSubtotal.toFixed(2))
  subscribeDiscount = Number(subscribeDiscount.toFixed(2))

  const regimenCount = items.filter(
    (item) => item.isRegimen && item.purchaseType === "subscription"
  ).length
  const regimenBaseTotal = items
    .filter((item) => item.isRegimen && item.purchaseType === "subscription")
    .reduce((sum, item) => sum + item.unitPriceUsd * item.quantity, 0)

  // Match Halden 10% first-month offer across new multi-item regimen subscriptions
  const firstMonthOffer =
    regimenCount >= 2
      ? Number(((regimenBaseTotal * 0.85) * 0.1).toFixed(2))
      : 0

  const afterPlanDiscounts = Math.max(
    0,
    baseSubtotal - subscribeDiscount - firstMonthOffer
  )
  const promoDiscount =
    promoCode && promoCode.toUpperCase() === "WELCOME10"
      ? Number((afterPlanDiscounts * 0.1).toFixed(2))
      : 0

  const netMerchandise = Number(
    Math.max(0, afterPlanDiscounts - promoDiscount).toFixed(2)
  )
  const freeShippingUnlocked =
    netMerchandise >= FREE_SHIPPING_THRESHOLD_USD || itemCount === 0
      ? netMerchandise >= FREE_SHIPPING_THRESHOLD_USD
      : false
  const estimatedShipping =
    itemCount > 0 && !freeShippingUnlocked ? 5 : 0
  const estimatedTax =
    itemCount > 0 ? Number((netMerchandise * TAX_RATE).toFixed(2)) : 0
  const total = Number(
    (netMerchandise + estimatedShipping + estimatedTax).toFixed(2)
  )
  const totalSavings = Number(
    (subscribeDiscount + firstMonthOffer + promoDiscount).toFixed(2)
  )
  const amountToFreeShipping = Number(
    Math.max(0, FREE_SHIPPING_THRESHOLD_USD - netMerchandise).toFixed(2)
  )

  return {
    itemCount,
    baseSubtotal,
    subscribeDiscount,
    firstMonthOffer,
    promoDiscount,
    estimatedShipping,
    estimatedTax,
    total,
    totalSavings,
    freeShippingThreshold: FREE_SHIPPING_THRESHOLD_USD,
    freeShippingProgressAmount: netMerchandise,
    amountToFreeShipping,
    freeShippingUnlocked,
  }
}

/**
 * Normalizes a Medusa store product record into a storefront suggestion card model.
 */
function mapMedusaProductToSuggestion(product: Record<string, unknown>): CartSuggestion {
  const metadata = (product.metadata as Record<string, unknown> | undefined) ?? {}
  const variants = Array.isArray(product.variants)
    ? (product.variants as Array<Record<string, unknown>>)
    : []
  const firstVariant = variants[0] ?? {}
  const calcPrice = firstVariant.calculated_price as
    | { calculated_amount?: number }
    | undefined

  const rawGoal =
    typeof metadata.primary_goal === "string"
      ? metadata.primary_goal
      : typeof metadata.goal === "string"
        ? metadata.goal
        : "sleep"

  const activeDose =
    typeof metadata.active_dose === "string" ? metadata.active_dose : ""
  const grade =
    typeof metadata.evidence_grade === "string"
      ? `Grade ${metadata.evidence_grade}`
      : typeof metadata.grade === "string"
        ? `Grade ${metadata.grade}`
        : ""
  const subtitle =
    typeof product.subtitle === "string" && product.subtitle.trim()
      ? product.subtitle
      : [activeDose, grade].filter(Boolean).join(" · ") || "Clinical formula"

  const rawPrice =
    typeof calcPrice?.calculated_amount === "number"
      ? calcPrice.calculated_amount
      : typeof metadata.price_usd === "number"
        ? metadata.price_usd
        : 28

  return {
    productId: String(product.id ?? ""),
    variantId: typeof firstVariant.id === "string" ? firstVariant.id : undefined,
    handle: String(product.handle ?? ""),
    title: String(product.title ?? "Supplement"),
    subtitle,
    goal: rawGoal,
    thumbnail: typeof product.thumbnail === "string" ? product.thumbnail : null,
    unitPriceUsd: rawPrice,
  }
}

/**
 * Reads JSON cleanly from localStorage without throwing during SSR or restricted storage.
 */
function readStorageJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") {
    return fallback
  }
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

/**
 * Persists JSON cleanly to localStorage.
 */
function writeStorageJson(key: string, value: unknown) {
  if (typeof window === "undefined") {
    return
  }
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Ignore storage quota errors in restricted browsing contexts
  }
}

/**
 * Resolves a product's first published Medusa variant ID by handle when a storefront caller
 * adds an item from a fallback card or saved-for-later entry missing `variantId`.
 */
async function resolveVariantIdForHandle(
  handle: string
): Promise<string | undefined> {
  const publishableKey = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY
  if (!publishableKey || !handle) {
    return undefined
  }
  try {
    const res = await fetch(
      `${getClientApiBaseUrl()}/store/products?handle=${encodeURIComponent(handle)}&limit=1&fields=id,*variants.id`,
      {
        headers: { "x-publishable-api-key": publishableKey },
      }
    )
    if (!res.ok) {
      return undefined
    }
    const payload = (await res.json()) as {
      products?: Array<{ variants?: Array<{ id?: string | null }> | null }>
    }
    return (
      payload.products?.[0]?.variants?.find((variant) => Boolean(variant?.id))
        ?.id ?? undefined
    )
  } catch {
    return undefined
  }
}

/**
 * Global cart provider synchronizing Medusa Store Cart state, pricing rules, safety banners,
 * saved-for-later items, recommendations, and side-cart drawer visibility.
 */
export function CartProvider({ children }: { children: React.ReactNode }) {
  const [cartId, setCartId] = React.useState<string | null>(null)
  const [isSideCartOpen, setSideCartOpen] = React.useState(false)
  const [isLoading, setIsLoading] = React.useState(false)
  const [items, setItems] = React.useState<CartItemModel[]>([])
  const [savedItems, setSavedItems] = React.useState<CartItemModel[]>([])
  const [suggestions, setSuggestions] = React.useState<CartSuggestion[]>(
    DEFAULT_SUGGESTIONS
  )
  const [promoCode, setPromoCode] = React.useState<string | null>(null)
  const [promoFeedback, setPromoFeedback] = React.useState<{
    type: "idle" | "error" | "success"
    message: string
  }>({ type: "idle", message: "" })
  const [safetyNotice, setSafetyNotice] = React.useState<SafetyNotice | null>(
    null
  )

  const syncRemoteSafety = React.useCallback(async (nextItems: CartItemModel[]) => {
    const knownWarningItem = nextItems.find((item) => item.interactionWarning)
    if (knownWarningItem?.interactionWarning) {
      setSafetyNotice({
        title: "1 item to check before you order.",
        message: knownWarningItem.interactionWarning,
      })
      return
    }

    if (nextItems.length === 0 || !process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY) {
      setSafetyNotice(null)
      return
    }

    try {
      const response = await fetch(`${getClientApiBaseUrl()}/store/safety/check`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-publishable-api-key":
            process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY,
        },
        body: JSON.stringify({
          products: nextItems
            .map((item) => ({ handle: item.handle }))
            .filter((entry) => Boolean(entry.handle)),
        }),
      })
      if (!response.ok) {
        return
      }
      const data = (await response.json()) as {
        warnings?: Array<{ title?: string; message?: string }>
      }
      if (Array.isArray(data.warnings) && data.warnings.length > 0) {
        const first = data.warnings[0]
        setSafetyNotice({
          title:
            first.title ??
            `${data.warnings.length} item to check before you order.`,
          message:
            first.message ??
            "One or more items in your cart have safety interaction notes.",
        })
      } else {
        setSafetyNotice(null)
      }
    } catch {
      // Keep storefront resilient when backend safety API is unreachable
    }
  }, [])

  const syncMedusaCart = React.useCallback(async (storedCartId: string) => {
    if (!process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY) {
      return
    }

    try {
      const { cart } = await medusa.store.cart.retrieve(storedCartId)
      if (!cart || !Array.isArray(cart.items)) {
        return
      }

      const mapped: CartItemModel[] = cart.items.map((line) => {
        const metadata = (line.metadata ?? {}) as Record<string, unknown>
        const cadenceNum = Number(metadata.cadence_days)
        const cadenceDays: CadenceDays =
          cadenceNum === 60 || cadenceNum === 90 ? cadenceNum : 30

        return {
          id: line.id,
          productId: line.product_id ?? line.id,
          variantId: line.variant_id,
          handle: line.product_handle ?? String(metadata.handle ?? ""),
          title: line.product_title ?? line.title,
          subtitle:
            line.variant_title && line.variant_title !== "Default"
              ? line.variant_title
              : String(metadata.subtitle ?? "Clinical formula"),
          goal: String(metadata.goal ?? metadata.primary_goal ?? "sleep"),
          thumbnail: line.thumbnail ?? null,
          unitPriceUsd: Number(line.unit_price ?? 0),
          quantity: line.quantity,
          purchaseType:
            metadata.purchase_type === "one_time"
              ? "one_time"
              : "subscription",
          cadenceDays,
          isRegimen: Boolean(metadata.is_regimen || metadata.regimen_id),
          timing:
            metadata.timing === "evening" || metadata.timing === "morning"
              ? metadata.timing
              : undefined,
          interactionWarning:
            typeof metadata.interaction_warning === "string"
              ? metadata.interaction_warning
              : undefined,
        }
      })

      setItems(mapped)
      writeStorageJson(CART_ITEMS_STORAGE_KEY, mapped)
      void syncRemoteSafety(mapped)
    } catch {
      // Keep locally cached cart items if Medusa cart retrieval fails
    }
  }, [syncRemoteSafety])

  const loadRecommendations = React.useCallback(async () => {
    if (!process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY) {
      return
    }
    try {
      const { products } = await medusa.store.product.list({ limit: 8 })
      if (Array.isArray(products) && products.length > 0) {
        const mapped = products.map((product) =>
          mapMedusaProductToSuggestion(product as unknown as Record<string, unknown>)
        )
        setSuggestions(mapped)
      }
    } catch {
      // Keep default clinical suggestions when backend catalog is offline
    }
  }, [])

  React.useEffect(() => {
    let active = true

    async function initializeCart() {
      await Promise.resolve()
      if (!active) {
        return
      }

      const storedId = readStorageJson<string | null>(CART_ID_STORAGE_KEY, null)
      const storedItems = readStorageJson<CartItemModel[]>(
        CART_ITEMS_STORAGE_KEY,
        []
      )
      const storedSaved = readStorageJson<CartItemModel[]>(
        SAVED_ITEMS_STORAGE_KEY,
        []
      )
      const storedPromo = readStorageJson<string | null>(PROMO_STORAGE_KEY, null)

      if (storedId) {
        setCartId(storedId)
      }
      if (storedItems.length > 0) {
        setItems(storedItems)
        void syncRemoteSafety(storedItems)
      }
      if (storedSaved.length > 0) {
        setSavedItems(storedSaved)
      }
      if (storedPromo) {
        setPromoCode(storedPromo)
      }

      if (storedId) {
        void syncMedusaCart(storedId)
      }
      void loadRecommendations()
    }

    void initializeCart()
    return () => {
      active = false
    }
  }, [loadRecommendations, syncMedusaCart, syncRemoteSafety])

  const persistItems = React.useCallback(
    (next: CartItemModel[]) => {
      setItems(next)
      writeStorageJson(CART_ITEMS_STORAGE_KEY, next)
      void syncRemoteSafety(next)
    },
    [syncRemoteSafety]
  )

  const persistSavedItems = React.useCallback((next: CartItemModel[]) => {
    setSavedItems(next)
    writeStorageJson(SAVED_ITEMS_STORAGE_KEY, next)
  }, [])

  const openSideCart = React.useCallback(() => setSideCartOpen(true), [])
  const closeSideCart = React.useCallback(() => setSideCartOpen(false), [])

  const refreshCart = React.useCallback(async () => {
    if (cartId) {
      await syncMedusaCart(cartId)
    }
  }, [cartId, syncMedusaCart])

  const addItem = React.useCallback(
    async (
      suggestion: CartSuggestion,
      options?: {
        purchaseType?: PurchaseType
        quantity?: number
        cadenceDays?: CadenceDays
      }
    ) => {
      const purchaseType = options?.purchaseType ?? "subscription"
      const quantityToAdd = Math.max(1, Math.min(10, options?.quantity ?? 1))
      const cadenceDays: CadenceDays = options?.cadenceDays ?? 30
      const existing = items.find(
        (line) =>
          line.handle === suggestion.handle &&
          line.purchaseType === purchaseType
      )

      const nextItems = existing
        ? items.map((line) =>
            line.id === existing.id
              ? {
                  ...line,
                  quantity: Math.min(10, line.quantity + quantityToAdd),
                  cadenceDays,
                }
              : line
          )
        : [
            ...items,
            {
              id: suggestion.variantId
                ? `${suggestion.variantId}-${purchaseType}`
                : `${suggestion.handle}-${Date.now()}`,
              productId: suggestion.productId,
              variantId: suggestion.variantId,
              handle: suggestion.handle,
              title: suggestion.title,
              subtitle: suggestion.subtitle,
              goal: suggestion.goal,
              thumbnail: suggestion.thumbnail,
              unitPriceUsd: suggestion.unitPriceUsd,
              quantity: quantityToAdd,
              purchaseType,
              cadenceDays,
              isRegimen: false,
            },
          ]

      persistItems(nextItems)
      setSideCartOpen(true)

      let resolvedVariantId = suggestion.variantId
      if (
        !resolvedVariantId &&
        suggestion.handle &&
        process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY
      ) {
        resolvedVariantId = await resolveVariantIdForHandle(suggestion.handle)
      }

      if (
        !resolvedVariantId ||
        !process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY
      ) {
        return
      }

      setIsLoading(true)
      try {
        let activeCartId = cartId
        if (!activeCartId) {
          const { cart } = await medusa.store.cart.create(
            {},
            {},
            buildCustomerAuthHeaders()
          )
          activeCartId = cart.id
          setCartId(activeCartId)
          writeStorageJson(CART_ID_STORAGE_KEY, activeCartId)
        }
        await medusa.store.cart.createLineItem(
          activeCartId,
          {
            variant_id: resolvedVariantId,
            quantity: quantityToAdd,
            metadata: {
              purchase_type: purchaseType,
              cadence_days: cadenceDays,
              goal: suggestion.goal,
              subtitle: suggestion.subtitle,
              handle: suggestion.handle,
            },
          },
          {},
          buildCustomerAuthHeaders()
        )
        await syncMedusaCart(activeCartId)
      } catch {
        // Optimistic cart item stays active offline
      } finally {
        setIsLoading(false)
      }
    },
    [cartId, items, persistItems, syncMedusaCart]
  )

  const addRegimenPlan = React.useCallback(
    async (input: AddRegimenPlanInput) => {
      if (input.items.length === 0) {
        return
      }

      const purchaseType: PurchaseType =
        input.billingPlan === "one_time" ? "one_time" : "subscription"
      const cadenceDays: CadenceDays =
        input.billingPlan === "prepaid_3m" ? 90 : 30

      const nonRegimenItems = items.filter((line) => !line.isRegimen)
      const nextRegimenItems: CartItemModel[] = input.items.map((item) => ({
        id: item.variantId
          ? `${item.variantId}-regimen-${purchaseType}`
          : `${item.handle}-regimen-${Date.now()}`,
        productId: item.productId,
        variantId: item.variantId,
        handle: item.handle,
        title: item.title,
        subtitle: item.subtitle,
        goal: item.goal,
        thumbnail: item.thumbnail,
        unitPriceUsd: item.unitPriceUsd,
        quantity: Math.max(1, Math.min(10, item.quantity ?? 1)),
        purchaseType,
        cadenceDays,
        isRegimen: true,
        timing: item.timing ?? "morning",
      }))

      persistItems([...nextRegimenItems, ...nonRegimenItems])
      setSideCartOpen(true)

      const publishableKey = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY
      if (!publishableKey) {
        return
      }

      setIsLoading(true)
      try {
        let activeCartId = cartId
        if (!activeCartId) {
          const { cart } = await medusa.store.cart.create(
            {},
            {},
            buildCustomerAuthHeaders()
          )
          activeCartId = cart.id
          setCartId(activeCartId)
          writeStorageJson(CART_ID_STORAGE_KEY, activeCartId)
        }

        if (
          input.billingPlan !== "one_time" &&
          (input.regimenId || input.responseId)
        ) {
          await fetch(`${getClientApiBaseUrl()}/store/carts/${activeCartId}/regimen`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-publishable-api-key": publishableKey,
              ...(input.anonymousId
                ? { "x-anonymous-id": input.anonymousId }
                : {}),
            },
            body: JSON.stringify({
              regimen_id: input.regimenId ?? undefined,
              response_id: input.responseId ?? undefined,
              anonymous_id: input.anonymousId ?? undefined,
              token: input.resumeToken ?? undefined,
              billing_plan:
                input.billingPlan === "prepaid_3m" ? "prepaid_3m" : "monthly",
              cadence_days: cadenceDays,
              items_override: input.items.map((item) => ({
                sku: item.sku,
                product_id: item.productId,
                variant_id: item.variantId,
                quantity: Math.max(1, item.quantity ?? 1),
              })),
            }),
          })
          await syncMedusaCart(activeCartId)
          return
        }

        for (const item of input.items) {
          if (!item.variantId) {
            continue
          }
          await medusa.store.cart.createLineItem(activeCartId, {
            variant_id: item.variantId,
            quantity: Math.max(1, item.quantity ?? 1),
            metadata: {
              purchase_type: purchaseType,
              cadence_days: cadenceDays,
              is_regimen: true,
              daily_timing: item.timing ?? "morning",
              goal: item.goal,
              subtitle: item.subtitle,
              handle: item.handle,
            },
          })
        }
        await syncMedusaCart(activeCartId)
      } catch {
        // Optimistic regimen items stay active offline
      } finally {
        setIsLoading(false)
      }
    },
    [cartId, items, persistItems, syncMedusaCart]
  )

  const updateQuantity = React.useCallback(
    async (itemId: string, nextQuantity: number) => {
      if (nextQuantity <= 0) {
        const nextItems = items.filter((item) => item.id !== itemId)
        persistItems(nextItems)
        if (cartId && process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY) {
          try {
            await medusa.store.cart.deleteLineItem(cartId, itemId)
          } catch {
            // Keep optimistic removal
          }
        }
        return
      }

      const nextItems = items.map((item) =>
        item.id === itemId ? { ...item, quantity: nextQuantity } : item
      )
      persistItems(nextItems)

      if (cartId && process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY) {
        try {
          await medusa.store.cart.updateLineItem(cartId, itemId, {
            quantity: nextQuantity,
          })
        } catch {
          // Keep optimistic quantity update
        }
      }
    },
    [cartId, items, persistItems]
  )

  const updatePurchaseType = React.useCallback(
    async (itemId: string, purchaseType: PurchaseType) => {
      const nextItems = items.map((item) =>
        item.id === itemId ? { ...item, purchaseType } : item
      )
      persistItems(nextItems)

      if (cartId && process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY) {
        try {
          await fetch(`${getClientApiBaseUrl()}/store/carts/${cartId}/pricing`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-publishable-api-key":
                process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY,
            },
            body: JSON.stringify({
              line_updates: [{ item_id: itemId, purchase_type: purchaseType }],
            }),
          })
        } catch {
          // Keep optimistic purchase type
        }
      }
    },
    [cartId, items, persistItems]
  )

  const updateCadenceDays = React.useCallback(
    async (itemId: string, cadenceDays: CadenceDays) => {
      const nextItems = items.map((item) =>
        item.id === itemId ? { ...item, cadenceDays } : item
      )
      persistItems(nextItems)

      if (cartId && process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY) {
        try {
          await fetch(`${getClientApiBaseUrl()}/store/carts/${cartId}/pricing`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-publishable-api-key":
                process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY,
            },
            body: JSON.stringify({
              line_updates: [{ item_id: itemId, cadence_days: cadenceDays }],
            }),
          })
        } catch {
          // Keep optimistic cadence change
        }
      }
    },
    [cartId, items, persistItems]
  )

  const removeItem = React.useCallback(
    async (itemId: string) => {
      const nextItems = items.filter((item) => item.id !== itemId)
      persistItems(nextItems)

      if (cartId && process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY) {
        try {
          await medusa.store.cart.deleteLineItem(cartId, itemId)
        } catch {
          // Keep optimistic removal
        }
      }
    },
    [cartId, items, persistItems]
  )

  const saveForLater = React.useCallback(
    async (itemId: string) => {
      const target = items.find((item) => item.id === itemId)
      if (!target) {
        return
      }
      persistItems(items.filter((item) => item.id !== itemId))
      persistSavedItems([
        target,
        ...savedItems.filter((item) => item.id !== itemId),
      ])

      if (cartId && process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY) {
        try {
          await medusa.store.cart.deleteLineItem(cartId, itemId)
        } catch {
          // Keep optimistic save-for-later move
        }
      }
    },
    [cartId, items, persistItems, persistSavedItems, savedItems]
  )

  const moveToCart = React.useCallback(
    async (itemId: string) => {
      const target = savedItems.find((item) => item.id === itemId)
      if (!target) {
        return
      }
      persistSavedItems(savedItems.filter((item) => item.id !== itemId))
      await addItem(
        {
          productId: target.productId,
          variantId: target.variantId,
          handle: target.handle,
          title: target.title,
          subtitle: target.subtitle,
          goal: target.goal,
          thumbnail: target.thumbnail,
          unitPriceUsd: target.unitPriceUsd,
        },
        {
          purchaseType: target.purchaseType,
          quantity: target.quantity,
          cadenceDays: target.cadenceDays,
        }
      )
    },
    [addItem, persistSavedItems, savedItems]
  )

  const removeSavedItem = React.useCallback(
    (itemId: string) => {
      persistSavedItems(savedItems.filter((item) => item.id !== itemId))
    },
    [persistSavedItems, savedItems]
  )

  const applyPromoCode = React.useCallback((rawCode: string) => {
    const normalized = rawCode.trim().toUpperCase()
    if (!normalized) {
      setPromoFeedback({
        type: "error",
        message: "Enter a promo code to apply.",
      })
      return
    }

    if (normalized === "WELCOME10") {
      setPromoCode(normalized)
      writeStorageJson(PROMO_STORAGE_KEY, normalized)
      setPromoFeedback({
        type: "success",
        message: "WELCOME10 applied (10% off).",
      })
      return
    }

    setPromoFeedback({
      type: "error",
      message: "Invalid promo code. Try WELCOME10.",
    })
  }, [])

  const clearPromoCode = React.useCallback(() => {
    setPromoCode(null)
    writeStorageJson(PROMO_STORAGE_KEY, null)
    setPromoFeedback({ type: "idle", message: "" })
  }, [])

  const clearCart = React.useCallback(() => {
    persistItems([])
    setCartId(null)
    writeStorageJson(CART_ID_STORAGE_KEY, null)
    setPromoCode(null)
    writeStorageJson(PROMO_STORAGE_KEY, null)
    setPromoFeedback({ type: "idle", message: "" })
  }, [persistItems])

  const totals = React.useMemo(
    () => calculateCartTotals(items, promoCode),
    [items, promoCode]
  )

  const filteredSuggestions = React.useMemo(() => {
    const handlesInCart = new Set(items.map((item) => item.handle))
    const remaining = suggestions.filter(
      (candidate) => !handlesInCart.has(candidate.handle)
    )
    return remaining.length >= 4 ? remaining.slice(0, 4) : suggestions.slice(0, 4)
  }, [items, suggestions])

  const value = React.useMemo<CartContextValue>(
    () => ({
      cartId,
      isSideCartOpen,
      isLoading,
      items,
      savedItems,
      suggestions: filteredSuggestions,
      promoCode,
      promoFeedback,
      safetyNotice,
      totals,
      openSideCart,
      closeSideCart,
      setSideCartOpen,
      addItem,
      addRegimenPlan,
      updateQuantity,
      updatePurchaseType,
      updateCadenceDays,
      removeItem,
      saveForLater,
      moveToCart,
      removeSavedItem,
      applyPromoCode,
      clearCart,
      clearPromoCode,
      refreshCart,
    }),
    [
      addItem,
      addRegimenPlan,
      applyPromoCode,
      cartId,
      clearCart,
      clearPromoCode,
      closeSideCart,
      filteredSuggestions,
      isLoading,
      isSideCartOpen,
      items,
      moveToCart,
      openSideCart,
      promoCode,
      promoFeedback,
      refreshCart,
      removeItem,
      removeSavedItem,
      safetyNotice,
      saveForLater,
      savedItems,
      totals,
      updateCadenceDays,
      updatePurchaseType,
      updateQuantity,
    ]
  )

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

const FALLBACK_CART_CONTEXT: CartContextValue = {
  cartId: null,
  isSideCartOpen: false,
  isLoading: false,
  items: [],
  savedItems: [],
  suggestions: DEFAULT_SUGGESTIONS,
  promoCode: null,
  promoFeedback: { type: "idle", message: "" },
  safetyNotice: null,
  totals: calculateCartTotals([], null),
  openSideCart: () => {},
  closeSideCart: () => {},
  setSideCartOpen: () => {},
  addItem: async () => {},
  addRegimenPlan: async () => {},
  updateQuantity: async () => {},
  updatePurchaseType: async () => {},
  updateCadenceDays: async () => {},
  removeItem: async () => {},
  saveForLater: async () => {},
  moveToCart: async () => {},
  removeSavedItem: () => {},
  applyPromoCode: () => {},
  clearPromoCode: () => {},
  clearCart: () => {},
  refreshCart: async () => {},
}

/**
 * Consumes storefront CartContext, returning an empty safe fallback when rendered outside CartProvider.
 */
export function useCart(): CartContextValue {
  return React.useContext(CartContext) ?? FALLBACK_CART_CONTEXT
}
