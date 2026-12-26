"use client"

import dynamic from "next/dynamic"
import { useCallback, useEffect, useRef, useState } from "react"
import { Badge, Button, Checkbox, Skeleton } from "@/components/ui"
import type { PayPalButtonsProps } from "./paypal-buttons"
import type {
  CartPaymentOptionsResponse,
  CheckoutPaymentMethodId,
  CheckoutPaymentOption,
} from "./types"

const LazyPayPalButtons = dynamic<PayPalButtonsProps>(
  () => import("./paypal-buttons").then((mod) => mod.PayPalButtons),
  { ssr: false }
)

export type PaymentMethodPickerProps = {
  cartId: string
  backendUrl?: string
  publishableKey?: string
  selectedMethodId?: CheckoutPaymentMethodId
  paymentError?: string | null
  consentAccepted?: boolean
  onConsentChange?: (accepted: boolean) => void
  onSelectMethod?: (method: CheckoutPaymentOption) => void
  onClearError?: () => void
  onCreatePayPalOrder?: (method: CheckoutPaymentOption) => Promise<string>
  onApprovePayPalOrder?: (
    method: CheckoutPaymentOption,
    data: { orderID: string }
  ) => Promise<void>
  paypalClientId?: string
  loadPayPalSdkScript?: PayPalButtonsProps["loadSdkScript"]
  fetchImpl?: typeof fetch
}

/**
 * Checkout payment step selector wired to `GET /store/carts/:id/payment-options`.
 * Displays region-filtered methods, hides non-renewal options with plain-language reasons
 * for subscription carts, lazily loads PayPalButtons only when chosen, and preserves cart
 * state on declined/failed payments so customers can switch methods immediately.
 */
