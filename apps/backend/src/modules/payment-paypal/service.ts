import type {
  AuthorizePaymentInput,
  AuthorizePaymentOutput,
  CancelPaymentInput,
  CancelPaymentOutput,
  CapturePaymentInput,
  CapturePaymentOutput,
  CreateAccountHolderInput,
  CreateAccountHolderOutput,
  DeleteAccountHolderInput,
  DeleteAccountHolderOutput,
  DeletePaymentInput,
  DeletePaymentOutput,
  DeletePaymentMethodInput,
  DeletePaymentMethodOutput,
  GetPaymentStatusInput,
  GetPaymentStatusOutput,
  InitiatePaymentInput,
  InitiatePaymentOutput,
  ListPaymentMethodsInput,
  ListPaymentMethodsOutput,
  Logger,
  ProviderWebhookPayload,
  RefundPaymentInput,
  RefundPaymentOutput,
  RetrievePaymentInput,
  RetrievePaymentOutput,
  SavePaymentMethodInput,
  SavePaymentMethodOutput,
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

export const PAYPAL_IDENTIFIER = "paypal"
export const DEFAULT_PAYPAL_TIMEOUT_MS = 6000
export const DEFAULT_PAYPAL_MAX_ATTEMPTS = 3
export const DEFAULT_PAYPAL_BASE_DELAY_MS = 200

export type PayPalFetchLike = (
  input: string,
  init?: RequestInit
) => Promise<Response>

export type PayPalProviderOptions = {
  clientId?: string
  clientSecret?: string
  sandbox?: boolean
  webhookId?: string
  timeoutMs?: number
  maxAttempts?: number
  baseDelayMs?: number
  sleepFn?: (ms: number) => Promise<void>
  returnUrl?: string
  cancelUrl?: string
  fetchImpl?: PayPalFetchLike
}

type InjectedDependencies = {
  logger?: Logger
}

type PayPalOrderCapture = {
  id: string
  status: string
  amount?: { currency_code?: string; value?: string }
}

type PayPalOrderResponse = {
  id: string
  status: string
  links?: Array<{ rel?: string; href?: string }>
  payer?: { email_address?: string; payer_id?: string }
  payment_source?: {
    paypal?: {
      email_address?: string
      account_id?: string
      attributes?: {
        vault?: {
          id?: string
          status?: string
          customer?: { id?: string }
        }
      }
    }
  }
  purchase_units?: Array<{
    custom_id?: string
    invoice_id?: string
    amount?: { currency_code?: string; value?: string }
    payments?: {
      captures?: PayPalOrderCapture[]
      authorizations?: Array<{ id: string; status: string }>
    }
  }>
}

/**
 * Checks whether real PayPal REST credentials are configured.
 */
function hasRealPayPalCreds(clientId?: string, clientSecret?: string): boolean {
  const id = (clientId ?? "").trim()
  const secret = (clientSecret ?? "").trim()
  return (
    id.length > 0 &&
    secret.length > 0 &&
    !id.includes("placeholder") &&
    !secret.includes("placeholder")
  )
}

/**
 * Converts a Medusa BigNumberInput amount into a 2-decimal currency string required by PayPal.
 */
function formatPayPalAmount(raw: unknown): string {
  const num =
    typeof raw === "number"
      ? raw
      : raw && typeof raw === "object" && "value" in raw
        ? Number((raw as { value: unknown }).value)
        : Number(raw ?? 0)
  const valid = Number.isFinite(num) && num >= 0 ? num : 0
  return valid.toFixed(2)
}

/**
 * Extracts PayPal vault token ID from an Orders v2 response payload.
 */
function extractVaultId(order: PayPalOrderResponse): string | null {
  return order.payment_source?.paypal?.attributes?.vault?.id ?? null
}

/**
 * Extracts PayPal capture ID from an Orders v2 response payload.
 */
function extractCaptureId(order: PayPalOrderResponse): string | null {
  return order.purchase_units?.[0]?.payments?.captures?.[0]?.id ?? null
}

/**
 * Maps PayPal Orders API v2 status onto Medusa's PaymentSessionStatus enum.
 */
function mapPayPalOrderStatus(status: string): PaymentSessionStatus {
  switch (status.toUpperCase()) {
    case "COMPLETED":
      return PaymentSessionStatus.CAPTURED
    case "APPROVED":
      return PaymentSessionStatus.AUTHORIZED
    case "CREATED":
    case "SAVED":
    case "PAYER_ACTION_REQUIRED":
      return PaymentSessionStatus.PENDING
    case "VOIDED":
      return PaymentSessionStatus.CANCELED
    default:
      return PaymentSessionStatus.PENDING
  }
}

/**
 * Medusa Payment Provider implementing PayPal Orders API v2, PayPal Pay Later,
 * PayPal Vaulting with consent for off-session subscription renewals, and partial/full refunds.
 */
export default class PayPalPaymentProviderService extends AbstractPaymentProvider<PayPalProviderOptions> {
  static identifier = PAYPAL_IDENTIFIER

  protected logger_: Logger | undefined
  protected options_: PayPalProviderOptions
  private cachedAccessToken: string | null = null
  private tokenExpiresAtMs = 0

  constructor(
    { logger }: InjectedDependencies,
    options: PayPalProviderOptions = {}
  ) {
    super(arguments[0], options)
    this.logger_ = logger
    this.options_ = options

    const clientId = options.clientId ?? process.env.PAYPAL_CLIENT_ID
    const clientSecret = options.clientSecret ?? process.env.PAYPAL_CLIENT_SECRET
    if (!hasRealPayPalCreds(clientId, clientSecret)) {
      this.logger_?.warn(
        "[PayPal] PAYPAL_CLIENT_ID/PAYPAL_CLIENT_SECRET not configured; provider registered for dev metadata only until sandbox credentials are set."
      )
    }
  }

  /**
   * Resolves the PayPal REST API base URL (sandbox by default unless PAYPAL_SANDBOX=false).
   */
  protected getBaseUrl(): string {
    const isSandbox =
      this.options_.sandbox ?? process.env.PAYPAL_SANDBOX !== "false"
    return isSandbox
      ? "https://api-m.sandbox.paypal.com"
      : "https://api-m.paypal.com"
  }

  /**
   * Acquires and caches a short-lived PayPal OAuth2 bearer access token.
   */
  protected async getAccessToken(): Promise<string> {
    const clientId = (
      this.options_.clientId ??
      process.env.PAYPAL_CLIENT_ID ??
      ""
    ).trim()
    const clientSecret = (
      this.options_.clientSecret ??
      process.env.PAYPAL_CLIENT_SECRET ??
      ""
    ).trim()

    if (!hasRealPayPalCreds(clientId, clientSecret)) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "PayPal sandbox credentials (PAYPAL_CLIENT_ID / PAYPAL_CLIENT_SECRET) are not configured."
      )
    }

    if (this.cachedAccessToken && Date.now() < this.tokenExpiresAtMs) {
      return this.cachedAccessToken
    }

    const fetchImpl: PayPalFetchLike =
      this.options_.fetchImpl ?? ((url, init) => fetch(url, init))
    const timeoutMs = this.options_.timeoutMs ?? DEFAULT_PAYPAL_TIMEOUT_MS
    const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64")

    const outcome = await executeResilientFetch(
      fetchImpl,
      `${this.getBaseUrl()}/v1/oauth2/token`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${basic}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: "grant_type=client_credentials",
      },
      {
        provider: "paypal",
        timeoutMs,
        maxAttempts: this.options_.maxAttempts ?? DEFAULT_PAYPAL_MAX_ATTEMPTS,
        baseDelayMs: this.options_.baseDelayMs ?? DEFAULT_PAYPAL_BASE_DELAY_MS,
        sleepFn: this.options_.sleepFn,
      }
    )

    const tokenPayload = JSON.parse(outcome.value.text) as {
      access_token: string
      expires_in?: number
    }
    this.cachedAccessToken = tokenPayload.access_token
    const ttlSeconds = Math.max(60, (tokenPayload.expires_in ?? 3600) - 60)
    this.tokenExpiresAtMs = Date.now() + ttlSeconds * 1000
    return this.cachedAccessToken
  }

  /**
   * Executes an authenticated PayPal REST API request with timeout protection.
   */
  protected async paypalRequest<T>(
    path: string,
    init: {
      method: "GET" | "POST" | "PATCH" | "DELETE"
      body?: Record<string, unknown>
      requestId?: string
    }
  ): Promise<T> {
    const token = await this.getAccessToken()
    const fetchImpl: PayPalFetchLike =
      this.options_.fetchImpl ?? ((url, reqInit) => fetch(url, reqInit))
    const timeoutMs = this.options_.timeoutMs ?? DEFAULT_PAYPAL_TIMEOUT_MS

    const outcome = await executeResilientFetch(
      fetchImpl,
      `${this.getBaseUrl()}${path}`,
      {
        method: init.method,
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          ...(init.requestId ? { "PayPal-Request-Id": init.requestId } : {}),
        },
        ...(init.body ? { body: JSON.stringify(init.body) } : {}),
      },
      {
        provider: "paypal",
        timeoutMs,
        maxAttempts: this.options_.maxAttempts ?? DEFAULT_PAYPAL_MAX_ATTEMPTS,
        baseDelayMs: this.options_.baseDelayMs ?? DEFAULT_PAYPAL_BASE_DELAY_MS,
        sleepFn: this.options_.sleepFn,
      }
    )

    if (outcome.value.status === 204 || !outcome.value.text) {
      return {} as T
    }

    return JSON.parse(outcome.value.text) as T
  }

  /**
   * Initiates a PayPal Orders v2 order for one-time checkout, PayPal Pay Later,
   * vaulted-with-consent subscription checkout, or off-session vaulted renewal.
   */
  async initiatePayment({
    amount,
    currency_code,
    data,
    context,
  }: InitiatePaymentInput): Promise<InitiatePaymentOutput> {
    const sessionId =
      typeof data?.session_id === "string" ? data.session_id : undefined
    const clientData = (data?.client as Record<string, unknown> | undefined) ?? {}
    const fundingSource = String(
      clientData.funding_source ?? data?.funding_source ?? "paypal"
    ).toLowerCase()
    const storeInVault = Boolean(
      clientData.store_in_vault ?? data?.store_in_vault ?? data?.vault_consent
    )
    const vaultToken =
      typeof data?.vault_id === "string"
        ? data.vault_id
        : (data?.payment_source as { token?: { id?: string } } | undefined)
            ?.token?.id

    const formattedValue = formatPayPalAmount(amount)
    const currencyUpper = currency_code.toUpperCase()
    const baseSiteUrl = (
      process.env.STOREFRONT_URL ?? "http://localhost:8000"
    ).replace(/\/+$/, "")

    const paymentSource: Record<string, unknown> | undefined = vaultToken
      ? {
          token: {
            id: vaultToken,
            type: "PAYMENT_METHOD_TOKEN",
          },
        }
      : {
          paypal: {
            experience_context: {
              payment_method_preference: "IMMEDIATE_PAYMENT_REQUIRED",
              brand_name: "Halden Health",
              landing_page: "LOGIN",
              user_action: "PAY_NOW",
              return_url:
                this.options_.returnUrl ?? `${baseSiteUrl}/checkout/paypal/return`,
              cancel_url:
                this.options_.cancelUrl ?? `${baseSiteUrl}/checkout/paypal/cancel`,
            },
            ...(storeInVault
              ? {
                  attributes: {
                    vault: {
                      store_in_vault: "ON_SUCCESS",
                      usage_type: "MERCHANT",
                      customer_type: "CONSUMER",
                    },
                  },
                }
              : {}),
          },
        }

    const orderBody: Record<string, unknown> = {
      intent: "CAPTURE",
      purchase_units: [
        {
          ...(sessionId ? { custom_id: sessionId } : {}),
          ...(typeof data?.invoice_id === "string"
            ? { invoice_id: data.invoice_id }
            : {}),
          amount: {
            currency_code: currencyUpper,
            value: formattedValue,
          },
        },
      ],
      payment_source: paymentSource,
    }

    const created = await this.paypalRequest<PayPalOrderResponse>(
      "/v2/checkout/orders",
      {
        method: "POST",
        body: orderBody,
        requestId: context?.idempotency_key ?? sessionId,
      }
    )

    const approvalUrl =
      created.links?.find((l) => l.rel === "approve" || l.rel === "payer-action")
        ?.href ?? null
    const captureId = extractCaptureId(created)
    const vaultedId = extractVaultId(created) ?? vaultToken ?? null

    return {
      id: created.id,
      status: mapPayPalOrderStatus(created.status),
      data: {
        id: created.id,
        order_id: created.id,
        status: created.status,
        currency_code: currencyUpper,
        amount: formattedValue,
        funding_source: fundingSource,
        approval_url: approvalUrl,
        ...(captureId ? { capture_id: captureId } : {}),
        ...(vaultedId
          ? {
              vault_id: vaultedId,
              saved_payment_method_token: vaultedId,
            }
          : {}),
      },
    }
  }

  /**
   * Authorizes and captures an approved PayPal order or off-session vaulted charge,
   * persisting capture and vault token details onto the payment record.
   */
  async authorizePayment({
    data,
    context,
  }: AuthorizePaymentInput): Promise<AuthorizePaymentOutput> {
    const orderId = (data?.id ?? data?.order_id) as string | undefined
    if (!orderId) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Missing PayPal order ID for authorization."
      )
    }

    const current = await this.paypalRequest<PayPalOrderResponse>(
      `/v2/checkout/orders/${encodeURIComponent(orderId)}`,
      { method: "GET" }
    )

    let finalOrder = current
    if (current.status === "APPROVED") {
      finalOrder = await this.paypalRequest<PayPalOrderResponse>(
        `/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`,
        {
          method: "POST",
          body: {},
          requestId: context?.idempotency_key ?? `${orderId}-capture`,
        }
      )
    }

    const captureId = extractCaptureId(finalOrder)
    const vaultId = extractVaultId(finalOrder) ?? (data?.vault_id as string | undefined)
    const payerEmail =
      finalOrder.payment_source?.paypal?.email_address ??
      finalOrder.payer?.email_address ??
      null
    const sessionStatus = mapPayPalOrderStatus(finalOrder.status)

    return {
      status: sessionStatus,
      data: {
        ...data,
        id: finalOrder.id,
        order_id: finalOrder.id,
        status: finalOrder.status,
        ...(captureId ? { capture_id: captureId } : {}),
        ...(vaultId
          ? {
              vault_id: vaultId,
              saved_payment_method_token: vaultId,
              payment_source: {
                token: {
                  id: vaultId,
                  type: "PAYMENT_METHOD_TOKEN",
                },
              },
            }
          : {}),
        ...(payerEmail ? { payer_email: payerEmail } : {}),
      },
    }
  }

  /**
   * Captures an approved PayPal order via Orders v2 `/capture`.
   */
  async capturePayment({
    data,
    context,
  }: CapturePaymentInput): Promise<CapturePaymentOutput> {
    const existingCaptureId = data?.capture_id as string | undefined
    if (existingCaptureId && data?.status === "COMPLETED") {
      return { data }
    }

    const orderId = (data?.order_id ?? data?.id) as string | undefined
    if (!orderId) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Missing PayPal order ID for capture."
      )
    }

    const captured = await this.paypalRequest<PayPalOrderResponse>(
      `/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`,
      {
        method: "POST",
        body: {},
        requestId: context?.idempotency_key ?? `${orderId}-cap`,
      }
    )

    const captureId = extractCaptureId(captured)
    const vaultId = extractVaultId(captured) ?? (data?.vault_id as string | undefined)

    return {
      data: {
        ...data,
        id: captured.id,
        status: captured.status,
        ...(captureId ? { capture_id: captureId } : {}),
        ...(vaultId
          ? {
              vault_id: vaultId,
              saved_payment_method_token: vaultId,
            }
          : {}),
      },
    }
  }

  /**
   * Issues a full or partial refund from Medusa Admin against a captured PayPal payment.
   */
  async refundPayment({
    amount,
    data,
    context,
  }: RefundPaymentInput): Promise<RefundPaymentOutput> {
    const captureId = data?.capture_id as string | undefined
    if (!captureId) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Missing PayPal capture_id for refund."
      )
    }

    const currencyCode = String(data?.currency_code ?? "USD").toUpperCase()
    const refundValue = formatPayPalAmount(amount)

    const refundRes = await this.paypalRequest<{
      id: string
      status: string
      amount?: { value?: string; currency_code?: string }
    }>(`/v2/payments/captures/${encodeURIComponent(captureId)}/refund`, {
      method: "POST",
      body: {
        amount: {
          value: refundValue,
          currency_code: currencyCode,
        },
      },
      requestId: context?.idempotency_key,
    })

    return {
      data: {
        ...data,
        last_refund_id: refundRes.id,
        last_refund_status: refundRes.status,
        last_refund_amount: refundValue,
      },
    }
  }

  /**
   * Updates an un-captured PayPal order amount before authorization.
   */
  async updatePayment({
    amount,
    currency_code,
    data,
  }: UpdatePaymentInput): Promise<UpdatePaymentOutput> {
    const orderId = (data?.id ?? data?.order_id) as string | undefined
    if (!orderId) {
      return { data }
    }

    await this.paypalRequest(`/v2/checkout/orders/${encodeURIComponent(orderId)}`, {
      method: "PATCH",
      body: {
        op: "replace",
        path: "/purchase_units/@reference_id=='default'/amount",
        value: {
          currency_code: currency_code.toUpperCase(),
          value: formatPayPalAmount(amount),
        },
      } as never,
    })

    return {
      data: {
        ...data,
        amount: formatPayPalAmount(amount),
        currency_code: currency_code.toUpperCase(),
      },
    }
  }

  /**
   * Retrieves current order details from PayPal Orders v2.
   */
  async retrievePayment({
    data,
  }: RetrievePaymentInput): Promise<RetrievePaymentOutput> {
    const orderId = (data?.id ?? data?.order_id) as string | undefined
    if (!orderId) {
      return { data }
    }

    const order = await this.paypalRequest<PayPalOrderResponse>(
      `/v2/checkout/orders/${encodeURIComponent(orderId)}`,
      { method: "GET" }
    )
    return {
      data: {
        ...data,
        id: order.id,
        status: order.status,
      },
    }
  }

  /**
   * Cancels or voids a PayPal session before capture.
   */
  async cancelPayment({ data }: CancelPaymentInput): Promise<CancelPaymentOutput> {
    return {
      data: {
        ...data,
        status: "VOIDED",
      },
    }
  }

  /**
   * Deletes an uncompleted payment session safely.
   */
  async deletePayment({ data }: DeletePaymentInput): Promise<DeletePaymentOutput> {
    return { data }
  }

  /**
   * Maps stored or live PayPal order state to Medusa PaymentSessionStatus.
   */
  async getPaymentStatus({
    data,
  }: GetPaymentStatusInput): Promise<GetPaymentStatusOutput> {
    const orderId = (data?.id ?? data?.order_id) as string | undefined
    if (!orderId) {
      return { status: PaymentSessionStatus.PENDING, data }
    }

    const order = await this.paypalRequest<PayPalOrderResponse>(
      `/v2/checkout/orders/${encodeURIComponent(orderId)}`,
      { method: "GET" }
    )
    return {
      status: mapPayPalOrderStatus(order.status),
      data: {
        ...data,
        status: order.status,
      },
    }
  }

  /**
   * Creates or returns a stable PayPal Vault customer account holder mapping.
   */
  async createAccountHolder({
    context,
  }: CreateAccountHolderInput): Promise<CreateAccountHolderOutput> {
    const existingId = context.account_holder?.data?.id as string | undefined
    if (existingId) {
      return { id: existingId, data: context.account_holder?.data ?? {} }
    }

    const externalCustomerId =
      context.customer?.id ?? `pp_cust_${Date.now()}`
    return {
      id: externalCustomerId,
      data: {
        id: externalCustomerId,
        email: context.customer?.email ?? null,
      },
    }
  }

  /**
   * Deletes an account holder cleanly.
   */
  async deleteAccountHolder(
    _input: DeleteAccountHolderInput
  ): Promise<DeleteAccountHolderOutput> {
    return {}
  }

  /**
   * Lists vaulted PayPal payment tokens for an account holder via Vault v3 API.
   */
  async listPaymentMethods({
    context,
  }: ListPaymentMethodsInput): Promise<ListPaymentMethodsOutput> {
    const customerId = context?.account_holder?.data?.id as string | undefined
    if (!customerId) {
      return []
    }

    const res = await this.paypalRequest<{
      payment_tokens?: Array<{
        id: string
        payment_source?: Record<string, unknown>
      }>
    }>(`/v3/vault/payment-tokens?customer_id=${encodeURIComponent(customerId)}`, {
      method: "GET",
    })

    return (res.payment_tokens ?? []).map((tok) => ({
      id: tok.id,
      data: tok as unknown as Record<string, unknown>,
    }))
  }

  /**
   * Stores a PayPal Vault payment token for future off-session subscription renewals.
   */
  async savePaymentMethod({
    data,
    context,
  }: SavePaymentMethodInput): Promise<SavePaymentMethodOutput> {
    const customerId = context?.account_holder?.data?.id as string | undefined
    const setupTokenId = data?.setup_token_id as string | undefined
    if (setupTokenId) {
      const created = await this.paypalRequest<{
        id: string
        payment_source?: Record<string, unknown>
      }>("/v3/vault/payment-tokens", {
        method: "POST",
        body: {
          ...(customerId ? { customer: { id: customerId } } : {}),
          payment_source: {
            token: {
              id: setupTokenId,
              type: "SETUP_TOKEN",
            },
          },
        },
        requestId: context?.idempotency_key,
      })

      return {
        id: created.id,
        data: created as unknown as Record<string, unknown>,
      }
    }

    const directVaultId =
      (data?.vault_id as string | undefined) ??
      (data?.saved_payment_method_token as string | undefined)
    if (!directVaultId) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Missing PayPal setup_token_id or vault_id."
      )
    }

    return {
      id: directVaultId,
      data: { id: directVaultId },
    }
  }

  /**
   * Deletes a vaulted PayPal payment token (used on right-to-delete / card removal).
   */
  async deletePaymentMethod({
    data,
  }: DeletePaymentMethodInput): Promise<DeletePaymentMethodOutput> {
    if (!data?.id) {
      return {}
    }

    await this.paypalRequest(
      `/v3/vault/payment-tokens/${encodeURIComponent(data.id)}`,
      { method: "DELETE" }
    )
    return {}
  }

  /**
   * Maps PayPal webhook event payloads into Medusa PaymentActions when invoked.
   */
  async getWebhookActionAndData(
    payload: ProviderWebhookPayload["payload"]
  ): Promise<WebhookActionResult> {
    const body = (payload?.data ?? {}) as {
      event_type?: string
      resource?: {
        id?: string
        custom_id?: string
        amount?: { value?: string }
        purchase_units?: Array<{
          custom_id?: string
          amount?: { value?: string }
        }>
      }
    }

    const eventType = String(body.event_type ?? "")
    const resource = body.resource ?? {}
    const sessionId =
      resource.custom_id ?? resource.purchase_units?.[0]?.custom_id ?? ""
    const amountNum = Number(
      resource.amount?.value ??
        resource.purchase_units?.[0]?.amount?.value ??
        0
    )

    if (!sessionId) {
      return { action: PaymentActions.NOT_SUPPORTED }
    }

    if (eventType === "PAYMENT.CAPTURE.COMPLETED") {
      return {
        action: PaymentActions.SUCCESSFUL,
        data: { session_id: sessionId, amount: amountNum },
      }
    }

    if (eventType === "CHECKOUT.ORDER.APPROVED") {
      return {
        action: PaymentActions.AUTHORIZED,
        data: { session_id: sessionId, amount: amountNum },
      }
    }

    if (
      eventType === "PAYMENT.CAPTURE.DENIED" ||
      eventType === "CHECKOUT.PAYMENT-APPROVAL.REVERSED"
    ) {
      return {
        action: PaymentActions.FAILED,
        data: { session_id: sessionId, amount: amountNum },
      }
    }

    return { action: PaymentActions.NOT_SUPPORTED }
  }
}
