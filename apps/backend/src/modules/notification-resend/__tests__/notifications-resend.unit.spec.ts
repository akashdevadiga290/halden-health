/// <reference types="jest" />
import { asValue } from "@medusajs/framework/awilix"
import {
  ContainerRegistrationKeys,
  createMedusaContainer,
  Modules,
} from "@medusajs/framework/utils"
import { runSubscriptionRenewalReminderJob } from "../../../jobs/subscription-renewal-reminders"
import handleOrderPlacedNotification from "../../../subscribers/order-placed-notification"
import {
  requestCustomerMagicLinkWorkflow,
  verifyCustomerMagicLinkWorkflow,
} from "../../../workflows/auth/magic-link"
import { sendQuizPlanWorkflow } from "../../../workflows/quiz"
import {
  cancelSubscriptionWorkflow,
  pauseSubscriptionWorkflow,
  resumeSubscriptionWorkflow,
} from "../../../workflows/subscription"
import { INTEGRATION_MODULE } from "../../integration"
import { PRIVACY_MODULE } from "../../privacy"
import { QUIZ_MODULE } from "../../quiz"
import { SUBSCRIPTION_MODULE } from "../../subscription"
import { sendSubscriptionPaymentFailedEmail } from "../../subscription/notifications"
import NotificationResendProviderService, {
  resolveTeamSafeResendRecipient,
} from "../service"
import {
  renderHaldenEmailTemplate,
  type HaldenEmailTemplateId,
} from "../templates"

/**
 * Unit test suite verifying the Medusa Resend notification provider, Mailpit local dev
 * fallback, team-address test-domain restrictions, branded templates, and every email trigger.
 */
