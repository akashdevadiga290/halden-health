"use client"

import * as React from "react"
import {
  Elements,
  PaymentElement,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js"
import { loadStripe, type Stripe } from "@stripe/stripe-js"

export type StripePaymentFormProps = {
  clientSecret: string
  publishableKey?: string
  amountLabel: string
  disabled?: boolean
  onConfirmed: (paymentIntentId: string) => Promise<void>
  onError: (message: string) => void
}

const stripePromiseCache = new Map<string, Promise<Stripe | null>>()

/**
 * Memoizes `loadStripe` per publishable key so Stripe.js is loaded only once per session.
 */
function getStripePromise(publishableKey: string): Promise<Stripe | null> {
  const cached = stripePromiseCache.get(publishableKey)
  if (cached) {
    return cached
  }
  const created = loadStripe(publishableKey)
  stripePromiseCache.set(publishableKey, created)
  return created
}

type InnerStripeFormProps = {
  amountLabel: string
  disabled?: boolean
  onConfirmed: (paymentIntentId: string) => Promise<void>
  onError: (message: string) => void
}

/**
 * Inner Stripe Payment Element form that confirms an active PaymentIntent without redirecting
 * unless the chosen method requires 3D Secure or an external wallet step.
 */
function InnerStripeForm({
  amountLabel,
  disabled = false,
  onConfirmed,
  onError,
}: InnerStripeFormProps) {
  const stripe = useStripe()
  const elements = useElements()
  const [submitting, setSubmitting] = React.useState(false)

  /**
   * Submits card/wallet details to Stripe and triggers Medusa order completion upon authorization.
   */
  const handleConfirm = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!stripe || !elements || submitting || disabled) {
      return
    }
    setSubmitting(true)
    try {
      const returnUrl =
        typeof window !== "undefined"
          ? `${window.location.origin}/checkout`
          : undefined
      const result = await stripe.confirmPayment({
        elements,
        redirect: "if_required",
        confirmParams: returnUrl ? { return_url: returnUrl } : undefined,
      })

      if (result.error) {
        onError(result.error.message || "Stripe payment could not be confirmed.")
        return
      }

      const status = result.paymentIntent?.status
      if (
        result.paymentIntent?.id &&
        (status === "succeeded" ||
          status === "processing" ||
          status === "requires_capture")
      ) {
        await onConfirmed(result.paymentIntent.id)
        return
      }

      onError(
        status
          ? `Stripe payment returned status "${status}". Please complete authentication and try again.`
          : "Stripe did not return a confirmed payment intent."
      )
    } catch (err) {
      onError(
        err instanceof Error
          ? err.message
          : "Unable to confirm your Stripe payment."
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form
      onSubmit={(e) => void handleConfirm(e)}
      className="flex flex-col gap-[16px] border border-black bg-white p-[16px]"
      data-testid="stripe-payment-element-form"
    >
      <PaymentElement options={{ layout: "tabs" }} />
      <button
        type="submit"
        disabled={!stripe || !elements || submitting || disabled}
        className="inline-flex w-full items-center justify-center gap-[8px] border border-black bg-black px-[24px] py-[12px] font-manrope text-[14px] font-bold leading-[20px] text-white transition-colors hover:bg-[#1a1a1a] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {submitting ? "Confirming payment..." : `Confirm & pay · ${amountLabel}`}
      </button>
    </form>
  )
}

/**
 * Renders Stripe's Payment Element (cards, Apple Pay, Google Pay, Link, Klarna) once a Medusa
 * Stripe payment session `client_secret` is initialized.
 */
export function StripePaymentForm({
  clientSecret,
  publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY,
  amountLabel,
  disabled = false,
  onConfirmed,
  onError,
}: StripePaymentFormProps) {
  const cleanKey = (publishableKey ?? "").trim()

  if (!cleanKey) {
    return (
      <div
        role="alert"
        className="border border-red-200 bg-red-50 p-[16px] font-manrope text-[14px] text-red-900"
      >
        Stripe publishable key (<code>NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY</code>)
        is not configured on the storefront. Add it in Vercel environment
        variables and redeploy to accept Stripe payments.
      </div>
    )
  }

  const stripePromise = getStripePromise(cleanKey)

  return (
    <Elements
      stripe={stripePromise}
      options={{
        clientSecret,
        appearance: {
          theme: "stripe",
          variables: {
            colorPrimary: "#000000",
            borderRadius: "0px",
          },
        },
      }}
    >
      <InnerStripeForm
        amountLabel={amountLabel}
        disabled={disabled}
        onConfirmed={onConfirmed}
        onError={onError}
      />
    </Elements>
  )
}
