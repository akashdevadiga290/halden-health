import { createHmac, timingSafeEqual } from "crypto"
import type {
  AuthorizePaymentInput,
  AuthorizePaymentOutput,
  CancelPaymentInput,
  CancelPaymentOutput,
  CapturePaymentInput,
  CapturePaymentOutput,
  DeletePaymentInput,
  DeletePaymentOutput,
  GetPaymentStatusInput,
  GetPaymentStatusOutput,
  InitiatePaymentInput,
  InitiatePaymentOutput,
  Logger,
  ProviderWebhookPayload,
  RefundPaymentInput,
  RefundPaymentOutput,
  RetrievePaymentInput,
  RetrievePaymentOutput,
  UpdatePaymentInput,
  UpdatePaymentOutput,
  WebhookActionResult,
} from "@medusajs/framework/types"
import {
  AbstractPaymentProvider,
  MedusaError,
  PaymentActions,
  PaymentSessionStatus,
} from "@medusajs/framework/utils"
import { executeResilientFetch } from "../integration/resilience"

export const RAZORPAY_IDENTIFIER = "razorpay"
export const DEFAULT_RAZORPAY_TIMEOUT_MS = 6000
export const DEFAULT_RAZORPAY_MAX_ATTEMPTS = 3
export const DEFAULT_RAZORPAY_BASE_DELAY_MS = 200

export type RazorpayFetchLike = (
  input: string,
  init?: RequestInit
) => Promise<Response>

export type RazorpayProviderOptions = {
  keyId?: string
  keySecret?: string
  webhookSecret?: string
  timeoutMs?: number
  maxAttempts?: number
  baseDelayMs?: number
  sleepFn?: (ms: number) => Promise<void>
  fetchImpl?: RazorpayFetchLike
}

type InjectedDependencies = {
  logger?: Logger
}

/**
 * Converts major currency amount (INR) to Razorpay minor units (paise).
 */
function toRazorpayMinorUnits(raw: unknown): number {
  const num =
    typeof raw === "number"
      ? raw
      : raw && typeof raw === "object" && "value" in raw
        ? Number((raw as { value: unknown }).value)
        : Number(raw ?? 0)
  return Math.max(0, Math.round((Number.isFinite(num) ? num : 0) * 100))
}

/**
 * Verifies Razorpay Checkout signature (`order_id|payment_id`).
 */