describe("Notification Resend Provider, Mailpit Fallback, & All Branded Emails", () => {
  const noopLogger = {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  }

  /**
   * 1. Simple branded HTML + plain-text templates across all 9 required scenarios
   */
  it("renders all 9 branded Halden Health templates with expected links and contents", () => {
    const cases: Array<{
      template: HaldenEmailTemplateId
      data: Record<string, unknown>
      expectText: string
    }> = [
      {
        template: "order-placed",
        data: {
          display_id: 1042,
          currency_code: "usd",
          total: 74,
          items: [{ title: "Magnesium Glycinate 400", sku: "SLP-01", quantity: 1 }],
          order_url: "http://localhost:8000/account/orders/ord_1",
        },
        expectText: "1042",
      },
      {
        template: "auth-sign-in-link",
        data: {
          sign_in_url: "http://localhost:8000/account/magic-link?token=ml_abc",
          expires_in_minutes: 15,
        },
        expectText: "15 minutes",
      },
      {
        template: "quiz-plan",
        data: {
          headline_summary: "Sleep & Calm 2-product plan",
          items: [
            {
              title: "Magnesium Glycinate 400",
              daily_timing: "evening",
              reasons: ["Supports deep sleep onset."],
            },
          ],
          plan_url: "http://localhost:8000/quiz/results?response_id=qresp_1",
        },
        expectText: "Sleep &amp; Calm 2-product plan",
      },
      {
        template: "quiz-resume",
        data: {
          resume_url: "http://localhost:8000/quiz?resume=tok_123",
          expires_at: "2026-12-30T00:00:00.000Z",
        },
        expectText: "Resume your quiz",
      },
      {
        template: "subscription-renewal-reminder",
        data: {
          next_renewal_at: "Fri, 18 Dec 2026 09:00:00 GMT",
          amount: 38,
          currency_code: "usd",
          items: [{ title: "Omega-3 EPA/DHA", sku: "HRT-01", quantity: 1 }],
          edit_url: "http://localhost:8000/account/subscriptions/sub_1",
        },
        expectText: "Omega-3 EPA/DHA",
      },
      {
        template: "subscription-payment-failed",
        data: {
          subscription_id: "sub_1",
          status: "past_due",
          amount: 38,
          currency_code: "usd",
          reason: "card_declined",
          update_payment_url:
            "http://localhost:8000/account/subscriptions/sub_1?action=update-payment",
        },
        expectText: "Update payment method",
      },
      {
        template: "subscription-paused",
        data: {
          subscription_id: "sub_1",
          pause_until: "Sun, 17 Jan 2027 00:00:00 GMT",
          manage_url: "http://localhost:8000/account/subscriptions/sub_1",
        },
        expectText: "Sun, 17 Jan 2027",
      },
      {
        template: "subscription-resumed",
        data: {
          subscription_id: "sub_1",
          next_renewal_at: "Wed, 20 Jan 2027 00:00:00 GMT",
          manage_url: "http://localhost:8000/account/subscriptions/sub_1",
        },
        expectText: "Wed, 20 Jan 2027",
      },
      {
        template: "subscription-cancelled",
        data: {
          subscription_id: "sub_1",
          reason: "Too much stock on hand",
          manage_url: "http://localhost:8000/account/subscriptions/sub_1",
        },
        expectText: "Too much stock on hand",
      },
    ]

    for (const c of cases) {
      const rendered = renderHaldenEmailTemplate(c.template, c.data)
      expect(rendered.subject.length).toBeGreaterThan(5)
      expect(rendered.html).toContain("HALDEN HEALTH")
      expect(rendered.html).toContain(c.expectText)
      expect(rendered.text.length).toBeGreaterThan(15)
    }
  })

  /**
   * 2. Test-domain team restriction + Resend API + Mailpit local SMTP fallback
   */
  it("routes live Resend only to team/override addresses and uses Mailpit when API key is unset", async () => {
    const teamRedirect = resolveTeamSafeResendRecipient({
      requestedTo: "external-prospect@gmail.com",
      overrideTo: "team@haldenhealth.local",
      teamAllowedEmails: ["founder@haldenhealth.local", "team@haldenhealth.local"],
    })
    expect(teamRedirect.recipient).toBe("team@haldenhealth.local")
    expect(teamRedirect.redirectedFrom).toBe("external-prospect@gmail.com")

    const blocked = resolveTeamSafeResendRecipient({
      requestedTo: "external-prospect@gmail.com",
      overrideTo: "",
      teamAllowedEmails: ["founder@haldenhealth.local"],
    })
    expect(blocked.recipient).toBeNull()

    // Resend provider sends live when API key is set and recipient allowed
    const capturedBodies: Array<Record<string, unknown>> = []
    const liveProvider = new NotificationResendProviderService(
      { logger: noopLogger as never },
      {
        apiKey: "re_test_live_team",
        from: "Halden Health <no-reply@haldenhealth.local>",
        testOverrideTo: "team@haldenhealth.local",
        fetchImpl: async (_url, init) => {
          capturedBodies.push(
            JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>
          )
          return new Response(JSON.stringify({ id: "re_msg_team_1" }), {
            status: 200,
          })
        },
      }
    )
    const liveOut = await liveProvider.send({
      to: "prospect@example.com",
      channel: "email",
      template: "order-placed",
      data: { display_id: 77, total: 50, currency_code: "usd" },
    })
    expect(liveOut.id).toBe("re_msg_team_1")
    expect(capturedBodies[0]?.to).toEqual(["team@haldenhealth.local"])
    expect(String(capturedBodies[0]?.subject)).toContain("[To: prospect@example.com]")

    // Local dev without RESEND_API_KEY falls back cleanly to Mailpit SMTP
    const mailpitSent: Array<{ to: string; subject: string }> = []
    const localProvider = new NotificationResendProviderService(
      { logger: noopLogger as never },
      {
        apiKey: "",
        smtpHost: "localhost",
        smtpPort: 1025,
        smtpSender: async (params) => {
          mailpitSent.push({ to: params.to, subject: params.subject })
          return { sent: true, message_id: "mailpit_msg_9" }
        },
      }
    )
    const mailpitOut = await localProvider.send({
      to: "localdev@haldenhealth.local",
      channel: "email",
      template: "auth-sign-in-link",
      data: {
        sign_in_url: "http://localhost:8000/account/magic-link?token=ml_1",
      },
    })
    expect(mailpitOut.id).toBe("mailpit_msg_9")
    expect(mailpitSent[0]?.to).toBe("localdev@haldenhealth.local")
  })

  /**
   * 3. End-to-end orchestration: Order confirmation, Magic sign-in link, Quiz plan email,
   *    3-day renewal reminder job, and subscription pause/resume/cancel/failed emails
   */
  it("dispatches order confirmation, magic sign-in link, quiz plan, 3-day reminders, and subscription lifecycle emails", async () => {
    const notificationsSent: Array<{
      to: string
      template: string
      data: Record<string, unknown>
      idempotency_key?: string
    }> = []
    const integrationLogs: Array<Record<string, unknown>> = []
    const auditLogs: Array<Record<string, unknown>> = []
    const subEvents: Array<Record<string, unknown>> = []

    const baseNow = new Date("2026-12-14T10:00:00.000Z")
    const inTwoDays = new Date("2026-12-16T10:00:00.000Z")
    const inFiveDays = new Date("2026-12-19T10:00:00.000Z")

    const subs = new Map<string, Record<string, unknown>>([
      [
        "sub_rem_due",
        {
          id: "sub_rem_due",
          customer_id: "cus_email_1",
          currency_code: "usd",
          status: "active",
          cadence_days: 30,
          next_renewal_at: inTwoDays,
          prepaid_until: null,
          pause_until: null,
          metadata: {},
          items: [
            {
              id: "subi_1",
              title: "Magnesium Glycinate 400",
              sku: "SLP-01",
              quantity: 1,
              price_rule: { unit_price: 38 },
            },
          ],
          events: [],
        },
      ],
      [
        "sub_rem_far",
        {
          id: "sub_rem_far",
          customer_id: "cus_email_1",
          currency_code: "usd",
          status: "active",
          cadence_days: 30,
          next_renewal_at: inFiveDays,
          prepaid_until: null,
          pause_until: null,
          metadata: {},
          items: [],
          events: [],
        },
      ],
    ])

    const cacheStore = new Map<string, unknown>()
    const container = createMedusaContainer()
    container.register({
      [ContainerRegistrationKeys.LOGGER]: asValue(noopLogger),
      [ContainerRegistrationKeys.QUERY]: asValue({
        graph: async ({
          entity,
          filters,
        }: {
          entity: string
          filters?: { id?: string; email?: string }
        }) => {
          if (entity === "order" && filters?.id === "ord_email_1") {
            return {
              data: [
                {
                  id: "ord_email_1",
                  display_id: 2026,
                  email: "customer@haldenhealth.local",
                  currency_code: "usd",
                  total: 74,
                  items: [
                    {
                      title: "Magnesium Glycinate 400",
                      variant_sku: "SLP-01",
                      quantity: 2,
                    },
                  ],
                },
              ],
            }
          }
          if (entity === "customer") {
            return {
              data: [
                {
                  id: "cus_email_1",
                  email: "customer@haldenhealth.local",
                  first_name: "Maya",
                  last_name: "Rao",
                },
              ],
            }
          }
          return { data: [] }
        },
      }),
      [Modules.CACHE]: asValue({
        set: async (k: string, v: unknown) => {
          cacheStore.set(k, v)
        },
        get: async (k: string) => cacheStore.get(k) ?? null,
        invalidate: async (k: string) => {
          cacheStore.delete(k)
        },
      }),
      [Modules.NOTIFICATION]: asValue({
        createNotifications: async (input: {
          to: string
          template: string
          data: Record<string, unknown>
          idempotency_key?: string
        }) => {
          notificationsSent.push(input)
          return { id: `noti_${notificationsSent.length}`, external_id: "re_ok" }
        },
      }),
      [INTEGRATION_MODULE]: asValue({
        createIntegrationLogs: async (row: Record<string, unknown>) => {
          integrationLogs.push(row)
          return row
        },
      }),
      [PRIVACY_MODULE]: asValue({
        createAuditLogs: async (row: Record<string, unknown>) => {
          auditLogs.push(row)
          return row
        },
      }),
      [QUIZ_MODULE]: asValue({
        retrieveQuizResponse: async () => ({
          id: "qresp_plan_1",
          customer_id: "cus_email_1",
          anonymous_id: null,
        }),
        listRegimen: async () => [
          {
            id: "regm_plan_1",
            response_id: "qresp_plan_1",
            headline_summary: "Evening Sleep & Calm Protocol",
            items: [
              {
                sku: "SLP-01",
                title: "Magnesium Glycinate 400",
                daily_timing: "evening",
                reasons: ["Supports restful sleep onset."],
              },
            ],
          },
        ],
      }),
      [SUBSCRIPTION_MODULE]: asValue({
        listSubscriptions: async (filters: Record<string, unknown>) => {
          const idNotIn = (filters.id as { $nin?: string[] } | undefined)?.$nin ?? []
          return Array.from(subs.values()).filter((s) => {
            if (idNotIn.includes(String(s.id))) {
              return false
            }
            const nextDt = new Date(String(s.next_renewal_at)).getTime()
            return (
              nextDt > baseNow.getTime() &&
              nextDt <= baseNow.getTime() + 3 * 24 * 60 * 60 * 1000
            )
          })
        },
        retrieveSubscription: async (id: string) => subs.get(id)!,
        updateSubscriptions: async (patch: Record<string, unknown>) => {
          const updated = { ...subs.get(String(patch.id)), ...patch }
          subs.set(String(patch.id), updated)
          return updated
        },
        createSubscriptionEvents: async (ev: Record<string, unknown>) => {
          subEvents.push(ev)
          return ev
        },
      }),
    })

    // A. Order confirmation subscriber
    await handleOrderPlacedNotification({
      event: { data: { id: "ord_email_1" } },
      container,
    } as never)
    expect(notificationsSent.some((n) => n.template === "order-placed")).toBe(true)

    // B. Magic sign-in link (single-use consumption)
    const magicReq = await requestCustomerMagicLinkWorkflow(container).run({
      input: { email: "customer@haldenhealth.local" },
    })
    const magicToken = new URL(magicReq.result.sign_in_url).searchParams.get(
      "token"
    )!
    expect(magicToken).toMatch(/^ml_/)
    expect(
      notificationsSent.some((n) => n.template === "auth-sign-in-link")
    ).toBe(true)

    const verified = await verifyCustomerMagicLinkWorkflow(container).run({
      input: { token: magicToken },
    })
    expect(verified.result.token.split(".").length).toBe(3)
    expect(verified.result.customer.id).toBe("cus_email_1")

    // Replay of consumed single-use magic link must fail
    await expect(
      verifyCustomerMagicLinkWorkflow(container).run({
        input: { token: magicToken },
      })
    ).rejects.toMatchObject({
      message: expect.stringMatching(/invalid or has expired/i),
    })

    // C. Quiz plan email
    const planEmailRes = await sendQuizPlanWorkflow(container).run({
      input: {
        response_id: "qresp_plan_1",
        email: "customer@haldenhealth.local",
        customer_id: "cus_email_1",
      },
    })
    expect(planEmailRes.result.sent).toBe(true)
    expect(notificationsSent.some((n) => n.template === "quiz-plan")).toBe(true)

    // D. 3-day renewal reminder job + idempotency
    const remRun1 = await runSubscriptionRenewalReminderJob(container, {
      now: baseNow,
    })
    expect(remRun1.scanned).toBe(1)
    expect(remRun1.sent).toBe(1)
    const reminderNoti = notificationsSent.find(
      (n) => n.template === "subscription-renewal-reminder"
    )
    expect(reminderNoti).toBeDefined()
    expect(
      (reminderNoti?.data.items as Array<{ title: string }>)[0]?.title
    ).toBe("Magnesium Glycinate 400")
    expect(String(reminderNoti?.data.edit_url)).toContain(
      "/account/subscriptions/sub_rem_due"
    )
    expect(subEvents.some((e) => e.event_type === "renewal_reminder_sent")).toBe(
      true
    )

    // Re-running job in same 3-day window must skip (idempotent)
    const remRun2 = await runSubscriptionRenewalReminderJob(container, {
      now: baseNow,
    })
    expect(remRun2.sent).toBe(0)
    expect(remRun2.skipped).toBe(1)

    // E. Payment failed + Subscription Paused / Resumed / Cancelled notifications
    await sendSubscriptionPaymentFailedEmail(container, {
      subscription_id: "sub_rem_due",
      customer_id: "cus_email_1",
      customer_email: "customer@haldenhealth.local",
      status: "past_due",
      retry_count: 1,
      next_retry_at: new Date("2026-12-17T10:00:00.000Z"),
      amount: 38,
      currency_code: "usd",
      reason: "insufficient_funds",
    })
    expect(
      notificationsSent.some(
        (n) => n.template === "subscription-payment-failed"
      )
    ).toBe(true)

    await pauseSubscriptionWorkflow(container).run({
      input: {
        subscription_id: "sub_rem_due",
        customer_id: "cus_email_1",
        pause_until: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
      },
    })
    expect(
      notificationsSent.some((n) => n.template === "subscription-paused")
    ).toBe(true)

    await resumeSubscriptionWorkflow(container).run({
      input: {
        subscription_id: "sub_rem_due",
        customer_id: "cus_email_1",
      },
    })
    expect(
      notificationsSent.some((n) => n.template === "subscription-resumed")
    ).toBe(true)

    await cancelSubscriptionWorkflow(container).run({
      input: {
        subscription_id: "sub_rem_due",
        customer_id: "cus_email_1",
        save_action: "confirm",
        reason: "Switching plans",
      },
    })
    expect(
      notificationsSent.some((n) => n.template === "subscription-cancelled")
    ).toBe(true)
    expect(integrationLogs.length).toBeGreaterThanOrEqual(7)
    expect(auditLogs.some((l) => l.action === "auth.magic_link_verified")).toBe(
      true
    )
  })
})
