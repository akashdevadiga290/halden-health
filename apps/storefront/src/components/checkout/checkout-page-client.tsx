"use client"

import * as React from "react"
import dynamic from "next/dynamic"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useCart, type CartItemModel } from "@/components/cart/cart-provider"
import { PaymentMethodPicker } from "@/components/checkout/payment-method-picker"
import type { CheckoutPaymentOption } from "@/components/checkout/types"
import { cn } from "@/lib/cn"
import {
  buildCustomerAuthHeaders,
  fetchSignedInCustomer,
  signOutCustomerSession,
} from "@/lib/customer-session"
import { getClientApiBaseUrl, medusa } from "@/lib/medusa"
import type { HttpTypes } from "@medusajs/types"
import {
  buildDailyScheduleFromItems,
  formatDeliveryAndRenewalDates,
  saveOrderConfirmationReceipt,
  type OrderConfirmationData,
} from "@/lib/order-confirmation"
import { openRazorpayCheckout } from "@/lib/razorpay-checkout"

const LazyStripePaymentForm = dynamic(
  () =>
    import("@/components/checkout/stripe-payment-element").then(
      (mod) => mod.StripePaymentForm
    ),
  { ssr: false }
)

type ShippingMethodId = "ground" | "two_day"

type PlacesPrediction = {
  place_id: string
  description: string
  main_text: string
  secondary_text: string
}

type CountryOption = {
  code: string
  label: string
}

const COUNTRY_OPTIONS: CountryOption[] = [
  { code: "US", label: "United States" },
  { code: "GB", label: "United Kingdom" },
  { code: "IN", label: "India" },
]

type StoreRegionRecord = {
  id: string
  name?: string
  currency_code?: string
  countries?: Array<{ iso_2?: string | null }> | null
}

/**
 * Extracts a human-readable error message from Medusa SDK or fetch errors.
 */
function extractCheckoutErrorMessage(
  err: unknown,
  fallbackMessage: string
): string {
  if (err instanceof Error && err.message.trim()) {
    return err.message.trim()
  }
  if (
    typeof err === "object" &&
    err !== null &&
    "message" in err &&
    typeof (err as { message?: unknown }).message === "string"
  ) {
    const msg = (err as { message: string }).message.trim()
    if (msg) {
      return msg
    }
  }
  return fallbackMessage
}

/**
 * Formats a monetary amount using the active Medusa cart currency code (USD, GBP, INR).
 */
function formatMoney(amount: number, currencyCode = "usd"): string {
  const safe = Number.isFinite(amount) ? amount : 0
  const normalized = currencyCode.toUpperCase()
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: normalized,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safe)
  } catch {
    return `${normalized} ${safe.toFixed(2)}`
  }
}

/**
 * Selects the best matching Medusa shipping option for the chosen checkout delivery speed.
 */
function pickShippingOptionId(
  options: Array<{ id?: string; name?: string | null; data?: Record<string, unknown> | null }>,
  shippingMethod: ShippingMethodId
): string | null {
  const valid = options.filter((opt): opt is { id: string; name?: string | null; data?: Record<string, unknown> | null } =>
    Boolean(opt.id)
  )
  if (valid.length === 0) {
    return null
  }
  if (shippingMethod === "two_day") {
    const express = valid.find((opt) =>
      /express|2-?day|two[- ]?day|priority|next/i.test(opt.name ?? "")
    )
    if (express) {
      return express.id
    }
  } else {
    const standard = valid.find((opt) =>
      /standard|ground|tracked/i.test(opt.name ?? "")
    )
    if (standard) {
      return standard.id
    }
  }
  return valid[0].id
}

/**
 * Computes unit line price shown in Order Summary including 15% subscription savings.
 */
function resolveLineDisplayTotal(item: CartItemModel): number {
  const unit =
    item.purchaseType === "subscription"
      ? item.unitPriceUsd * 0.85
      : item.unitPriceUsd
  return Math.round(unit * item.quantity * 100) / 100
}

/**
 * Secure Checkout client flow mapped to `/checkout`, matching Figma Desktop 1200,
 * Tablet 641, and Mobile 360 designs. Hydrates authenticated customer details when logged in,
 * prompts guest contact email cleanly when signed out, and supports Places autocomplete,
 * Shippo delivery options, regional PaymentMethodPicker, and Medusa order completion.
 */
