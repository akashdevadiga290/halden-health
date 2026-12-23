import type {
  Logger,
  ProviderSendNotificationDTO,
  ProviderSendNotificationResultsDTO,
} from "@medusajs/framework/types"
import {
  AbstractNotificationProviderService,
  MedusaError,
} from "@medusajs/framework/utils"
import {
  sendResendEmail,
  type ResendSendParams,
} from "../integration/resend-client"
import type { AdapterFetchLike } from "../integration/resilience"
import { sendViaMailpitSmtp, type MailpitSmtpResult } from "./smtp-mailpit"
import { renderHaldenEmailTemplate } from "./templates"

export const RESEND_NOTIFICATION_IDENTIFIER = "resend"

export type NotificationResendOptions = {
  channels?: string[]
  apiKey?: string
  from?: string
  testOverrideTo?: string
  teamAllowedEmails?: string[]
  smtpHost?: string
  smtpPort?: number
  fetchImpl?: AdapterFetchLike
  smtpSender?: (params: {
    host?: string
    port?: number
    from: string
    to: string
    subject: string
    text: string
    html: string
  }) => Promise<MailpitSmtpResult>
}

type InjectedDependencies = {
  logger?: Logger
}

/**
 * Resolves the safe outbound target recipient when using Resend's test domain,
 * restricting live external sends to configured team addresses / test override.
 */
export function resolveTeamSafeResendRecipient(params: {
  requestedTo: string
  overrideTo?: string
  teamAllowedEmails?: string[]
}): {
  recipient: string | null
  redirectedFrom: string | null
  blockedReason?: string
} {
  const cleanTo = params.requestedTo.trim()
  if (!cleanTo) {
    return {
      recipient: null,
      redirectedFrom: null,
      blockedReason: "Recipient address is empty.",
    }
  }

  const override = (
    params.overrideTo ??
    process.env.RESEND_TEST_OVERRIDE_TO ??
    ""
  ).trim()
  const rawAllowed = params.teamAllowedEmails ??
    (process.env.RESEND_TEAM_ALLOWED_EMAILS ?? "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)

  if (rawAllowed.length > 0) {
    if (rawAllowed.includes(cleanTo.toLowerCase())) {
      return { recipient: cleanTo, redirectedFrom: null }
    }
    if (override) {
      return { recipient: override, redirectedFrom: cleanTo }
    }
    return {
      recipient: null,
      redirectedFrom: cleanTo,
      blockedReason: `Recipient '${cleanTo}' is outside RESEND_TEAM_ALLOWED_EMAILS in test-domain mode.`,
    }
  }

  if (override && override.toLowerCase() !== cleanTo.toLowerCase()) {
    return { recipient: override, redirectedFrom: cleanTo }
  }

  return { recipient: cleanTo, redirectedFrom: null }
}

/**
 * Medusa Notification Module provider sending transactional emails via Resend in
 * staging/production (restricted to team addresses on the test domain) and via local
 * Mailpit SMTP during local development.
 */
export default class NotificationResendProviderService extends AbstractNotificationProviderService {
  static identifier = RESEND_NOTIFICATION_IDENTIFIER

  protected logger_: Logger | undefined
  protected options_: NotificationResendOptions

  constructor(
    { logger }: InjectedDependencies,
    options: NotificationResendOptions = {}
  ) {
    super()
    this.logger_ = logger
    this.options_ = options
  }

  /**
   * Sends an email notification via Resend (when configured and team-allowed) or local
   * Mailpit SMTP, rendering Halden Health branded templates when `template` is supplied.
   */
  async send(
    notification: ProviderSendNotificationDTO
  ): Promise<ProviderSendNotificationResultsDTO> {
    const content = (
      notification as ProviderSendNotificationDTO & {
        content?: { subject?: string; html?: string; text?: string }
      }
    ).content

    const rendered = renderHaldenEmailTemplate(
      notification.template ?? "default",
      (notification.data ?? {}) as Record<string, unknown>
    )
    const subject = content?.subject?.trim() || rendered.subject
    const html = content?.html?.trim() || rendered.html
    const text = content?.text?.trim() || rendered.text
    const from = (
      notification.from?.trim() ||
      this.options_.from ||
      process.env.EMAIL_FROM ||
      "Halden Health <no-reply@haldenhealth.local>"
    ).trim()

    const smtpSender = this.options_.smtpSender ?? sendViaMailpitSmtp
    const smtpHost = (
      this.options_.smtpHost ??
      process.env.SMTP_HOST ??
      ""
    ).trim()
    const smtpPort = Number(
      this.options_.smtpPort ?? process.env.SMTP_PORT ?? 1025
    )

    const apiKey = (
      this.options_.apiKey ??
      process.env.RESEND_API_KEY ??
      ""
    ).trim()
    const teamCheck = resolveTeamSafeResendRecipient({
      requestedTo: notification.to ?? "",
      overrideTo: this.options_.testOverrideTo,
      teamAllowedEmails: this.options_.teamAllowedEmails,
    })

    // Local development without Resend API key (or non-team recipient blocked from test domain) -> Mailpit SMTP
    if (!apiKey || !teamCheck.recipient) {
      if (smtpHost) {
        const mailpitRes = await smtpSender({
          host: smtpHost,
          port: smtpPort,
          from,
          to: notification.to,
          subject,
          text,
          html,
        })
        if (mailpitRes.sent) {
          this.logger_?.info(
            `[Mailpit] Sent template '${notification.template}' to ${notification.to} (${mailpitRes.message_id})`
          )
          return { id: mailpitRes.message_id ?? `mailpit_${Date.now()}` }
        }
        this.logger_?.warn(
          `[Mailpit] Unavailable (${mailpitRes.error}); email logged non-fatally for template '${notification.template}'.`
        )
      }

      this.logger_?.info(
        `[NotificationResend] Skipped live Resend send (${
          teamCheck.blockedReason ?? "RESEND_API_KEY unset"
        }); template '${notification.template}' rendered safely.`
      )
      return { id: `local_skipped_${Date.now()}` }
    }

    const emailPayload: ResendSendParams = {
      from,
      to: [teamCheck.recipient],
      subject: teamCheck.redirectedFrom
        ? `[To: ${teamCheck.redirectedFrom}] ${subject}`
        : subject,
      html,
      text,
    }

    const resendRes = await sendResendEmail(emailPayload, {
      apiKey,
      fetchImpl: this.options_.fetchImpl,
    })

    if (!resendRes.sent) {
      // Fall back to local Mailpit in non-production if Resend outage occurs
      if (process.env.NODE_ENV !== "production" && smtpHost) {
        const mailpitFallback = await smtpSender({
          host: smtpHost,
          port: smtpPort,
          from,
          to: teamCheck.recipient,
          subject: emailPayload.subject,
          text,
          html,
        })
        if (mailpitFallback.sent) {
          this.logger_?.warn(
            `[NotificationResend] Resend failed (${resendRes.error}); fell back to Mailpit SMTP.`
          )
          return {
            id: mailpitFallback.message_id ?? `mailpit_${Date.now()}`,
          }
        }
      }

      throw new MedusaError(
        MedusaError.Types.UNEXPECTED_STATE,
        `Resend notification failed: ${resendRes.error ?? "unknown error"}`
      )
    }

    if (process.env.EMAIL_LOCAL_MIRROR === "true" && smtpHost) {
      await smtpSender({
        host: smtpHost,
        port: smtpPort,
        from,
        to: teamCheck.recipient,
        subject: emailPayload.subject,
        text,
        html,
      }).catch(() => undefined)
    }

    return { id: resendRes.message_id ?? `resend_${Date.now()}` }
  }
}
