import type {
  INotificationModuleService,
  MedusaContainer,
} from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import NotificationResendProviderService from "../notification-resend/service"
import {
  renderHaldenEmailTemplate,
  type HaldenEmailTemplateId,
} from "../notification-resend/templates"
import type { AdapterFetchLike } from "./resilience"
import { INTEGRATION_MODULE } from "./index"
import type IntegrationModuleService from "./service"

export type DispatchHaldenEmailInput = {
  to: string
  template: HaldenEmailTemplateId
  operation: string
  entity_type: string
  entity_id: string
  idempotency_key?: string
  data: Record<string, unknown>
  override_to?: string
  apiKey?: string
  fetchImpl?: AdapterFetchLike
}

export type DispatchHaldenEmailResult = {
  sent: boolean
  channel: "email"
  provider: "resend" | "mailpit" | "notification_module"
  notification_id: string | null
  recipient: string
  subject: string
  skipped_reason?: string
  error?: string
}

/**
 * Resolves the storefront base URL from environment configuration.
 */
export function resolveStorefrontBaseUrl(): string {
  return (
    process.env.STOREFRONT_URL ??
    process.env.STORE_CORS?.split(",")[0] ??
    "http://localhost:8000"
  )
    .trim()
    .replace(/\/+$/, "")
}

/**
 * Dispatches a branded transactional email through Medusa's Notification Module (`Modules.NOTIFICATION`)
 * when available, or directly via `NotificationResendProviderService` in lightweight unit containers,
 * and logs non-PII delivery metadata in `IntegrationLog`.
 */
export async function dispatchHaldenEmail(
  container: MedusaContainer,
  input: DispatchHaldenEmailInput
): Promise<DispatchHaldenEmailResult> {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER, {
    allowUnregistered: true,
  }) as { info?: (m: string) => void; warn?: (m: string) => void } | undefined

  const rendered = renderHaldenEmailTemplate(input.template, input.data)
  const recipient = (
    input.override_to ??
    process.env.RESEND_TEST_OVERRIDE_TO ??
    input.to
  ).trim()

  const useCustomTransport = Boolean(input.fetchImpl || input.apiKey)
  const notificationService = !useCustomTransport
    ? (container.resolve<INotificationModuleService>(Modules.NOTIFICATION, {
        allowUnregistered: true,
      }) as INotificationModuleService | null)
    : null

  let notificationId: string | null = null
  let providerLabel: DispatchHaldenEmailResult["provider"] =
    notificationService ? "notification_module" : "resend"
  let sent = false
  let skippedReason: string | undefined
  let errorMsg: string | undefined

  try {
    if (notificationService?.createNotifications) {
      const created = await notificationService.createNotifications({
        to: recipient,
        channel: "email",
        template: input.template,
        data: input.data,
        trigger_type: input.operation,
        resource_id: input.entity_id,
        resource_type: input.entity_type,
        ...(input.idempotency_key
          ? { idempotency_key: input.idempotency_key }
          : {}),
      })
      const record = Array.isArray(created) ? created[0] : created
      notificationId = record?.id ?? record?.external_id ?? null
      sent = Boolean(
        notificationId && !String(notificationId).startsWith("local_skipped_")
      )
      if (!sent) {
        skippedReason =
          "RESEND_API_KEY not configured (and Mailpit offline); email skipped safely."
      }
    } else {
      const directProvider = new NotificationResendProviderService(
        { logger: logger as never },
        {
          apiKey: input.apiKey,
          fetchImpl: input.fetchImpl,
          testOverrideTo: input.override_to,
        }
      )
      const directResult = await directProvider.send({
        to: recipient,
        channel: "email",
        template: input.template,
        data: input.data,
      })
      notificationId = directResult.id ?? null
      if (String(notificationId ?? "").startsWith("mailpit_")) {
        providerLabel = "mailpit"
        sent = true
      } else if (String(notificationId ?? "").startsWith("local_skipped_")) {
        sent = false
        skippedReason =
          "RESEND_API_KEY is not configured; email skipped in local mode."
      } else {
        sent = Boolean(notificationId)
      }
    }
  } catch (err) {
    errorMsg = err instanceof Error ? err.message : String(err)
    logger?.warn?.(
      `[EmailDispatcher] Failed dispatching '${input.template}' (${input.entity_id}): ${errorMsg}`
    )
  }

  try {
    const integration = container.resolve<IntegrationModuleService>(
      INTEGRATION_MODULE,
      { allowUnregistered: true }
    )
    if (integration) {
      await integration.createIntegrationLogs({
        provider: "resend",
        operation: input.operation,
        entity_type: input.entity_type,
        entity_id: input.entity_id,
        status: sent ? "success" : skippedReason ? "skipped" : "failed",
        attempts: 1,
        error_message: errorMsg ?? skippedReason ?? null,
        payload: {
          template: input.template,
          transport: providerLabel,
          notification_id: notificationId,
        },
        synced_at: new Date(),
      })
    }
  } catch {
    // Non-fatal: logging failures must not block transactional workflows
  }

  return {
    sent,
    channel: "email",
    provider: providerLabel,
    notification_id: notificationId,
    recipient,
    subject: rendered.subject,
    ...(skippedReason ? { skipped_reason: skippedReason } : {}),
    ...(errorMsg ? { error: errorMsg } : {}),
  }
}