export function CheckoutPageClient() {
  const router = useRouter()
  const {
    cartId,
    items,
    promoCode,
    promoFeedback,
    totals,
    applyPromoCode,
    clearPromoCode,
    clearCart,
  } = useCart()

  const [mobileSummaryOpen, setMobileSummaryOpen] = React.useState(false)
  const [activeStep, setActiveStep] = React.useState<1 | 2 | 3>(1)

  // Step 1: Contact and account (real signed-in customer vs guest)
  const [isSignedInCustomer, setIsSignedInCustomer] = React.useState(false)
  const [email, setEmail] = React.useState("")
  const [isEditingContact, setIsEditingContact] = React.useState(true)
  const [contactError, setContactError] = React.useState<string | null>(null)
  const [magicLinkStatus, setMagicLinkStatus] = React.useState<string | null>(
    null
  )

  // Step 2: Delivery
  const [fullName, setFullName] = React.useState("")
  const [addressSearch, setAddressSearch] = React.useState("")
  const [addressLine1, setAddressLine1] = React.useState("")
  const [addressLine2, setAddressLine2] = React.useState("")
  const [city, setCity] = React.useState("")
  const [stateProvince, setStateProvince] = React.useState("")
  const [postcode, setPostcode] = React.useState("")
  const [countryCode, setCountryCode] = React.useState("US")
  const [phone, setPhone] = React.useState("")
  const [manualAddressOpen, setManualAddressOpen] = React.useState(false)
  const [predictions, setPredictions] = React.useState<PlacesPrediction[]>([])
  const [selectedPlaceId, setSelectedPlaceId] = React.useState<
    string | undefined
  >(undefined)
  const [shippingMethod, setShippingMethod] =
    React.useState<ShippingMethodId>("ground")
  const [deliveryError, setDeliveryError] = React.useState<string | null>(null)
  const [isValidatingDelivery, setIsValidatingDelivery] = React.useState(false)

  // Step 3: Payment & Order Summary
  const [promoInput, setPromoInput] = React.useState(promoCode ?? "")
  const [consentAccepted, setConsentAccepted] = React.useState(true)
  const [selectedPaymentMethod, setSelectedPaymentMethod] =
    React.useState<CheckoutPaymentOption | null>(null)
  const [activeRegionId, setActiveRegionId] = React.useState<string | null>(
    null
  )
  const [regions, setRegions] = React.useState<StoreRegionRecord[]>([])
  const [liveCart, setLiveCart] = React.useState<HttpTypes.StoreCart | null>(
    null
  )
  const [stripeClientSecret, setStripeClientSecret] = React.useState<
    string | null
  >(null)
  const [paymentError, setPaymentError] = React.useState<string | null>(null)
  const [isPlacingOrder, setIsPlacingOrder] = React.useState(false)

  /**
   * Hydrates the active Medusa cart so regional currency, shipping, and tax totals
   * reflect the cart's real region (USD / GBP / INR) instead of local USD estimates.
   */
  React.useEffect(() => {
    const publishableKey = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY
    if (!cartId || !publishableKey) {
      return
    }
    let active = true
    void medusa.store.cart
      .retrieve(cartId)
      .then(({ cart }) => {
        if (!active) {
          return
        }
        setLiveCart(cart)
        if (cart.region_id) {
          setActiveRegionId(cart.region_id)
        }
      })
      .catch(() => {
        // Leave local estimates active if backend cart retrieval fails transiently
      })
    return () => {
      active = false
    }
  }, [cartId])

  /**
   * Loads Medusa store regions once when a publishable key is configured so checkout
   * can map any selected shipping country code to its matching backend region ID.
   */
  React.useEffect(() => {
    const publishableKey = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY
    if (!publishableKey) {
      return
    }
    let active = true
    const backendUrl = getClientApiBaseUrl()
    void fetch(`${backendUrl}/store/regions?limit=50`, {
      headers: { "x-publishable-api-key": publishableKey },
    })
      .then(async (res) => {
        if (!res.ok) {
          return
        }
        const payload = (await res.json()) as {
          regions?: StoreRegionRecord[]
        }
        if (active && Array.isArray(payload.regions)) {
          setRegions(payload.regions)
        }
      })
      .catch(() => {
        // Leave regions empty when backend is unreachable
      })
    return () => {
      active = false
    }
  }, [])

  /**
   * Ensures the active Medusa cart uses the region matching targetCountryCode
   * before updating the shipping address or loading region-filtered payment methods.
   */
  const syncCartRegionForCountry = React.useCallback(
    async (
      targetCartId: string,
      targetCountryCode: string
    ): Promise<
      { ok: true; regionId: string | null } | { ok: false; error: string }
    > => {
      const publishableKey = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY
      if (!publishableKey) {
        return { ok: true, regionId: null }
      }
      const normalizedCountry = targetCountryCode.trim().toLowerCase()
      let availableRegions = regions

      if (availableRegions.length === 0) {
        try {
          const res = await fetch(
            `${getClientApiBaseUrl()}/store/regions?limit=50`,
            {
              headers: { "x-publishable-api-key": publishableKey },
            }
          )
          if (res.ok) {
            const payload = (await res.json()) as {
              regions?: StoreRegionRecord[]
            }
            if (Array.isArray(payload.regions)) {
              availableRegions = payload.regions
              setRegions(payload.regions)
            }
          }
        } catch {
          // Proceed and let cart update report any network failure
        }
      }

      if (availableRegions.length === 0) {
        return { ok: true, regionId: activeRegionId }
      }

      const matchedRegion = availableRegions.find((region) =>
        (region.countries ?? []).some(
          (country) => country?.iso_2?.toLowerCase() === normalizedCountry
        )
      )

      if (!matchedRegion) {
        const supportedNames = availableRegions
          .map((region) => region.name)
          .filter(Boolean)
          .join(", ")
        return {
          ok: false,
          error: supportedNames
            ? `Shipping to ${targetCountryCode.toUpperCase()} is not currently available. Supported regions: ${supportedNames}.`
            : `Shipping to ${targetCountryCode.toUpperCase()} is not currently supported.`,
        }
      }

      if (activeRegionId !== matchedRegion.id) {
        const { cart: updatedCart } = await medusa.store.cart.update(
          targetCartId,
          {
            region_id: matchedRegion.id,
          },
          {},
          buildCustomerAuthHeaders()
        )
        setLiveCart(updatedCart)
        setActiveRegionId(matchedRegion.id)
      }

      return { ok: true, regionId: matchedRegion.id }
    },
    [activeRegionId, regions]
  )

  React.useEffect(() => {
    let active = true
    void fetchSignedInCustomer().then((profile) => {
      if (!active || !profile.isSignedIn) {
        return
      }
      setIsSignedInCustomer(true)
      setEmail(profile.email)
      setIsEditingContact(false)
      setActiveStep(2)

      if (profile.fullName) {
        setFullName((prev) => prev || profile.fullName)
      }
      if (profile.phone) {
        setPhone((prev) => prev || profile.phone)
      }
      if (profile.defaultAddress) {
        const addr = profile.defaultAddress
        if (addr.address1) {
          setAddressLine1((prev) => prev || addr.address1)
          setAddressSearch((prev) => prev || addr.address1)
        }
        if (addr.address2) {
          setAddressLine2((prev) => prev || addr.address2)
        }
        if (addr.city) {
          setCity((prev) => prev || addr.city)
        }
        if (addr.province) {
          setStateProvince((prev) => prev || addr.province)
        }
        if (addr.postalCode) {
          setPostcode((prev) => prev || addr.postalCode)
        }
        if (addr.countryCode) {
          setCountryCode(addr.countryCode)
        }
      }
    })
    return () => {
      active = false
    }
  }, [])

  const hasSubscription = items.some(
    (item) => item.purchaseType === "subscription"
  )
  const shippingUsd = shippingMethod === "two_day" ? 9 : 0
  const discountUsd =
    Math.round(
      (totals.subscribeDiscount + totals.firstMonthOffer + totals.promoDiscount) *
        100
    ) / 100
  const netBeforeShipping = Math.max(0, totals.baseSubtotal - discountUsd)
  const taxUsd = Math.round(netBeforeShipping * 0.08 * 100) / 100
  const finalTotalUsd =
    Math.round((netBeforeShipping + shippingUsd + taxUsd) * 100) / 100

  const useLiveCartTotals = Boolean(
    cartId &&
      liveCart &&
      typeof liveCart.total === "number" &&
      liveCart.currency_code
  )
  const displayCurrency = useLiveCartTotals
    ? (liveCart?.currency_code ?? "usd").toLowerCase()
    : "usd"
  const displaySubtotal = useLiveCartTotals
    ? Number(liveCart?.item_subtotal ?? liveCart?.subtotal ?? 0)
    : totals.baseSubtotal
  const displayDiscount = useLiveCartTotals
    ? Number(liveCart?.discount_total ?? 0)
    : discountUsd
  const displayShipping = useLiveCartTotals
    ? Number(liveCart?.shipping_total ?? 0)
    : shippingUsd
  const displayTax = useLiveCartTotals
    ? Number(liveCart?.tax_total ?? 0)
    : taxUsd
  const displayTotal = useLiveCartTotals
    ? Number(liveCart?.total ?? 0)
    : finalTotalUsd
  const hasUnsyncedCartItems = Boolean(
    useLiveCartTotals && items.length > 0 && (liveCart?.items?.length ?? 0) === 0
  )

  /**
   * Resolves the display price for a single checkout line item in the active cart currency.
   */
  const resolveOrderLineTotal = (item: CartItemModel): number => {
    if (useLiveCartTotals && Array.isArray(liveCart?.items)) {
      const match = liveCart.items.find((line) => {
        const meta = line.metadata as Record<string, unknown> | undefined
        return (
          (item.variantId && line.variant_id === item.variantId) ||
          meta?.handle === item.handle ||
          line.product_handle === item.handle
        )
      })
      if (match && typeof match.total === "number") {
        return match.total
      }
      if (match && typeof match.unit_price === "number") {
        return match.unit_price * (match.quantity ?? item.quantity)
      }
    }
    return resolveLineDisplayTotal(item)
  }

  /**
   * Ensures the Medusa cart has a valid shipping method attached for the selected delivery
   * option before payment session initiation or order completion.
   */
  const ensureCartShippingMethod = React.useCallback(
    async (targetCartId: string): Promise<HttpTypes.StoreCart> => {
      const { shipping_options } =
        await medusa.store.fulfillment.listCartOptions({
          cart_id: targetCartId,
        })
      const chosenOptionId = pickShippingOptionId(
        shipping_options ?? [],
        shippingMethod
      )
      if (!chosenOptionId) {
        throw new Error(
          "No shipping method is available for the selected delivery address."
        )
      }

      const { cart: currentCart } = await medusa.store.cart.retrieve(targetCartId)
      const alreadyAttached = (currentCart.shipping_methods ?? []).some(
        (method) => method.shipping_option_id === chosenOptionId
      )
      if (alreadyAttached) {
        setLiveCart(currentCart)
        return currentCart
      }

      const { cart: updatedCart } = await medusa.store.cart.addShippingMethod(
        targetCartId,
        { option_id: chosenOptionId }
      )
      setLiveCart(updatedCart)
      return updatedCart
    },
    [shippingMethod]
  )

  /**
   * Syncs region, address, and shipping method on the Medusa cart, then initiates a payment
   * session for the requested provider ID so cart completion can authorize cleanly.
   */
  const prepareCartAndPaymentSession = React.useCallback(
    async (params: {
      targetCartId: string
      providerId: string
      sessionData?: Record<string, unknown>
    }) => {
      const nameParts = fullName.trim().split(/\s+/)
      const firstName = nameParts[0] || "there"
      const lastName = nameParts.slice(1).join(" ") || "Customer"
      const effectiveAddress1 = (addressLine1 || addressSearch).trim()

      const regionSync = await syncCartRegionForCountry(
        params.targetCartId,
        countryCode
      )
      if (!regionSync.ok) {
        throw new Error(regionSync.error)
      }

      if (isSignedInCustomer) {
        try {
          await medusa.store.cart.transferCart(
            params.targetCartId,
            {},
            buildCustomerAuthHeaders()
          )
        } catch {
          // Ignore if cart is already attached to this customer
        }
      }

      await medusa.store.cart.update(
        params.targetCartId,
        {
          email: email.trim(),
          shipping_address: {
            first_name: firstName,
            last_name: lastName,
            address_1: effectiveAddress1,
            address_2: addressLine2.trim() || undefined,
            city: city.trim(),
            province: stateProvince.trim() || undefined,
            postal_code: postcode.trim(),
            country_code: countryCode.toLowerCase(),
            phone: phone.trim() || undefined,
          },
        },
        {},
        buildCustomerAuthHeaders()
      )

      const cartWithShipping = await ensureCartShippingMethod(params.targetCartId)
      const { payment_collection } =
        await medusa.store.payment.initiatePaymentSession(cartWithShipping, {
          provider_id: params.providerId,
          ...(params.sessionData ? { data: params.sessionData } : {}),
        })

      const session =
        payment_collection.payment_sessions?.find(
          (item) => item.provider_id === params.providerId
        ) ?? payment_collection.payment_sessions?.[0]

      if (!session) {
        throw new Error(
          `Could not initialize payment session for ${params.providerId}.`
        )
      }

      return {
        firstName,
        cart: cartWithShipping,
        paymentCollection: payment_collection,
        session,
      }
    },
    [
      addressLine1,
      addressLine2,
      addressSearch,
      city,
      countryCode,
      email,
      ensureCartShippingMethod,
      fullName,
      phone,
      postcode,
      stateProvince,
      syncCartRegionForCountry,
      isSignedInCustomer,
    ]
  )

  /**
   * Saves the completed order confirmation receipt, clears the cart, and navigates to
   * /order/confirmed/[id].
   */
  const finalizeOrderConfirmation = React.useCallback(
    (params: {
      orderId: string
      displayId: string
      firstName: string
      orderTotal: number
    }) => {
      const { morningSchedule, eveningSchedule } =
        buildDailyScheduleFromItems(items)
      const { estimatedArrival, firstRenewalDate } =
        formatDeliveryAndRenewalDates(shippingMethod, 30)

      const receipt: OrderConfirmationData = {
        orderId: params.orderId,
        displayId: params.displayId,
        customerFirstName: params.firstName,
        email: email.trim(),
        estimatedArrival,
        hasSubscription,
        firstRenewalDate: hasSubscription ? firstRenewalDate : null,
        isGuestOrder: !isSignedInCustomer,
        totalUsd: params.orderTotal,
        morningSchedule,
        eveningSchedule,
      }

      saveOrderConfirmationReceipt(receipt)
      clearCart()
      setLiveCart(null)
      setIsPlacingOrder(false)
      router.push(`/order/confirmed/${encodeURIComponent(params.orderId)}`)
    },
    [
      clearCart,
      email,
      hasSubscription,
      isSignedInCustomer,
      items,
      router,
      shippingMethod,
    ]
  )

  /**
   * Validates the Step 01 contact email and advances cleanly to Step 02 Delivery.
   */
  const handleSaveContact = () => {
    setContactError(null)
    const cleanEmail = email.trim()
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setContactError("Enter a valid email address.")
      return
    }
    setEmail(cleanEmail)
    setIsEditingContact(false)
    setActiveStep(2)
  }

  /**
   * Switches out of the current signed-in account so another customer or guest can check out.
   */
  const handleSwitchAccount = async () => {
    await signOutCustomerSession()
    setIsSignedInCustomer(false)
    setEmail("")
    setIsEditingContact(true)
    setActiveStep(1)
  }

  /**
   * Fetches Google Places address autocomplete predictions from `/store/addresses/autocomplete`
   * whenever the user types 3 or more characters into the delivery address search input.
   */
  const handleAddressQueryChange = async (value: string) => {
    setAddressSearch(value)
    setAddressLine1(value)
    setSelectedPlaceId(undefined)
    setDeliveryError(null)

    const trimmed = value.trim()
    if (trimmed.length < 3) {
      setPredictions([])
      return
    }

    const backendUrl = getClientApiBaseUrl()
    const publishableKey = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      }
      if (publishableKey) {
        headers["x-publishable-api-key"] = publishableKey
      }
      const res = await fetch(`${backendUrl}/store/addresses/autocomplete`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          input: trimmed,
          country_code: countryCode.toLowerCase(),
        }),
      })
      if (!res.ok) {
        return
      }
      const data = (await res.json()) as { predictions?: PlacesPrediction[] }
      setPredictions(Array.isArray(data.predictions) ? data.predictions : [])
    } catch {
      // Allow manual entry seamlessly when backend or Places API is offline
    }
  }

  /**
   * Applies a selected Google Places autocomplete suggestion to the delivery address fields.
   */
  const handleSelectPrediction = (prediction: PlacesPrediction) => {
    setAddressSearch(prediction.description)
    setAddressLine1(prediction.main_text || prediction.description)
    setSelectedPlaceId(prediction.place_id)
    setPredictions([])

    const parts = prediction.secondary_text
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
    if (parts[0]) {
      setCity(parts[0])
    }
    if (parts[1]) {
      const stateZip = parts[1].split(/\s+/)
      if (stateZip[0]) {
        setStateProvince(stateZip[0])
      }
      if (stateZip[1]) {
        setPostcode(stateZip[1])
      }
    }
  }

  /**
   * Requests a magic sign-in link for the current contact email without leaving checkout.
   */
  const handleSendMagicLink = async () => {
    const cleanEmail = email.trim()
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setMagicLinkStatus("Enter a valid email address first.")
      return
    }
    const backendUrl = getClientApiBaseUrl()
    const publishableKey = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      }
      if (publishableKey) {
        headers["x-publishable-api-key"] = publishableKey
      }
      await fetch(`${backendUrl}/store/auth/magic-link`, {
        method: "POST",
        headers,
        body: JSON.stringify({ email: cleanEmail }),
      })
      setMagicLinkStatus(`Sign-in link sent to ${cleanEmail}.`)
    } catch {
      setMagicLinkStatus(`Check ${cleanEmail} for your sign-in link.`)
    }
  }

  /**
   * Validates contact and delivery address fields via `/store/addresses/validate` with local
   * structural fallback and advances checkout cleanly to Step 03 Payment.
   */
  const handleContinueToPayment = async () => {
    setDeliveryError(null)
    if (!email.trim() || !email.includes("@")) {
      setIsEditingContact(true)
      setActiveStep(1)
      setContactError("Enter a valid email address.")
      return
    }

    const effectiveAddress1 = (addressLine1 || addressSearch).trim()
    if (!fullName.trim()) {
      setDeliveryError("Enter your full name.")
      return
    }
    if (effectiveAddress1.length < 3 || !city.trim() || !postcode.trim()) {
      setDeliveryError("Enter your street address, city, and postcode.")
      return
    }

    setIsValidatingDelivery(true)
    const backendUrl = getClientApiBaseUrl()
    const publishableKey = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY
    try {
      if (publishableKey) {
        const res = await fetch(`${backendUrl}/store/addresses/validate`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-publishable-api-key": publishableKey,
          },
          body: JSON.stringify({
            place_id: selectedPlaceId,
            address: {
              address_1: effectiveAddress1,
              address_2: addressLine2.trim() || null,
              city: city.trim(),
              province: stateProvince.trim() || null,
              postal_code: postcode.trim(),
              country_code: countryCode.toLowerCase(),
            },
          }),
        })
        if (res.ok) {
          const data = (await res.json()) as {
            valid?: boolean
            issues?: string[]
          }
          if (data.valid === false && data.issues?.length) {
            setDeliveryError(data.issues[0])
            return
          }
        }
      }
      if (cartId && process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY) {
        const regionSync = await syncCartRegionForCountry(cartId, countryCode)
        if (!regionSync.ok) {
          setDeliveryError(regionSync.error)
          return
        }
        await medusa.store.cart.update(
          cartId,
          {
            email: email.trim(),
            shipping_address: {
              first_name: fullName.trim().split(/\s+/)[0] || "there",
              last_name:
                fullName.trim().split(/\s+/).slice(1).join(" ") || "Customer",
              address_1: effectiveAddress1,
              address_2: addressLine2.trim() || undefined,
              city: city.trim(),
              province: stateProvince.trim() || undefined,
              postal_code: postcode.trim(),
              country_code: countryCode.toLowerCase(),
              phone: phone.trim() || undefined,
            },
          },
          {},
          buildCustomerAuthHeaders()
        )
        await ensureCartShippingMethod(cartId)
      }
      setActiveStep(3)
    } catch (err) {
      setDeliveryError(
        extractCheckoutErrorMessage(
          err,
          "Unable to update shipping region for the selected country."
        )
      )
    } finally {
      setIsValidatingDelivery(false)
    }
  }

  /**
   * Completes the active Medusa cart or creates an offline confirmation receipt and navigates
   * to `/order/confirmed/[id]`.
   */
  const handlePlaceOrder = async () => {
    setPaymentError(null)
    if (items.length === 0) {
      setPaymentError("Your cart is empty. Add items before placing an order.")
      return
    }
    if (!email.trim() || !email.includes("@")) {
      setIsEditingContact(true)
      setActiveStep(1)
      setContactError("Enter a valid email address.")
      return
    }
    const effectiveAddress1 = (addressLine1 || addressSearch).trim()
    if (
      !fullName.trim() ||
      effectiveAddress1.length < 3 ||
      !city.trim() ||
      !postcode.trim()
    ) {
      setActiveStep(2)
      setDeliveryError(
        "Complete your shipping address before placing your order."
      )
      return
    }
    if (hasSubscription && !consentAccepted) {
      setPaymentError(
        "Please accept the subscription renewal consent checkbox to continue."
      )
      return
    }

    setIsPlacingOrder(true)
    const nameParts = fullName.trim().split(/\s+/)
    const firstName = nameParts[0] || "there"

    let resolvedOrderId = `HL-${String(Date.now()).slice(-5)}`
    let resolvedDisplayId = resolvedOrderId

    if (cartId && process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY) {
      if (hasUnsyncedCartItems) {
        setPaymentError(
          "Your cart item is not synced with the live backend cart yet. Remove it and re-add it from /shop before placing your order."
        )
        setIsPlacingOrder(false)
        return
      }
      if (!selectedPaymentMethod) {
        setPaymentError("Select a payment method before placing your order.")
        setIsPlacingOrder(false)
        return
      }
      if (selectedPaymentMethod.flow_type === "paypal_buttons") {
        setPaymentError(
          "Use the PayPal button above to approve your payment and complete your order."
        )
        setIsPlacingOrder(false)
        return
      }

      try {
        const prepared = await prepareCartAndPaymentSession({
          targetCartId: cartId,
          providerId: selectedPaymentMethod.provider_id,
          sessionData: {
            selected_method_id: selectedPaymentMethod.id,
            funding_source: selectedPaymentMethod.funding_source,
            store_in_vault: hasSubscription,
          },
        })

        if (selectedPaymentMethod.gateway === "razorpay") {
          const sessionData = (prepared.session.data ?? {}) as Record<
            string,
            unknown
          >
          const orderId = String(
            sessionData.order_id ?? sessionData.id ?? ""
          ).trim()
          const amountPaise = Number(
            sessionData.amount_paise ??
              Math.round(Number(prepared.cart.total ?? 0) * 100)
          )
          const currency = String(
            sessionData.currency_code ?? prepared.cart.currency_code ?? "INR"
          )
          const keyId = String(
            process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ?? sessionData.key_id ?? ""
          ).trim()

          if (!orderId || !keyId) {
            throw new Error(
              "Razorpay checkout session is missing order_id or public key_id."
            )
          }

          const preferredMethod =
            selectedPaymentMethod.id === "razorpay_upi"
              ? "upi"
              : selectedPaymentMethod.id === "razorpay_netbanking"
                ? "netbanking"
                : "card"

          const razorpayResponse = await openRazorpayCheckout({
            keyId,
            orderId,
            amountPaise,
            currency,
            description: hasSubscription
              ? "Halden Health Subscription"
              : "Halden Health Order",
            prefill: {
              name: fullName.trim(),
              email: email.trim(),
              contact: phone.trim(),
            },
            preferredMethod,
          })

          await medusa.store.payment.updatePaymentSession(
            prepared.paymentCollection.id,
            prepared.session.id,
            {
              client_data: {
                razorpay_order_id: razorpayResponse.razorpay_order_id,
                razorpay_payment_id: razorpayResponse.razorpay_payment_id,
                razorpay_signature: razorpayResponse.razorpay_signature,
              },
            }
          )
        } else if (selectedPaymentMethod.gateway === "stripe") {
          const sessionData = (prepared.session.data ?? {}) as Record<
            string,
            unknown
          >
          const clientSecret = String(sessionData.client_secret ?? "").trim()
          if (!clientSecret) {
            throw new Error(
              "Stripe did not return a payment client_secret. Verify STRIPE_API_KEY on the backend."
            )
          }
          setStripeClientSecret(clientSecret)
          setPaymentError(null)
          setIsPlacingOrder(false)
          return
        }

        const completed = await medusa.store.cart.complete(
          cartId,
          {},
          buildCustomerAuthHeaders()
        )
        if (completed.type === "order" && completed.order) {
          resolvedOrderId = completed.order.id
          resolvedDisplayId = completed.order.display_id
            ? `HL-${completed.order.display_id}`
            : completed.order.id.toUpperCase()
          finalizeOrderConfirmation({
            orderId: resolvedOrderId,
            displayId: resolvedDisplayId,
            firstName: prepared.firstName,
            orderTotal: Number(completed.order.total ?? displayTotal),
          })
          return
        }

        setPaymentError(
          (completed.type === "cart" ? completed.error?.message : undefined) ||
            "Order could not be completed. Please review your delivery and payment details."
        )
        setIsPlacingOrder(false)
        return
      } catch (err) {
        setPaymentError(
          extractCheckoutErrorMessage(
            err,
            "Unable to place your order right now. Your cart has been preserved."
          )
        )
        setIsPlacingOrder(false)
        return
      }
    }

    finalizeOrderConfirmation({
      orderId: resolvedOrderId,
      displayId: resolvedDisplayId,
      firstName,
      orderTotal: finalTotalUsd,
    })
  }

  /**
   * Applies the checkout promo code input (`WELCOME10`).
   */
  const handlePromoSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    applyPromoCode(promoInput)
  }

  /**
   * Renders the reusable Order Summary block used inside both the desktop sidebar and mobile accordion.
   */
  const renderOrderSummaryContent = () => (
    <div className="flex flex-col gap-[16px]">
      <div className="flex items-center justify-between text-black">
        <h2 className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] md:text-[24px] md:leading-[32px] md:tracking-[-0.24px]">
          Order summary
        </h2>
        <Link
          href="/cart"
          className="font-geistMono text-[12px] font-normal uppercase leading-[16px] underline underline-offset-4 hover:text-[#444] md:text-[16px] md:leading-[24px]"
        >
          EDIT CART
        </Link>
      </div>

      {items.length === 0 ? (
        <div className="border border-[#d6d6d6] bg-white p-[16px]">
          <p className="font-manrope text-[14px] text-[#666]">
            Your bag is empty.{" "}
            <Link href="/shop" className="font-bold text-black underline">
              Browse supplements
            </Link>
            .
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-[14px]">
          {items.map((item) => (
            <div key={item.id} className="flex items-center gap-[12px]">
              <div className="relative size-[64px] shrink-0 overflow-hidden bg-white">
                {item.thumbnail ? (
                  <img
                    src={item.thumbnail}
                    alt={item.title}
                    className="size-full object-cover"
                    loading="eager"
                  />
                ) : (
                  <span className="flex size-full items-center justify-center bg-[#e5e5e5] font-geistMono text-[10px] uppercase text-[#666]">
                    HALDEN
                  </span>
                )}
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-[2px]">
                <p className="truncate font-manrope text-[14px] font-bold leading-[20px] text-black md:text-[16px] md:leading-[24px]">
                  {item.title}
                </p>
                <p className="font-geistMono text-[12px] font-normal uppercase leading-[18px] text-[#666] md:text-[14px] md:leading-[20px]">
                  {item.purchaseType === "subscription"
                    ? `EVERY ${item.cadenceDays} DAYS · QTY ${item.quantity}`
                    : `ONE-TIME · QTY ${item.quantity}`}
                </p>
              </div>
              <p className="shrink-0 font-manrope text-[14px] font-bold leading-[20px] text-black md:text-[16px] md:leading-[24px]">
                {formatMoney(resolveOrderLineTotal(item), displayCurrency)}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Promo code form */}
      <form
        onSubmit={handlePromoSubmit}
        className="flex flex-col gap-[6px] pt-[8px]"
      >
        <div className="flex items-stretch gap-[8px]">
          <input
            type="text"
            aria-label="Promo code"
            value={promoInput}
            onChange={(e) => setPromoInput(e.target.value)}
            placeholder="Promo code"
            className="min-w-0 flex-1 border border-[#666] bg-white px-[14px] py-[12px] font-manrope text-[14px] text-black placeholder:text-[#666] focus:border-black focus:outline-none md:text-[16px]"
          />
          <button
            type="submit"
            className="shrink-0 border border-[#d6d6d6] bg-white px-[20px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-black transition-colors hover:border-black"
          >
            Apply
          </button>
        </div>
        {promoFeedback.type !== "idle" ? (
          <div className="flex items-center justify-between gap-[8px]">
            <p
              className={cn(
                "font-manrope text-[12px]",
                promoFeedback.type === "success"
                  ? "text-[#008343]"
                  : "text-[#ff5247]"
              )}
            >
              {promoFeedback.message}
            </p>
            {promoCode ? (
              <button
                type="button"
                onClick={() => {
                  clearPromoCode()
                  setPromoInput("")
                }}
                className="font-geistMono text-[11px] uppercase text-[#666] underline"
              >
                Remove
              </button>
            ) : null}
          </div>
        ) : null}
      </form>

      {hasUnsyncedCartItems ? (
        <div
          role="alert"
          className="border border-amber-300 bg-amber-50 p-[12px] font-manrope text-[13px] text-amber-900"
        >
          Your saved item is not synced with the live backend cart yet (Subtotal is{" "}
          {formatMoney(0, displayCurrency)}). Remove it in{" "}
          <Link href="/cart" className="font-bold underline">
            Edit Cart
          </Link>{" "}
          and re-add it from{" "}
          <Link href="/shop" className="font-bold underline">
            Shop
          </Link>
          .
        </div>
      ) : null}

      {/* Price breakdown */}
      <div className="flex flex-col border-t border-[#d6d6d6] pt-[8px]">
        <div className="flex items-center justify-between py-[8px] font-manrope text-[14px] text-black md:text-[16px]">
          <span>Subtotal</span>
          <span className="font-bold">
            {formatMoney(displaySubtotal, displayCurrency)}
          </span>
        </div>
        <div className="flex items-center justify-between py-[8px] font-manrope text-[14px] text-[#008343] md:text-[16px]">
          <span>Discounts</span>
          <span className="font-bold">
            {displayDiscount > 0
              ? `−${formatMoney(displayDiscount, displayCurrency)}`
              : formatMoney(0, displayCurrency)}
          </span>
        </div>
        <div className="flex items-center justify-between py-[8px] font-manrope text-[14px] text-black md:text-[16px]">
          <span>Shipping</span>
          <span className="font-bold">
            {displayShipping === 0
              ? "Free"
              : formatMoney(displayShipping, displayCurrency)}
          </span>
        </div>
        <div className="flex items-center justify-between py-[8px] font-manrope text-[14px] text-black md:text-[16px]">
          <span>Tax</span>
          <span className="font-bold">
            {formatMoney(displayTax, displayCurrency)}
          </span>
        </div>
        <div className="flex items-center justify-between border-t border-black pb-[8px] pt-[16px] font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black md:text-[24px] md:leading-[32px] md:tracking-[-0.24px]">
          <span>Total</span>
          <span>{formatMoney(displayTotal, displayCurrency)}</span>
        </div>
      </div>

      {/* Subscription consent */}
      <label className="flex cursor-pointer items-start gap-[12px]">
        <input
          type="checkbox"
          checked={consentAccepted}
          onChange={(e) => setConsentAccepted(e.target.checked)}
          className="sr-only"
        />
        <span
          aria-hidden="true"
          className={cn(
            "mt-[2px] flex size-[20px] shrink-0 items-center justify-center border border-black font-geistMono text-[14px]",
            consentAccepted ? "bg-black text-white" : "bg-white text-transparent"
          )}
        >
          ✓
        </span>
        <span className="font-manrope text-[14px] font-normal leading-[20px] text-black md:text-[16px] md:leading-[24px]">
          Save this payment method to renew my subscription. I can change or
          remove it anytime.
        </span>
      </label>

      {paymentError ? (
        <p role="alert" className="font-manrope text-[14px] text-[#ff5247]">
          {paymentError}
        </p>
      ) : null}

      <button
        type="button"
        disabled={isPlacingOrder || items.length === 0}
        onClick={() => void handlePlaceOrder()}
        className="inline-flex w-full items-center justify-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#1a1a1a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span>
          {isPlacingOrder
            ? "Placing order..."
            : `Place order · ${formatMoney(displayTotal, displayCurrency)}`}
        </span>
        <img
          src="/images/icons/arrow-white.svg"
          alt=""
          aria-hidden="true"
          className="size-[18px]"
          loading="eager"
        />
      </button>
    </div>
  )

  return (
    <div className="mx-auto min-h-screen w-full max-w-[1440px] bg-white">
      {/* Focused Secure Checkout Top Bar */}
      <header className="flex items-center justify-between border-b border-[#d6d6d6] px-[16px] py-[16px] md:px-[32px] md:py-[20px] xl:px-[60px]">
        <p className="inline-flex items-center gap-[8px] font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black md:text-[16px] md:leading-[24px]">
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            className="size-[14px] shrink-0 fill-none stroke-current"
            strokeWidth="1.5"
          >
            <rect x="3" y="7" width="10" height="7" rx="1" />
            <path d="M5 7V5a3 3 0 0 1 6 0v2" />
          </svg>
          <span>SECURE CHECKOUT</span>
        </p>

        <Link
          href="/cart"
          className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus md:text-[16px] md:leading-[24px]"
        >
          ← BACK TO CART
        </Link>
      </header>

      {/* Mobile & Tablet Collapsible Summary Bar */}
      <div className="border-b border-[#d6d6d6] bg-[#f5f5f5] xl:hidden">
        <button
          type="button"
          onClick={() => setMobileSummaryOpen((prev) => !prev)}
          aria-expanded={mobileSummaryOpen}
          className="flex w-full items-center justify-between px-[16px] py-[16px] md:px-[32px]"
        >
          <span className="font-geistMono text-[12px] font-normal uppercase leading-[16px] text-black md:text-[16px] md:leading-[24px]">
            {`${mobileSummaryOpen ? "HIDE" : "SHOW"} ORDER SUMMARY · ${totals.itemCount} ${totals.itemCount === 1 ? "ITEM" : "ITEMS"} ${mobileSummaryOpen ? "▴" : "▾"}`}
          </span>
          <span className="font-manrope text-[14px] font-bold leading-[20px] text-black md:text-[16px] md:leading-[24px]">
            {formatMoney(displayTotal, displayCurrency)}
          </span>
        </button>

        {mobileSummaryOpen ? (
          <div className="border-t border-[#d6d6d6] px-[16px] py-[20px] md:px-[32px]">
            {renderOrderSummaryContent()}
          </div>
        ) : null}
      </div>

      {/* Main Two-Column Checkout Body */}
      <div className="flex flex-col xl:flex-row xl:items-stretch">
        {/* Left Steps Column */}
        <div className="flex min-w-0 flex-1 flex-col px-[16px] pb-[40px] pt-[24px] md:px-[32px] md:pt-[32px] xl:pb-[64px] xl:pl-[60px] xl:pr-[56px] xl:pt-[48px]">
          {/* Step 01 · Contact and account */}
          <section
            aria-label="Contact and account"
            className="border-b border-[#d6d6d6] py-[20px]"
          >
            {isEditingContact || activeStep === 1 ? (
              <div className="flex flex-col gap-[16px]">
                <div className="flex items-center justify-between gap-[16px]">
                  <div className="flex items-center gap-[16px]">
                    <span className="font-geistMono text-[12px] uppercase text-black md:text-[16px]">
                      01
                    </span>
                    <h2 className="font-manrope text-[24px] font-semibold leading-[32px] text-black md:text-[32px] md:leading-[40px]">
                      Contact and account
                    </h2>
                  </div>
                </div>
                <div className="flex flex-col gap-[8px]">
                  <label
                    htmlFor="checkout-email-input"
                    className="font-geistMono text-[14px] font-medium uppercase text-black md:text-[16px]"
                  >
                    EMAIL ADDRESS
                  </label>
                  <input
                    id="checkout-email-input"
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value)
                      setContactError(null)
                    }}
                    placeholder="you@example.com"
                    className="w-full border border-[#666] px-[16px] py-[14px] font-manrope text-[16px] text-black focus:border-2 focus:border-black focus:outline-none"
                  />
                  {contactError ? (
                    <p
                      role="alert"
                      className="font-manrope text-[14px] text-[#ff5247]"
                    >
                      {contactError}
                    </p>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-[12px]">
                  <button
                    type="button"
                    onClick={handleSaveContact}
                    className="border border-black bg-black px-[20px] py-[10px] font-manrope text-[14px] font-bold text-white"
                  >
                    Continue to delivery
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSendMagicLink()}
                    className="border border-[#d6d6d6] bg-white px-[16px] py-[10px] font-manrope text-[14px] font-bold text-black hover:border-black"
                  >
                    Send magic sign-in link
                  </button>
                </div>
                {magicLinkStatus ? (
                  <p className="font-manrope text-[14px] text-[#008343]">
                    {magicLinkStatus}
                  </p>
                ) : null}
              </div>
            ) : (
              <div className="flex items-center gap-[16px]">
                <span className="font-geistMono text-[12px] font-normal uppercase text-[#666] md:text-[16px]">
                  01
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-[4px]">
                  <h2 className="font-manrope text-[20px] font-semibold leading-[28px] tracking-[-0.2px] text-black md:text-[24px] md:leading-[32px] md:tracking-[-0.24px]">
                    Contact and account
                  </h2>
                  <p className="font-manrope text-[14px] font-normal leading-[20px] text-[#666] md:text-[16px] md:leading-[24px]">
                    {isSignedInCustomer ? (
                      <>
                        {`Signed in as ${email} · `}
                        <button
                          type="button"
                          onClick={() => void handleSwitchAccount()}
                          className="underline underline-offset-4 hover:text-black"
                        >
                          Not you?
                        </button>
                      </>
                    ) : (
                      `Guest checkout · ${email}`
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsEditingContact(true)
                    setActiveStep(1)
                  }}
                  className="font-geistMono text-[12px] font-normal uppercase text-black underline-offset-4 hover:underline md:text-[16px]"
                >
                  EDIT
                </button>
              </div>
            )}
          </section>

          {/* Step 02 · Delivery */}
          <section
            aria-label="Delivery"
            className="border-b border-[#d6d6d6] pb-[32px] pt-[28px]"
          >
            {activeStep !== 2 ? (
              <div className="flex items-center gap-[16px]">
                <span className="font-geistMono text-[12px] uppercase text-[#666] md:text-[16px]">
                  02
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-[4px]">
                  <h2 className="font-manrope text-[20px] font-semibold leading-[28px] text-black md:text-[24px] md:leading-[32px]">
                    Delivery
                  </h2>
                  <p className="font-manrope text-[14px] text-[#666] md:text-[16px]">
                    {addressLine1 || addressSearch
                      ? `${fullName} · ${addressLine1 || addressSearch}, ${city} ${postcode}`
                      : "Enter your shipping address"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveStep(2)}
                  className="font-geistMono text-[12px] uppercase text-black underline-offset-4 hover:underline md:text-[16px]"
                >
                  EDIT
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-[20px]">
                <div className="flex items-center gap-[16px]">
                  <span className="font-geistMono text-[12px] uppercase text-black md:text-[16px]">
                    02
                  </span>
                  <h1 className="font-manrope text-[32px] font-bold leading-[36px] tracking-[-0.48px] text-black md:text-[42px] md:leading-[50px] md:tracking-[-0.64px]">
                    Delivery
                  </h1>
                </div>

                {/* FULL NAME */}
                <div className="flex flex-col gap-[8px]">
                  <label
                    htmlFor="checkout-full-name"
                    className="font-geistMono text-[14px] font-medium uppercase leading-[20px] text-black md:text-[16px] md:leading-[24px]"
                  >
                    FULL NAME
                  </label>
                  <input
                    id="checkout-full-name"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full border border-[#666] px-[16px] py-[14px] font-manrope text-[14px] text-black placeholder:text-[#666] focus:border-2 focus:border-black focus:outline-none md:text-[16px]"
                  />
                </div>

                {/* ADDRESS + Places Autocomplete */}
                <div className="relative flex flex-col gap-[8px]">
                  <label
                    htmlFor="checkout-address-search"
                    className="font-geistMono text-[14px] font-medium uppercase leading-[20px] text-black md:text-[16px] md:leading-[24px]"
                  >
                    ADDRESS
                  </label>
                  <input
                    id="checkout-address-search"
                    type="text"
                    value={addressSearch}
                    onChange={(e) => void handleAddressQueryChange(e.target.value)}
                    placeholder="Start typing your address"
                    autoComplete="street-address"
                    className="w-full border-2 border-black px-[16px] py-[14px] font-manrope text-[14px] text-black placeholder:text-[#666] focus:outline-none md:text-[16px]"
                  />

                  {predictions.length > 0 ? (
                    <div
                      role="listbox"
                      aria-label="Address suggestions"
                      className="border border-black bg-white"
                    >
                      {predictions.map((prediction) => (
                        <button
                          key={prediction.place_id}
                          type="button"
                          onClick={() => handleSelectPrediction(prediction)}
                          className="flex w-full flex-col border-b border-[#efefef] px-[16px] py-[10px] text-left last:border-b-0 hover:bg-[#f5f5f5]"
                        >
                          <span className="font-manrope text-[14px] font-bold text-black">
                            {prediction.main_text}
                          </span>
                          <span className="font-manrope text-[12px] text-[#666]">
                            {prediction.secondary_text}
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => setManualAddressOpen((prev) => !prev)}
                    className="w-fit font-geistMono text-[12px] font-normal uppercase leading-[18px] text-[#666] underline-offset-4 hover:text-black hover:underline md:text-[16px] md:leading-[24px]"
                  >
                    ENTER ADDRESS MANUALLY
                  </button>

                  {manualAddressOpen ? (
                    <input
                      type="text"
                      aria-label="Street address line 1"
                      value={addressLine1}
                      onChange={(e) => {
                        setAddressLine1(e.target.value)
                        setAddressSearch(e.target.value)
                      }}
                      placeholder="Street number and name"
                      className="w-full border border-[#666] px-[16px] py-[14px] font-manrope text-[14px] text-black md:text-[16px]"
                    />
                  ) : null}
                </div>

                {/* APARTMENT, SUITE */}
                <div className="flex flex-col gap-[8px]">
                  <label
                    htmlFor="checkout-address-line2"
                    className="font-geistMono text-[14px] font-medium uppercase leading-[20px] text-black md:text-[16px] md:leading-[24px]"
                  >
                    APARTMENT, SUITE (OPTIONAL)
                  </label>
                  <input
                    id="checkout-address-line2"
                    type="text"
                    value={addressLine2}
                    onChange={(e) => setAddressLine2(e.target.value)}
                    className="w-full border border-[#666] px-[16px] py-[14px] font-manrope text-[14px] text-black focus:border-2 focus:border-black focus:outline-none md:text-[16px]"
                  />
                </div>

                {/* CITY, STATE, POSTCODE */}
                <div className="grid grid-cols-1 gap-[16px] md:grid-cols-3">
                  <div className="flex flex-col gap-[8px]">
                    <label
                      htmlFor="checkout-city"
                      className="font-geistMono text-[14px] font-medium uppercase text-black md:text-[16px]"
                    >
                      CITY
                    </label>
                    <input
                      id="checkout-city"
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="City"
                      className="w-full border border-[#666] px-[16px] py-[14px] font-manrope text-[14px] text-black placeholder:text-[#666] focus:border-2 focus:border-black focus:outline-none md:text-[16px]"
                    />
                  </div>
                  <div className="flex flex-col gap-[8px]">
                    <label
                      htmlFor="checkout-state"
                      className="font-geistMono text-[14px] font-medium uppercase text-black md:text-[16px]"
                    >
                      STATE OR COUNTY
                    </label>
                    <input
                      id="checkout-state"
                      type="text"
                      value={stateProvince}
                      onChange={(e) => setStateProvince(e.target.value)}
                      placeholder="State or county"
                      className="w-full border border-[#666] px-[16px] py-[14px] font-manrope text-[14px] text-black placeholder:text-[#666] focus:border-2 focus:border-black focus:outline-none md:text-[16px]"
                    />
                  </div>
                  <div className="flex flex-col gap-[8px]">
                    <label
                      htmlFor="checkout-postcode"
                      className="font-geistMono text-[14px] font-medium uppercase text-black md:text-[16px]"
                    >
                      POSTCODE
                    </label>
                    <input
                      id="checkout-postcode"
                      type="text"
                      value={postcode}
                      onChange={(e) => setPostcode(e.target.value)}
                      placeholder="Postcode"
                      className="w-full border border-[#666] px-[16px] py-[14px] font-manrope text-[14px] text-black placeholder:text-[#666] focus:border-2 focus:border-black focus:outline-none md:text-[16px]"
                    />
                  </div>
                </div>

                {/* COUNTRY & PHONE */}
                <div className="grid grid-cols-1 gap-[16px] md:grid-cols-2">
                  <div className="flex flex-col gap-[8px]">
                    <label
                      htmlFor="checkout-country"
                      className="font-geistMono text-[14px] font-medium uppercase text-black md:text-[16px]"
                    >
                      COUNTRY
                    </label>
                    <select
                      id="checkout-country"
                      value={countryCode}
                      onChange={(e) => setCountryCode(e.target.value)}
                      className="w-full border border-[#666] bg-white px-[16px] py-[14px] font-manrope text-[14px] text-black focus:border-2 focus:border-black focus:outline-none md:text-[16px]"
                    >
                      {COUNTRY_OPTIONS.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-col gap-[8px]">
                    <label
                      htmlFor="checkout-phone"
                      className="font-geistMono text-[14px] font-medium uppercase text-black md:text-[16px]"
                    >
                      PHONE
                    </label>
                    <input
                      id="checkout-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="Phone number"
                      className="w-full border border-[#666] px-[16px] py-[14px] font-manrope text-[14px] text-black placeholder:text-[#666] focus:border-2 focus:border-black focus:outline-none md:text-[16px]"
                    />
                  </div>
                </div>

                {/* SHIPPING METHOD */}
                <div className="flex flex-col gap-[8px]">
                  <p className="font-geistMono text-[14px] font-medium uppercase text-black md:text-[16px]">
                    SHIPPING METHOD
                  </p>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={shippingMethod === "ground"}
                    onClick={() => setShippingMethod("ground")}
                    className={cn(
                      "flex w-full items-center gap-[12px] p-[16px] text-left",
                      shippingMethod === "ground"
                        ? "border-2 border-black"
                        : "border border-[#d6d6d6]"
                    )}
                  >
                    <img
                      src={
                        shippingMethod === "ground"
                          ? "/images/icons/radio-selected.svg"
                          : "/images/icons/radio-unselected.svg"
                      }
                      alt=""
                      aria-hidden="true"
                      className="size-[18px] shrink-0"
                      loading="eager"
                    />
                    <span className="flex flex-1 flex-col gap-[2px]">
                      <span className="font-manrope text-[14px] font-bold text-black md:text-[16px]">
                        USPS Ground
                      </span>
                      <span className="font-manrope text-[14px] font-normal text-[#666] md:text-[16px]">
                        3–5 business days
                      </span>
                    </span>
                    <span className="font-manrope text-[14px] font-bold text-black md:text-[16px]">
                      Free
                    </span>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={shippingMethod === "two_day"}
                    onClick={() => setShippingMethod("two_day")}
                    className={cn(
                      "flex w-full items-center gap-[12px] p-[16px] text-left",
                      shippingMethod === "two_day"
                        ? "border-2 border-black"
                        : "border border-[#d6d6d6]"
                    )}
                  >
                    <img
                      src={
                        shippingMethod === "two_day"
                          ? "/images/icons/radio-selected.svg"
                          : "/images/icons/radio-unselected.svg"
                      }
                      alt=""
                      aria-hidden="true"
                      className="size-[18px] shrink-0"
                      loading="eager"
                    />
                    <span className="flex flex-1 flex-col gap-[2px]">
                      <span className="font-manrope text-[14px] font-bold text-black md:text-[16px]">
                        UPS 2-Day
                      </span>
                      <span className="font-manrope text-[14px] font-normal text-[#666] md:text-[16px]">
                        2 business days
                      </span>
                    </span>
                    <span className="font-manrope text-[14px] font-bold text-black md:text-[16px]">
                      $9.00
                    </span>
                  </button>
                </div>

                <p className="font-geistMono text-[12px] font-normal uppercase text-[#666] md:text-[16px]">
                  SHIPS IN PLAIN PACKAGING.
                </p>

                {deliveryError ? (
                  <p
                    role="alert"
                    className="font-manrope text-[14px] text-[#ff5247]"
                  >
                    {deliveryError}
                  </p>
                ) : null}

                <button
                  type="button"
                  disabled={isValidatingDelivery}
                  onClick={() => void handleContinueToPayment()}
                  className="inline-flex w-fit items-center justify-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#1a1a1a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-focus disabled:opacity-60"
                >
                  <span>
                    {isValidatingDelivery
                      ? "Validating address..."
                      : "Continue to payment"}
                  </span>
                  <img
                    src="/images/icons/arrow-white.svg"
                    alt=""
                    aria-hidden="true"
                    className="size-[18px]"
                    loading="eager"
                  />
                </button>
              </div>
            )}
          </section>

          {/* Step 03 · Payment */}
          <section
            aria-label="Payment"
            className="border-b border-[#d6d6d6] py-[20px]"
          >
            {activeStep === 3 ? (
              <div className="flex flex-col gap-[20px] pt-[8px]">
                <div className="flex items-center gap-[16px]">
                  <span className="font-geistMono text-[12px] uppercase text-black md:text-[16px]">
                    03
                  </span>
                  <h2 className="font-manrope text-[24px] font-bold leading-[32px] text-black md:text-[32px] md:leading-[40px]">
                    Payment
                  </h2>
                </div>

                {cartId ? (
                  <PaymentMethodPicker
                    key={`${cartId}-${activeRegionId ?? "default"}`}
                    cartId={cartId}
                    backendUrl={getClientApiBaseUrl()}
                    selectedMethodId={selectedPaymentMethod?.id}
                    consentAccepted={consentAccepted}
                    onConsentChange={setConsentAccepted}
                    onSelectMethod={(method) => {
                      setSelectedPaymentMethod(method)
                      setStripeClientSecret(null)
                    }}
                    paymentError={paymentError}
                    onClearError={() => setPaymentError(null)}
                    onCreatePayPalOrder={async (method) => {
                      const prepared = await prepareCartAndPaymentSession({
                        targetCartId: cartId,
                        providerId: method.provider_id,
                        sessionData: {
                          funding_source: method.funding_source,
                          store_in_vault: hasSubscription,
                        },
                      })
                      const orderId = String(
                        (prepared.session.data as Record<string, unknown> | undefined)
                          ?.order_id ??
                          (prepared.session.data as Record<string, unknown> | undefined)
                            ?.id ??
                          ""
                      ).trim()
                      if (!orderId) {
                        throw new Error("PayPal did not return an order ID.")
                      }
                      return orderId
                    }}
                    onApprovePayPalOrder={async () => {
                      setIsPlacingOrder(true)
                      setPaymentError(null)
                      try {
                        const completed = await medusa.store.cart.complete(
          cartId,
          {},
          buildCustomerAuthHeaders()
        )
                        if (completed.type === "order" && completed.order) {
                          const firstName =
                            fullName.trim().split(/\s+/)[0] || "there"
                          finalizeOrderConfirmation({
                            orderId: completed.order.id,
                            displayId: completed.order.display_id
                              ? `HL-${completed.order.display_id}`
                              : completed.order.id.toUpperCase(),
                            firstName,
                            orderTotal: Number(
                              completed.order.total ?? displayTotal
                            ),
                          })
                          return
                        }
                        setPaymentError(
                          (completed.type === "cart"
                            ? completed.error?.message
                            : undefined) ||
                            "PayPal payment was approved, but the order could not be completed."
                        )
                      } catch (err) {
                        setPaymentError(
                          extractCheckoutErrorMessage(
                            err,
                            "Unable to finalize your PayPal order."
                          )
                        )
                      } finally {
                        setIsPlacingOrder(false)
                      }
                    }}
                  />
                ) : null}

                {cartId &&
                stripeClientSecret &&
                selectedPaymentMethod?.gateway === "stripe" ? (
                  <LazyStripePaymentForm
                    clientSecret={stripeClientSecret}
                    amountLabel={formatMoney(displayTotal, displayCurrency)}
                    disabled={isPlacingOrder}
                    onError={(message) => setPaymentError(message)}
                    onConfirmed={async () => {
                      setIsPlacingOrder(true)
                      setPaymentError(null)
                      try {
                        const completed = await medusa.store.cart.complete(
          cartId,
          {},
          buildCustomerAuthHeaders()
        )
                        if (completed.type === "order" && completed.order) {
                          const firstName =
                            fullName.trim().split(/\s+/)[0] || "there"
                          finalizeOrderConfirmation({
                            orderId: completed.order.id,
                            displayId: completed.order.display_id
                              ? `HL-${completed.order.display_id}`
                              : completed.order.id.toUpperCase(),
                            firstName,
                            orderTotal: Number(
                              completed.order.total ?? displayTotal
                            ),
                          })
                          return
                        }
                        setPaymentError(
                          (completed.type === "cart"
                            ? completed.error?.message
                            : undefined) ||
                            "Stripe payment succeeded, but the order could not be completed."
                        )
                      } catch (err) {
                        setPaymentError(
                          extractCheckoutErrorMessage(
                            err,
                            "Unable to finalize your Stripe order."
                          )
                        )
                      } finally {
                        setIsPlacingOrder(false)
                      }
                    }}
                  />
                ) : null}

                {!cartId ? (
                  <div className="border border-[#d6d6d6] bg-[#f8f8f8] p-[16px]">
                    <p className="font-manrope text-[14px] text-black">
                      Card / Express checkout ready (sandbox demo session).
                    </p>
                    {hasSubscription ? (
                      <p className="mt-[6px] font-geistMono text-[12px] uppercase text-[#666]">
                        KLARNA ISN’T AVAILABLE FOR SUBSCRIPTIONS
                      </p>
                    ) : null}
                  </div>
                ) : null}

                <button
                  type="button"
                  disabled={isPlacingOrder || items.length === 0}
                  onClick={() => void handlePlaceOrder()}
                  className="inline-flex w-full items-center justify-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#1a1a1a] disabled:opacity-50 xl:hidden"
                >
                  <span>
                    {isPlacingOrder
                      ? "Placing order..."
                      : `Place order · ${formatMoney(displayTotal, displayCurrency)}`}
                  </span>
                  <img
                    src="/images/icons/arrow-white.svg"
                    alt=""
                    aria-hidden="true"
                    className="size-[18px]"
                    loading="eager"
                  />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void handleContinueToPayment()}
                className="flex w-full flex-wrap items-center gap-[12px] text-left md:gap-[16px]"
              >
                <span className="font-geistMono text-[12px] uppercase text-[#666] md:text-[16px]">
                  03
                </span>
                <span className="flex-1 font-manrope text-[20px] font-semibold leading-[28px] text-[#666] md:text-[24px] md:leading-[32px]">
                  Payment
                </span>
                <span className="font-geistMono text-[12px] uppercase text-[#666] md:text-[14px]">
                  {hasSubscription
                    ? "KLARNA ISN’T AVAILABLE FOR SUBSCRIPTIONS"
                    : "CARD, WALLET OR PAY LATER"}
                </span>
              </button>
            )}
          </section>
        </div>

        {/* Desktop Order Summary Sidebar */}
        <aside
          aria-label="Order summary"
          className="hidden w-[460px] shrink-0 flex-col bg-[#f5f5f5] py-[48px] pl-[40px] pr-[60px] xl:flex"
        >
          {renderOrderSummaryContent()}
        </aside>
      </div>
    </div>
  )
}
