"use client"

import { useEffect, useId, useRef, useState } from "react"
import { Button } from "@/components/ui"

export type PayPalSdkNamespace = {
  Buttons?: (config: {
    fundingSource?: string
    createOrder: () => Promise<string>
    onApprove: (data: { orderID: string }) => Promise<void>
    onError?: (err: unknown) => void
  }) => {
    render: (selector: string) => Promise<void>
    close?: () => void
  }
}

export type PayPalButtonsProps = {
  cartId: string
  currencyCode: string
  clientId?: string
  fundingSource?: "paypal" | "paylater" | string
  storeInVault?: boolean
  disabled?: boolean
  onCreateOrder: () => Promise<string>
  onApproveOrder: (data: { orderID: string }) => Promise<void>
  onError?: (message: string) => void
  loadSdkScript?: (src: string) => Promise<PayPalSdkNamespace | undefined>
}

/**
 * Builds the PayPal JS SDK script URL configured for Orders v2, optional Vaulting,
 * and optional PayPal Pay Later funding.
 */
export function buildPayPalSdkScriptUrl(params: {
  clientId: string
  currencyCode: string
  storeInVault?: boolean
  fundingSource?: string
}): string {
  const qs = new URLSearchParams({
    "client-id": params.clientId,
    currency: params.currencyCode.toUpperCase(),
    intent: "capture",
  })
  if (params.storeInVault) {
    qs.set("vault", "true")
  }
  if (params.fundingSource === "paylater") {
    qs.set("enable-funding", "paylater")
  }
  return `https://www.paypal.com/sdk/js?${qs.toString()}`
}

/**
 * Default browser script injector that loads the PayPal SDK strictly when mounted on
 * the checkout payment step and resolves cleanly from `window.paypal`.
 */
async function defaultLoadPayPalScript(
  src: string
): Promise<PayPalSdkNamespace | undefined> {
  if (typeof window === "undefined") {
    return undefined
  }
  const win = window as Window & { paypal?: PayPalSdkNamespace }
  if (win.paypal?.Buttons) {
    return win.paypal
  }

  const existing = document.querySelector<HTMLScriptElement>(
    `script[src="${src}"]`
  )
  if (existing) {
    await new Promise<void>((resolve, reject) => {
      if (win.paypal?.Buttons) {
        resolve()
        return
      }
      existing.addEventListener("load", () => resolve(), { once: true })
      existing.addEventListener(
        "error",
        () => reject(new Error("Failed to load PayPal Checkout script.")),
        { once: true }
      )
    })
  } else {
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement("script")
      script.src = src
      script.async = true
      script.onload = () => resolve()
      script.onerror = () =>
        reject(new Error("Failed to load PayPal Checkout script."))
      document.body.appendChild(script)
    })
  }

  return win.paypal
}

/**
 * Storefront PayPalButtons component that loads the PayPal JS SDK strictly on the
 * checkout payment step (supporting one-time PayPal, Pay Later, and Vault consent).
 */
