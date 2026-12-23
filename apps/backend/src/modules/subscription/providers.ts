import type { MedusaContainer } from "@medusajs/framework/types"
import { MedusaError, Modules, PaymentSessionStatus } from "@medusajs/framework/utils"
import {
  capturePaymentWorkflow,
  createOrderPaymentCollectionWorkflow,
  createPaymentSessionsWorkflow,
} from "@medusajs/medusa/core-flows"
import { normalizeSubscriptionProviderId } from "./state-machine"

export type OffSessionChargeInput = {
  subscription_id: string
  order_id: string
  customer_id: string
  currency_code: string
  amount: number
  payment_provider: string
  saved_payment_method_token: string | null
  account_holder_id: string | null
  account_holder_data?: Record<string, unknown> | null
}

export type OffSessionChargeResult = {
  payment_collection_id: string
  payment_session_id: string
  payment_id: string
  provider_id: string
  captured: boolean
}

export type ExtractedPaymentMethodInfo = {
  payment_provider: string
  saved_payment_method_token: string | null
  account_holder_id: string | null
}

type PaymentRecordLike = {
  id?: string
  provider_id?: string
  data?: Record<string, unknown> | null
}

type PaymentSessionLike = {
  id?: string
  provider_id?: string
  data?: Record<string, unknown> | null
}

type PaymentCollectionLike = {
  payments?: Array<PaymentRecordLike | null> | null
  payment_sessions?: Array<PaymentSessionLike | null> | null
}

type AccountHolderLike = {
  id?: string
  provider_id?: string
  external_id?: string
  data?: Record<string, unknown> | null
}

/**
 * Extracts a reusable token string from arbitrary Stripe, PayPal, or custom provider payloads.
 */
function pickTokenFromData(
  data: Record<string, unknown> | null | undefined
): string | null {
  if (!data || typeof data !== "object") {
    return null
  }

  const directKeys = [
    "saved_payment_method_token",
    "payment_method",
    "payment_method_id",
    "vault_id",
    "token",
  ]
  for (const key of directKeys) {
    const val = data[key]
    if (typeof val === "string" && val.trim()) {
      return val.trim()
    }
  }

  const paymentSource = data.payment_source as
    | { token?: { id?: unknown } }
    | undefined
  if (
    paymentSource?.token?.id &&
    typeof paymentSource.token.id === "string" &&
    paymentSource.token.id.trim()
  ) {
    return paymentSource.token.id.trim()
  }

  const cardToken = (data.card as { id?: unknown } | undefined)?.id
  if (typeof cardToken === "string" && cardToken.trim()) {
    return cardToken.trim()
  }

  return null
}

/**
 * Extracts the payment provider ID, saved payment method token, and account holder ID
 * from a placed order's payment collection and customer account holders.
 */
export function extractSavedPaymentDetails(
  paymentCollections: Array<PaymentCollectionLike | null> | null | undefined,
  accountHolders: Array<AccountHolderLike | null> | null | undefined
): ExtractedPaymentMethodInfo {
  const firstCollection = (paymentCollections ?? []).find(Boolean)
  const firstPayment = (firstCollection?.payments ?? []).find(Boolean)
  const firstSession = (firstCollection?.payment_sessions ?? []).find(Boolean)

  const rawProvider =
    firstPayment?.provider_id ??
    firstSession?.provider_id ??
    "pp_system_default"
  const payment_provider = normalizeSubscriptionProviderId(rawProvider)

  const token =
    pickTokenFromData(firstPayment?.data) ??
    pickTokenFromData(firstSession?.data) ??
    null

  const matchingHolder =
    (accountHolders ?? []).find(
      (holder) =>
        holder &&
        normalizeSubscriptionProviderId(holder.provider_id ?? "") ===
          payment_provider
    ) ?? (accountHolders ?? []).find(Boolean)

  return {
    payment_provider,
    saved_payment_method_token: token,
    account_holder_id: matchingHolder?.id ?? null,
  }
}

/**
 * Builds provider-specific session `data` for off-session recurring charges across
 * Stripe (`pp_stripe_*`), PayPal (`pp_paypal_*`), and Medusa's system provider.
 */