export function PaymentMethodPicker({
  cartId,
  backendUrl = process.env.NEXT_PUBLIC_MEDUSA_BACKEND_URL ||
    "http://localhost:9000",
  publishableKey = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY,
  selectedMethodId,
  paymentError = null,
  consentAccepted = false,
  onConsentChange,
  onSelectMethod,
  onClearError,
  onCreatePayPalOrder,
  onApprovePayPalOrder,
  paypalClientId,
  loadPayPalSdkScript,
  fetchImpl = fetch,
}: PaymentMethodPickerProps) {
  const [options, setOptions] = useState<CartPaymentOptionsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [fetchError, setFetchError] = useState<string | null>(null)
  const [internalActiveId, setInternalActiveId] = useState<
    CheckoutPaymentMethodId | undefined
  >(selectedMethodId)
  const [sdkError, setSdkError] = useState<string | null>(null)
  const [dismissedErrorText, setDismissedErrorText] = useState<string | null>(
    null
  )

  const onSelectMethodRef = useRef(onSelectMethod)
  useEffect(() => {
    onSelectMethodRef.current = onSelectMethod
  }, [onSelectMethod])

  const fetchOptionsRequest = useCallback(async () => {
    const headers: Record<string, string> = {}
    if (publishableKey) {
      headers["x-publishable-api-key"] = publishableKey
    }
    const res = await fetchImpl(
      `${backendUrl.replace(/\/+$/, "")}/store/carts/${encodeURIComponent(
        cartId
      )}/payment-options`,
      {
        method: "GET",
        headers,
        credentials: "include",
        cache: "no-store",
      }
    )
    if (!res.ok) {
      throw new Error(`Payment options returned HTTP ${res.status}`)
    }
    return (await res.json()) as CartPaymentOptionsResponse
  }, [backendUrl, cartId, fetchImpl, publishableKey])

  useEffect(() => {
    let active = true
    void fetchOptionsRequest()
      .then((data) => {
        if (!active) {
          return
        }
        setFetchError(null)
        setOptions(data)
        const initial =
          data.methods.find((m) => m.id === selectedMethodId) ?? data.methods[0]
        if (initial) {
          setInternalActiveId(initial.id)
          onSelectMethodRef.current?.(initial)
        }
      })
      .catch((err) => {
        if (!active) {
          return
        }
        setFetchError(
          err instanceof Error ? err.message : "Failed to load payment methods."
        )
      })
      .finally(() => {
        if (active) {
          setLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [fetchOptionsRequest, selectedMethodId])

  /**
   * Retries fetching cart payment options when requested from the error alert button.
   */
  const handleRetryLoad = async () => {
    setLoading(true)
    setFetchError(null)
    try {
      const data = await fetchOptionsRequest()
      setOptions(data)
      const initial =
        data.methods.find((m) => m.id === (selectedMethodId ?? internalActiveId)) ??
        data.methods[0]
      if (initial) {
        setInternalActiveId(initial.id)
        onSelectMethod?.(initial)
      }
    } catch (err) {
      setFetchError(
        err instanceof Error ? err.message : "Failed to load payment methods."
      )
    } finally {
      setLoading(false)
    }
  }

  /**
   * Switches the active payment method cleanly while keeping the cart intact on error recovery.
   */
  const handleSelect = (method: CheckoutPaymentOption) => {
    setInternalActiveId(method.id)
    setSdkError(null)
    if (paymentError) {
      setDismissedErrorText(paymentError)
    }
    onClearError?.()
    onSelectMethod?.(method)
  }

  if (loading) {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Loading payment options">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
      </div>
    )
  }

  if (fetchError) {
    return (
      <div
        role="alert"
        className="space-y-3 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-900"
      >
        <p>{fetchError}</p>
        <Button type="button" variant="outline" size="sm" onClick={handleRetryLoad}>
          Retry loading payment methods
        </Button>
      </div>
    )
  }

  if (!options) {
    return null
  }

  const resolvedActiveId = selectedMethodId ?? internalActiveId
  const activeMethod = options.methods.find((m) => m.id === resolvedActiveId)
  const visibleExternalError =
    paymentError && paymentError !== dismissedErrorText ? paymentError : null
  const activeError = sdkError ?? visibleExternalError

  return (
    <section
      aria-label="Payment method"
      data-testid="payment-method-picker"
      className="space-y-4"
    >
      {activeError ? (
        <div
          role="alert"
          data-testid="payment-failure-recovery"
          className="space-y-2 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-900"
        >
          <p className="font-medium">Payment could not be completed</p>
          <p>{activeError}</p>
          <p className="text-xs text-red-800">
            Your cart and delivery schedule are still saved. Choose another
            payment method below or retry to complete your order.
          </p>
        </div>
      ) : null}

      <div className="space-y-2">
        {options.methods.map((method) => {
          const isSelected = method.id === activeMethod?.id
          return (
            <label
              key={method.id}
              className={`flex cursor-pointer items-start justify-between gap-3 rounded-md border p-4 transition-colors ${
                isSelected
                  ? "border-ink bg-surface"
                  : "border-border bg-canvas hover:border-ink-secondary"
              }`}
            >
              <div className="flex items-start gap-3">
                <input
                  type="radio"
                  name={`payment-method-${cartId}`}
                  value={method.id}
                  checked={isSelected}
                  onChange={() => handleSelect(method)}
                  className="mt-1"
                />
                <div>
                  <span className="block text-sm font-medium text-ink">
                    {method.label}
                  </span>
                  <span className="block text-xs text-ink-secondary">
                    {method.description}
                  </span>
                </div>
              </div>
              {options.has_subscription && method.supports_subscription ? (
                <Badge variant="accent">Auto-renews</Badge>
              ) : null}
            </label>
          )
        })}
      </div>

      {options.has_subscription &&
      activeMethod?.requires_consent &&
      activeMethod.consent_text ? (
        <Checkbox
          label={activeMethod.consent_text}
          checked={consentAccepted}
          onCheckedChange={(checked) => onConsentChange?.(checked === true)}
        />
      ) : null}

      {activeMethod?.flow_type === "paypal_buttons" ? (
        <LazyPayPalButtons
          cartId={cartId}
          currencyCode={options.currency_code}
          clientId={paypalClientId}
          fundingSource={activeMethod.funding_source}
          storeInVault={options.has_subscription}
          disabled={
            options.has_subscription &&
            activeMethod.requires_consent &&
            !consentAccepted
          }
          onCreateOrder={async () => {
            if (!onCreatePayPalOrder) {
              throw new Error("PayPal order session handler is not connected.")
            }
            return await onCreatePayPalOrder(activeMethod)
          }}
          onApproveOrder={async (data) => {
            if (onApprovePayPalOrder) {
              await onApprovePayPalOrder(activeMethod, data)
            }
          }}
          onError={(msg) => setSdkError(msg)}
          loadSdkScript={loadPayPalSdkScript}
        />
      ) : null}

      {options.hidden_methods.length > 0 ? (
        <div
          data-testid="hidden-payment-methods"
          className="space-y-1.5 rounded-md border border-border bg-subtle p-3 text-xs text-ink-secondary"
        >
          <p className="font-medium text-ink">
            Unavailable for subscription orders:
          </p>
          <ul className="space-y-1">
            {options.hidden_methods.map((hidden) => (
              <li key={hidden.id}>
                <span className="font-medium text-ink">{hidden.label}:</span>{" "}
                {hidden.hidden_reason}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  )
}