export function PayPalButtons({
  currencyCode,
  clientId = process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID || "sb",
  fundingSource = "paypal",
  storeInVault = false,
  disabled = false,
  onCreateOrder,
  onApproveOrder,
  onError,
  loadSdkScript = defaultLoadPayPalScript,
}: PayPalButtonsProps) {
  const containerId = useId().replace(/:/g, "_")
  const [sdkReady, setSdkReady] = useState(false)
  const [buttonsMounted, setButtonsMounted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [sdkError, setSdkError] = useState<string | null>(null)

  const onCreateOrderRef = useRef(onCreateOrder)
  const onApproveOrderRef = useRef(onApproveOrder)
  const onErrorRef = useRef(onError)

  useEffect(() => {
    onCreateOrderRef.current = onCreateOrder
    onApproveOrderRef.current = onApproveOrder
    onErrorRef.current = onError
  }, [onApproveOrder, onCreateOrder, onError])

  useEffect(() => {
    let active = true
    let renderedInstance: { close?: () => void } | null = null
    const containerSelector = `#paypal-buttons-${containerId}`
    const containerEl =
      typeof document !== "undefined"
        ? document.querySelector(containerSelector)
        : null
    if (containerEl) {
      containerEl.innerHTML = ""
    }

    const src = buildPayPalSdkScriptUrl({
      clientId,
      currencyCode,
      storeInVault,
      fundingSource,
    })

    void loadSdkScript(src)
      .then((paypal) => {
        if (!active) {
          return
        }
        setSdkError(null)
        if (paypal?.Buttons) {
          const currentContainer = document.querySelector(containerSelector)
          if (currentContainer) {
            currentContainer.innerHTML = ""
          }
          const instance = paypal.Buttons({
            ...(fundingSource === "paylater"
              ? { fundingSource: "paylater" }
              : {}),
            createOrder: () => onCreateOrderRef.current(),
            onApprove: (data) => onApproveOrderRef.current(data),
            onError: (err) => {
              const msg =
                err instanceof Error
                  ? err.message
                  : "PayPal authorization was cancelled or declined."
              setSdkError(msg)
              onErrorRef.current?.(msg)
            },
          })
          renderedInstance = instance
          void instance.render(containerSelector)
          setButtonsMounted(true)
          setSdkReady(true)
        } else {
          setButtonsMounted(false)
          setSdkReady(true)
        }
      })
      .catch((err) => {
        if (!active) {
          return
        }
        const msg =
          err instanceof Error ? err.message : "Unable to initialize PayPal."
        setSdkError(msg)
        onErrorRef.current?.(msg)
      })

    return () => {
      active = false
      try {
        renderedInstance?.close?.()
      } catch {
        // Ignore teardown errors when PayPal iframe unmounts during route switch
      }
      const cleanupContainer =
        typeof document !== "undefined"
          ? document.querySelector(containerSelector)
          : null
      if (cleanupContainer) {
        cleanupContainer.innerHTML = ""
      }
    }
  }, [clientId, containerId, currencyCode, fundingSource, loadSdkScript, storeInVault])

  /**
   * Handles accessible fallback approval click when running without external sandbox UI frames.
   */
  const handleFallbackClick = async () => {
    setSubmitting(true)
    setSdkError(null)
    try {
      const orderID = await onCreateOrder()
      await onApproveOrder({ orderID })
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "PayPal payment did not complete."
      setSdkError(msg)
      onError?.(msg)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      data-testid="paypal-buttons-step"
      className="space-y-3 rounded-md border border-border bg-subtle p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-ink">
          {fundingSource === "paylater"
            ? "PayPal Pay Later"
            : storeInVault
              ? "PayPal (Vaulted for Renewals)"
              : "PayPal Express Checkout"}
        </p>
        <span className="font-mono text-xs text-ink-secondary">
          {currencyCode.toUpperCase()}
        </span>
      </div>

      {storeInVault ? (
        <p className="text-xs text-ink-secondary">
          Your PayPal account will be securely vaulted so future subscription boxes
          renew automatically until you skip, pause, or cancel.
        </p>
      ) : null}

      <div id={`paypal-buttons-${containerId}`} />

      {!sdkReady || typeof window === "undefined" ? (
        <p className="text-xs text-ink-secondary">Loading PayPal checkout...</p>
      ) : buttonsMounted ? null : (
        <Button
          type="button"
          variant="primary"
          disabled={disabled || submitting}
          onClick={handleFallbackClick}
          className="w-full"
        >
          {submitting
            ? "Authorizing PayPal..."
            : fundingSource === "paylater"
              ? "Continue with PayPal Pay Later"
              : "Continue with PayPal"}
        </Button>
      )}

      {sdkError ? (
        <p role="alert" className="text-xs font-medium text-red-700">
          {sdkError}
        </p>
      ) : null}
    </div>
  )
}