export function buildOffSessionPaymentSessionData(input: {
  provider_id: string
  saved_payment_method_token: string | null
  subscription_id: string
  order_id: string
}): Record<string, unknown> {
  const providerId = normalizeSubscriptionProviderId(input.provider_id)
  const token = input.saved_payment_method_token

  if (providerId.includes("stripe")) {
    return {
      off_session: true,
      confirm: true,
      capture_method: "automatic",
      ...(token ? { payment_method: token } : {}),
      metadata: {
        subscription_id: input.subscription_id,
        order_id: input.order_id,
        recurring: "true",
      },
    }
  }

  if (providerId.includes("paypal")) {
    return {
      off_session: true,
      intent: "CAPTURE",
      ...(token
        ? {
            vault_id: token,
            payment_source: {
              token: {
                id: token,
                type: "PAYMENT_METHOD_TOKEN",
              },
            },
          }
        : {}),
      custom_id: input.subscription_id,
      invoice_id: input.order_id,
    }
  }

  return {
    off_session: true,
    subscription_id: input.subscription_id,
    order_id: input.order_id,
    ...(token ? { saved_payment_method_token: token } : {}),
  }
}

/**
 * Charges a renewal order off-session through the subscription's registered Medusa Payment
 * provider (Stripe, PayPal, or System Default), creating the order payment collection,
 * authorizing the session, and capturing the payment when not already captured.
 */
export async function chargeOffSessionWithMedusaPayment(
  container: MedusaContainer,
  input: OffSessionChargeInput
): Promise<OffSessionChargeResult> {
  const providerId = normalizeSubscriptionProviderId(input.payment_provider)
  const paymentModule = container.resolve(Modules.PAYMENT)

  const enabledProviders = await paymentModule.listPaymentProviders({
    id: providerId,
    is_enabled: true,
  })
  if (enabledProviders.length === 0) {
    throw new MedusaError(
      MedusaError.Types.PAYMENT_AUTHORIZATION_ERROR,
      `Payment provider '${providerId}' is not enabled for recurring charges.`
    )
  }

  if (providerId !== "pp_system_default" && !input.saved_payment_method_token) {
    throw new MedusaError(
      MedusaError.Types.PAYMENT_AUTHORIZATION_ERROR,
      `Missing saved payment method token for provider '${providerId}'.`
    )
  }

  const { result: collections } = await createOrderPaymentCollectionWorkflow(
    container
  ).run({
    input: {
      order_id: input.order_id,
      amount: input.amount,
    },
  })

  const paymentCollection = collections[0]
  if (!paymentCollection) {
    throw new MedusaError(
      MedusaError.Types.UNEXPECTED_STATE,
      "Failed to create payment collection for renewal order."
    )
  }

  const sessionData = buildOffSessionPaymentSessionData({
    provider_id: providerId,
    saved_payment_method_token: input.saved_payment_method_token,
    subscription_id: input.subscription_id,
    order_id: input.order_id,
  })

  const sessionContext: Record<string, unknown> = {
    off_session: true,
    idempotency_key: `sub_renew_${input.subscription_id}_${input.order_id}`,
    ...(input.account_holder_data
      ? { account_holder: { data: input.account_holder_data } }
      : {}),
  }

  const { result: session } = await createPaymentSessionsWorkflow(
    container
  ).run({
    input: {
      payment_collection_id: paymentCollection.id,
      provider_id: providerId,
      customer_id: input.customer_id,
      data: sessionData,
      context: sessionContext,
    },
  })

  const payment = await paymentModule.authorizePaymentSession(
    session.id,
    sessionContext
  )

  const refreshedSession = await paymentModule.retrievePaymentSession(
    session.id,
    { relations: ["payment", "payment.captures"] }
  )

  const resolvedPayment = refreshedSession.payment ?? payment
  if (
    !resolvedPayment ||
    (refreshedSession.status !== PaymentSessionStatus.AUTHORIZED &&
      refreshedSession.status !== PaymentSessionStatus.CAPTURED)
  ) {
    throw new MedusaError(
      MedusaError.Types.PAYMENT_AUTHORIZATION_ERROR,
      `Off-session payment authorization returned status '${refreshedSession.status}'.`
    )
  }

  let captured =
    refreshedSession.status === PaymentSessionStatus.CAPTURED ||
    Boolean(resolvedPayment.captured_at)

  if (!captured && providerId !== "pp_system_default") {
    await capturePaymentWorkflow(container).run({
      input: {
        payment_id: resolvedPayment.id,
      },
    })
    captured = true
  } else if (!captured && providerId === "pp_system_default") {
    await capturePaymentWorkflow(container).run({
      input: {
        payment_id: resolvedPayment.id,
      },
    })
    captured = true
  }

  return {
    payment_collection_id: paymentCollection.id,
    payment_session_id: session.id,
    payment_id: resolvedPayment.id,
    provider_id: providerId,
    captured,
  }
}