export function verifyRazorpayCheckoutSignature(params: {
  razorpayOrderId: string
  razorpayPaymentId: string
  signature: string
  keySecret: string
}): boolean {
  const expected = createHmac("sha256", params.keySecret)
    .update(`${params.razorpayOrderId}|${params.razorpayPaymentId}`)
    .digest("hex")
  const a = Buffer.from(params.signature)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

/**
 * Medusa Payment Provider for India demo region (INR): Razorpay Orders API v1,
 * HMAC checkout signature authorization, capture, and full/partial Admin refunds.
 */
export default class RazorpayPaymentProviderService extends AbstractPaymentProvider<RazorpayProviderOptions> {
  static identifier = RAZORPAY_IDENTIFIER

  protected logger_: Logger | undefined
  protected options_: RazorpayProviderOptions

  constructor(
    { logger }: InjectedDependencies,
    options: RazorpayProviderOptions = {}
  ) {
    super(arguments[0], options)
    this.logger_ = logger
    this.options_ = options

    const keyId = (options.keyId ?? process.env.RAZORPAY_KEY_ID ?? "").trim()
    const keySecret = (
      options.keySecret ??
      process.env.RAZORPAY_KEY_SECRET ??
      ""
    ).trim()
    if (!keyId || !keySecret || keyId.includes("placeholder")) {
      this.logger_?.warn(
        "[Razorpay] RAZORPAY_KEY_ID/RAZORPAY_KEY_SECRET not configured; provider registered for dev metadata only until test keys are set."
      )
    }
  }

  /**
   * Executes an authenticated HTTP request against Razorpay REST API v1.
   */
  protected async razorpayRequest<T>(
    path: string,
    init: {
      method: "GET" | "POST"
      body?: Record<string, unknown>
    }
  ): Promise<T> {
    const keyId = (
      this.options_.keyId ??
      process.env.RAZORPAY_KEY_ID ??
      ""
    ).trim()
    const keySecret = (
      this.options_.keySecret ??
      process.env.RAZORPAY_KEY_SECRET ??
      ""
    ).trim()
    if (!keyId || !keySecret || keyId.includes("placeholder")) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Razorpay sandbox credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured."
      )
    }

    const fetchImpl: RazorpayFetchLike =
      this.options_.fetchImpl ?? ((url, reqInit) => fetch(url, reqInit))
    const timeoutMs = this.options_.timeoutMs ?? DEFAULT_RAZORPAY_TIMEOUT_MS
    const basic = Buffer.from(`${keyId}:${keySecret}`).toString("base64")

    const outcome = await executeResilientFetch(
      fetchImpl,
      `https://api.razorpay.com/v1${path}`,
      {
        method: init.method,
        headers: {
          Authorization: `Basic ${basic}`,
          "Content-Type": "application/json",
        },
        ...(init.body ? { body: JSON.stringify(init.body) } : {}),
      },
      {
        provider: "razorpay",
        timeoutMs,
        maxAttempts:
          this.options_.maxAttempts ?? DEFAULT_RAZORPAY_MAX_ATTEMPTS,
        baseDelayMs:
          this.options_.baseDelayMs ?? DEFAULT_RAZORPAY_BASE_DELAY_MS,
        sleepFn: this.options_.sleepFn,
      }
    )

    return (outcome.value.text ? JSON.parse(outcome.value.text) : {}) as T
  }

  /**
   * Creates a Razorpay Order for checkout UI (UPI, cards, net banking).
   */
  async initiatePayment({
    amount,
    currency_code,
    data,
  }: InitiatePaymentInput): Promise<InitiatePaymentOutput> {
    const amountPaise = toRazorpayMinorUnits(amount)
    const sessionId =
      typeof data?.session_id === "string" ? data.session_id : undefined

    const order = await this.razorpayRequest<{
      id: string
      amount: number
      currency: string
      status: string
    }>("/orders", {
      method: "POST",
      body: {
        amount: amountPaise,
        currency: currency_code.toUpperCase(),
        receipt: sessionId ?? `rcpt_${Date.now()}`,
        notes: sessionId ? { session_id: sessionId } : {},
      },
    })

    const publicKeyId = (
      this.options_.keyId ??
      process.env.RAZORPAY_KEY_ID ??
      ""
    ).trim()

    return {
      id: order.id,
      status: PaymentSessionStatus.PENDING,
      data: {
        id: order.id,
        order_id: order.id,
        amount_paise: order.amount,
        currency_code: order.currency,
        status: order.status,
        ...(publicKeyId ? { key_id: publicKeyId } : {}),
      },
    }
  }

  /**
   * Verifies Razorpay checkout signature and payment status during authorization.
   */
  async authorizePayment({
    data,
  }: AuthorizePaymentInput): Promise<AuthorizePaymentOutput> {
    const clientData = (data?.client as Record<string, unknown> | undefined) ?? {}
    const razorpayOrderId =
      (clientData.razorpay_order_id as string | undefined) ??
      (data?.order_id as string | undefined) ??
      (data?.id as string | undefined)
    const razorpayPaymentId =
      (clientData.razorpay_payment_id as string | undefined) ??
      (data?.razorpay_payment_id as string | undefined)
    const signature =
      (clientData.razorpay_signature as string | undefined) ??
      (data?.razorpay_signature as string | undefined)

    const keySecret = (
      this.options_.keySecret ??
      process.env.RAZORPAY_KEY_SECRET ??
      ""
    ).trim()

    if (
      razorpayOrderId &&
      razorpayPaymentId &&
      signature &&
      keySecret &&
      !verifyRazorpayCheckoutSignature({
        razorpayOrderId,
        razorpayPaymentId,
        signature,
        keySecret,
      })
    ) {
      throw new MedusaError(
        MedusaError.Types.PAYMENT_AUTHORIZATION_ERROR,
        "Invalid Razorpay payment signature."
      )
    }

    if (razorpayPaymentId) {
      const payment = await this.razorpayRequest<{
        id: string
        status: string
        method?: string
      }>(`/payments/${encodeURIComponent(razorpayPaymentId)}`, {
        method: "GET",
      })
      const status =
        payment.status === "captured"
          ? PaymentSessionStatus.CAPTURED
          : payment.status === "authorized"
            ? PaymentSessionStatus.AUTHORIZED
            : PaymentSessionStatus.PENDING
      return {
        status,
        data: {
          ...data,
          razorpay_order_id: razorpayOrderId,
          razorpay_payment_id: payment.id,
          payment_method: payment.method ?? null,
          status: payment.status,
        },
      }
    }

    return {
      status: PaymentSessionStatus.PENDING,
      data,
    }
  }

  /**
   * Captures an authorized Razorpay payment.
   */
  async capturePayment({
    data,
  }: CapturePaymentInput): Promise<CapturePaymentOutput> {
    const paymentId = data?.razorpay_payment_id as string | undefined
    if (!paymentId) {
      return { data }
    }
    if (data?.status === "captured") {
      return { data }
    }

    const captured = await this.razorpayRequest<{
      id: string
      status: string
    }>(`/payments/${encodeURIComponent(paymentId)}/capture`, {
      method: "POST",
      body: {
        amount: Number(data?.amount_paise ?? 0),
        currency: String(data?.currency_code ?? "INR"),
      },
    })

    return {
      data: {
        ...data,
        status: captured.status,
      },
    }
  }

  /**
   * Refunds full or partial Razorpay payment amounts from Medusa Admin.
   */
  async refundPayment({
    amount,
    data,
  }: RefundPaymentInput): Promise<RefundPaymentOutput> {
    const paymentId = data?.razorpay_payment_id as string | undefined
    if (!paymentId) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Missing razorpay_payment_id for refund."
      )
    }

    const amountPaise = toRazorpayMinorUnits(amount)
    const refund = await this.razorpayRequest<{
      id: string
      status: string
      amount: number
    }>(`/payments/${encodeURIComponent(paymentId)}/refund`, {
      method: "POST",
      body: { amount: amountPaise },
    })

    return {
      data: {
        ...data,
        last_refund_id: refund.id,
        last_refund_status: refund.status,
      },
    }
  }

  /**
   * Keeps session metadata up to date when cart amount changes.
   */
  async updatePayment({
    amount,
    currency_code,
    data,
  }: UpdatePaymentInput): Promise<UpdatePaymentOutput> {
    return {
      data: {
        ...data,
        amount_paise: toRazorpayMinorUnits(amount),
        currency_code: currency_code.toUpperCase(),
      },
    }
  }

  /**
   * Retrieves Razorpay order status.
   */
  async retrievePayment({
    data,
  }: RetrievePaymentInput): Promise<RetrievePaymentOutput> {
    return { data }
  }

  /**
   * Cancels un-captured Razorpay session metadata.
   */
  async cancelPayment({ data }: CancelPaymentInput): Promise<CancelPaymentOutput> {
    return { data: { ...data, status: "cancelled" } }
  }

  /**
   * Deletes uncompleted payment session safely.
   */
  async deletePayment({ data }: DeletePaymentInput): Promise<DeletePaymentOutput> {
    return { data }
  }

  /**
   * Returns current session status for Razorpay.
   */
  async getPaymentStatus({
    data,
  }: GetPaymentStatusInput): Promise<GetPaymentStatusOutput> {
    const raw = String(data?.status ?? "")
    const status =
      raw === "captured"
        ? PaymentSessionStatus.CAPTURED
        : raw === "authorized"
          ? PaymentSessionStatus.AUTHORIZED
          : PaymentSessionStatus.PENDING
    return { status, data }
  }

  /**
   * Maps Razorpay webhook events into Medusa PaymentActions.
   */
  async getWebhookActionAndData(
    payload: ProviderWebhookPayload["payload"]
  ): Promise<WebhookActionResult> {
    const body = (payload?.data ?? {}) as {
      event?: string
      payload?: {
        payment?: {
          entity?: {
            amount?: number
            notes?: { session_id?: string }
          }
        }
      }
    }
    const entity = body.payload?.payment?.entity
    const sessionId = entity?.notes?.session_id
    if (!sessionId) {
      return { action: PaymentActions.NOT_SUPPORTED }
    }

    const amountMajor = (entity?.amount ?? 0) / 100
    if (body.event === "payment.captured") {
      return {
        action: PaymentActions.SUCCESSFUL,
        data: { session_id: sessionId, amount: amountMajor },
      }
    }
    if (body.event === "payment.authorized") {
      return {
        action: PaymentActions.AUTHORIZED,
        data: { session_id: sessionId, amount: amountMajor },
      }
    }
    if (body.event === "payment.failed") {
      return {
        action: PaymentActions.FAILED,
        data: { session_id: sessionId, amount: amountMajor },
      }
    }

    return { action: PaymentActions.NOT_SUPPORTED }
  }
}
