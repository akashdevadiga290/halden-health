/// <reference types="jest" />
import { asValue } from "@medusajs/framework/awilix"
import type { MedusaResponse } from "@medusajs/framework/http"
import {
  ContainerRegistrationKeys,
  createMedusaContainer,
  Modules,
} from "@medusajs/framework/utils"
import { GET as getAdminMePermissions } from "../../api/admin/me/permissions/route"
import { GET as getAdminQuizResponses } from "../../api/admin/quiz/responses/route"
import { GET as getAdminSupportQuizAccess } from "../../api/admin/quiz/responses/[id]/support-access/route"
import { POST as assignAdminUserRole } from "../../api/admin/rbac/users/[id]/role/route"
import {
  DELETE as deleteAdminSafetyRule,
  POST as updateAdminSafetyRule,
} from "../../api/admin/safety/rules/[id]/route"
import {
  GET as listAdminSafetyRules,
  POST as createAdminSafetyRule,
} from "../../api/admin/safety/rules/route"
import { POST as postAdminSubCredit } from "../../api/admin/subscriptions/[id]/credit/route"
import { POST as postAdminSubPause } from "../../api/admin/subscriptions/[id]/pause/route"
import { POST as postAdminSubSkip } from "../../api/admin/subscriptions/[id]/skip/route"
import {
  PRIVACY_MODULE,
  QUIZ_CONFIG_ROLES,
  QUIZ_RESPONSE_VIEWER_ROLES,
  requireAdminRoles,
  SCIENCE_EDITOR_ROLES,
  SUPPORT_SUBSCRIPTION_ROLES,
} from "../../modules/privacy"
import { QUIZ_MODULE } from "../../modules/quiz"
import { encryptQuizAnswers } from "../../modules/quiz/encryption"
import { SAFETY_MODULE } from "../../modules/safety"
import { SUBSCRIPTION_MODULE } from "../../modules/subscription"

/**
 * Builds an in-memory container wiring Privacy (AuditLog + RBAC lookup), Subscription CRUD,
 * Quiz responses + Regimen, Safety InteractionRules, and Admin Users.
 */
function createAdminExtensionsHarness() {
  let seq = 1
  const nextId = (prefix: string) => `${prefix}_${seq++}`

  const users = new Map<string, Record<string, unknown>>([
    [
      "usr_super_1",
      { id: "usr_super_1", email: "admin@halden.local", metadata: { role: "super_admin" } },
    ],
    [
      "usr_support_1",
      {
        id: "usr_support_1",
        email: "support@halden.local",
        metadata: { role: "support_agent" },
      },
    ],
    [
      "usr_science_1",
      {
        id: "usr_science_1",
        email: "science@halden.local",
        metadata: { role: "science_editor" },
      },
    ],
  ])

  const subscriptions = new Map<string, Record<string, unknown>>([
    [
      "sub_admin_1",
      {
        id: "sub_admin_1",
        customer_id: "cus_1",
        region_id: "reg_us",
        currency_code: "usd",
        status: "active",
        cadence_days: 30,
        next_renewal_at: new Date("2026-06-01T10:00:00.000Z"),
        payment_provider: "pp_stripe_stripe",
        metadata: { credit_balance: 5 },
      },
    ],
  ])
  const subItems: Array<Record<string, unknown>> = [
    {
      id: "subi_1",
      subscription_id: "sub_admin_1",
      title: "Magnesium Glycinate 400",
      sku: "SLP-01",
      quantity: 1,
    },
  ]
  const subEvents: Array<Record<string, unknown>> = []
  const auditLogs: Array<Record<string, unknown>> = []

  const responses = new Map<string, Record<string, unknown>>([
    [
      "qresp_sup_1",
      {
        id: "qresp_sup_1",
        quiz_id: "quiz_1",
        quiz_version: 1,
        customer_id: "cus_1",
        consent_id: "cons_1",
        status: "completed",
        current_step: 6,
        encrypted_answers: encryptQuizAnswers({
          age_range: "30_44",
          ranked_goals: ["sleep"],
          medications: ["blood_thinners"],
        }),
        completed_at: new Date("2026-05-01T12:00:00.000Z"),
      },
    ],
  ])

  const regimens = new Map<string, Record<string, unknown>>([
    [
      "regm_sup_1",
      {
        id: "regm_sup_1",
        response_id: "qresp_sup_1",
        headline_summary: "Your 2-product sleep plan.",
        items: [
          {
            sku: "SLP-01",
            title: "Magnesium Glycinate 400",
            daily_timing: "evening",
            reasons: ["Targeted evening magnesium glycinate for sleep support."],
            matched_rules: ["REC-01", "REC-41"],
          },
        ],
        removed_for_safety: [
          {
            sku: "AGE-03",
            title: "Bone Support",
            reasons: ["Vitamin K2 conflicts with blood thinners."],
          },
        ],
        safety_notices: [],
      },
    ],
  ])

  const safetyRules = new Map<string, Record<string, unknown>>()

  const matchesFilter = (
    row: Record<string, unknown>,
    filters: Record<string, unknown> = {}
  ) =>
    Object.entries(filters).every(([key, expected]) => {
      if (expected === undefined) {
        return true
      }
      return row[key] === expected
    })

  const hydrateSub = (sub: Record<string, unknown>) => ({
    ...sub,
    items: subItems.filter((i) => i.subscription_id === sub.id),
    events: subEvents.filter((e) => e.subscription_id === sub.id),
  })

  const container = createMedusaContainer()
  container.register({
    [ContainerRegistrationKeys.LOGGER]: asValue({
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
      debug: jest.fn(),
    }),
    [ContainerRegistrationKeys.QUERY]: asValue({
      graph: async ({
        entity,
        filters,
      }: {
        entity: string
        filters?: { id?: string }
      }) => {
        if (entity === "user" && filters?.id) {
          const u = users.get(filters.id)
          return { data: u ? [u] : [] }
        }
        if (entity === "user") {
          return { data: Array.from(users.values()) }
        }
        return { data: [] }
      },
    }),
    [Modules.USER]: asValue({
      updateUsers: async (updates: Array<{ id: string; metadata: Record<string, unknown> }>) => {
        for (const u of updates) {
          const existing = users.get(u.id)
          if (existing) {
            users.set(u.id, { ...existing, metadata: u.metadata })
          }
        }
        return updates
      },
    }),
    [PRIVACY_MODULE]: asValue({
      createAuditLogs: async (data: Record<string, unknown>) => {
        const record = { id: nextId("alog"), ...data }
        auditLogs.push(record)
        return record
      },
    }),
    [SUBSCRIPTION_MODULE]: asValue({
      retrieveSubscription: async (id: string) => hydrateSub(subscriptions.get(id)!),
      updateSubscriptions: async (data: Record<string, unknown>) => {
        const updated = { ...subscriptions.get(String(data.id)), ...data }
        subscriptions.set(String(data.id), updated)
        return hydrateSub(updated)
      },
      createSubscriptionEvents: async (data: Record<string, unknown>) => {
        const ev = { id: nextId("subev"), ...data }
        subEvents.push(ev)
        return ev
      },
    }),
    [QUIZ_MODULE]: asValue({
      listAndCountQuizResponses: async () => {
        const rows = Array.from(responses.values())
        return [rows, rows.length]
      },
      retrieveQuizResponse: async (id: string) => responses.get(id)!,
      listRegimen: async (filters: Record<string, unknown> = {}) =>
        Array.from(regimens.values()).filter((r) => matchesFilter(r, filters)),
    }),
    [SAFETY_MODULE]: asValue({
      listInteractionRules: async (filters: Record<string, unknown> = {}) =>
        Array.from(safetyRules.values()).filter((r) =>
          matchesFilter(r, filters)
        ),
      retrieveInteractionRule: async (id: string) => safetyRules.get(id)!,
      createInteractionRules: async (data: Record<string, unknown>) => {
        const rec = { id: nextId("srule"), ...data }
        safetyRules.set(String(rec.id), rec)
        return rec
      },
      updateInteractionRules: async (data: Record<string, unknown>) => {
        const updated = { ...safetyRules.get(String(data.id)), ...data }
        safetyRules.set(String(data.id), updated)
        return updated
      },
      deleteInteractionRules: async (id: string) => {
        safetyRules.delete(id)
      },
    }),
  })

  return { container, users, subscriptions, subEvents, auditLogs, safetyRules }
}

/**
 * Helper to create a mock MedusaResponse capturing status and JSON payload.
 */
function createMockRes() {
  const out = { statusCode: 200, body: undefined as unknown }
  const res = {
    status(code: number) {
      out.statusCode = code
      return this
    },
    json(payload: unknown) {
      out.body = payload
      return this
    },
  } as unknown as MedusaResponse
  return { res, out }
}

describe("Admin extensions: RBAC, subscription actions, support quiz viewer, and interaction rules", () => {
  it("enforces support_agent role permissions cleanly via RBAC middleware fallback", async () => {
    const harness = createAdminExtensionsHarness()

    // 1. support_agent can access subscription routes & quiz response viewer
    const supportGuardSub = requireAdminRoles(SUPPORT_SUBSCRIPTION_ROLES)
    const supportNextSub = jest.fn()
    await supportGuardSub(
      {
        scope: harness.container,
        method: "POST",
        originalUrl: "/admin/subscriptions/sub_admin_1/skip",
        auth_context: { actor_id: "usr_support_1" },
      } as never,
      createMockRes().res,
      supportNextSub
    )
    expect(supportNextSub).toHaveBeenCalled()

    const viewerGuard = requireAdminRoles(QUIZ_RESPONSE_VIEWER_ROLES)
    const supportNextViewer = jest.fn()
    await viewerGuard(
      {
        scope: harness.container,
        method: "GET",
        originalUrl: "/admin/quiz/responses/qresp_sup_1/support-access",
        auth_context: { actor_id: "usr_support_1" },
      } as never,
      createMockRes().res,
      supportNextViewer
    )
    expect(supportNextViewer).toHaveBeenCalled()

    // 2. super_admin WITHOUT support_agent role is denied 403 on quiz response viewer
    const superAdminDeny = createMockRes()
    const superAdminNext = jest.fn()
    await viewerGuard(
      {
        scope: harness.container,
        method: "GET",
        originalUrl: "/admin/quiz/responses",
        auth_context: { actor_id: "usr_super_1" },
      } as never,
      superAdminDeny.res,
      superAdminNext
    )
    expect(superAdminNext).not.toHaveBeenCalled()
    expect(superAdminDeny.out.statusCode).toBe(403)

    // 3. support_agent is denied 403 on Quiz Config and Science/Safety editors
    const quizCfgGuard = requireAdminRoles(QUIZ_CONFIG_ROLES)
    const denyCfg = createMockRes()
    await quizCfgGuard(
      {
        scope: harness.container,
        method: "POST",
        originalUrl: "/admin/quiz",
        auth_context: { actor_id: "usr_support_1" },
      } as never,
      denyCfg.res,
      jest.fn()
    )
    expect(denyCfg.out.statusCode).toBe(403)

    const scienceGuard = requireAdminRoles(SCIENCE_EDITOR_ROLES)
    const denyScience = createMockRes()
    await scienceGuard(
      {
        scope: harness.container,
        method: "POST",
        originalUrl: "/admin/safety/rules",
        auth_context: { actor_id: "usr_support_1" },
      } as never,
      denyScience.res,
      jest.fn()
    )
    expect(denyScience.out.statusCode).toBe(403)
    expect(harness.auditLogs.some((l) => l.action === "auth.rbac_denied")).toBe(
      true
    )

    // 4. GET /admin/me/permissions + role reassignment
    const permRes = createMockRes()
    await getAdminMePermissions(
      {
        scope: harness.container,
        auth_context: { actor_id: "usr_support_1" },
      } as never,
      permRes.res
    )
    expect(
      (permRes.out.body as { permissions: { can_view_quiz_responses: boolean } })
        .permissions.can_view_quiz_responses
    ).toBe(true)

    const roleRes = createMockRes()
    await assignAdminUserRole(
      {
        scope: harness.container,
        params: { id: "usr_science_1" },
        auth_context: { actor_id: "usr_super_1" },
        validatedBody: { role: "support_agent" },
      } as never,
      roleRes.res
    )
    expect((roleRes.out.body as { role: string }).role).toBe("support_agent")

    // 5. Prevent self-demotion from super_admin so operators cannot lock themselves out
    await expect(
      assignAdminUserRole(
        {
          scope: harness.container,
          params: { id: "usr_super_1" },
          auth_context: { actor_id: "usr_super_1" },
          validatedBody: { role: "support_agent" },
        } as never,
        createMockRes().res
      )
    ).rejects.toThrow(/cannot demote your own account/i)
  })

  it("supports admin subscription skip, pause, and credit actions with event & audit logging", async () => {
    const harness = createAdminExtensionsHarness()

    // Skip
    const skipRes = createMockRes()
    await postAdminSubSkip(
      {
        scope: harness.container,
        params: { id: "sub_admin_1" },
        auth_context: { actor_id: "usr_support_1" },
      } as never,
      skipRes.res
    )
    expect((skipRes.out.body as { subscription: { status: string } }).subscription.status).toBe("skipped")

    // Credit
    const creditRes = createMockRes()
    await postAdminSubCredit(
      {
        scope: harness.container,
        params: { id: "sub_admin_1" },
        auth_context: { actor_id: "usr_support_1" },
        validatedBody: { amount: 12.5, reason: "Carrier delay goodwill credit" },
      } as never,
      creditRes.res
    )
    const creditedSub = (creditRes.out.body as {
      subscription: { metadata: { credit_balance: number }; events: Array<{ event_type: string }> }
    }).subscription
    expect(creditedSub.metadata.credit_balance).toBe(17.5)
    expect(creditedSub.events.map((e) => e.event_type)).toContain("credited")

    // Pause
    const pauseRes = createMockRes()
    const futurePause = new Date(Date.now() + 14 * 86400_000).toISOString()
    await postAdminSubPause(
      {
        scope: harness.container,
        params: { id: "sub_admin_1" },
        auth_context: { actor_id: "usr_support_1" },
        validatedBody: { pause_until: futurePause },
      } as never,
      pauseRes.res
    )
    expect((pauseRes.out.body as { subscription: { status: string } }).subscription.status).toBe("paused")

    expect(harness.auditLogs.map((l) => l.action)).toEqual(
      expect.arrayContaining(["subscription.skipped", "subscription.credited", "subscription.paused"])
    )
  })

  it("lists quiz responses without answers, logs support views to AuditLog, and includes product reasons", async () => {
    const harness = createAdminExtensionsHarness()

    const listRes = createMockRes()
    await getAdminQuizResponses(
      { scope: harness.container, query: {} } as never,
      listRes.res
    )
    expect(JSON.stringify(listRes.out.body)).not.toContain("blood_thinners")

    const viewRes = createMockRes()
    await getAdminSupportQuizAccess(
      {
        scope: harness.container,
        params: { id: "qresp_sup_1" },
        auth_context: { actor_id: "usr_support_1" },
        validatedQuery: { reason: "Ticket #881 regimen review" },
      } as never,
      viewRes.res
    )
    const payload = viewRes.out.body as {
      answers: { medications: string[] }
      regimen: {
        items: Array<{ sku: string; reasons: string[]; matched_rules: string[] }>
        removed_for_safety: Array<{ sku: string; reasons: string[] }>
      }
    }
    expect(payload.answers.medications).toEqual(["blood_thinners"])
    expect(payload.regimen.items[0].sku).toBe("SLP-01")
    expect(payload.regimen.items[0].reasons[0]).toContain("magnesium")
    expect(payload.regimen.removed_for_safety[0].sku).toBe("AGE-03")

    const auditEntry = harness.auditLogs.find(
      (l) => l.action === "support.quiz_answers_accessed"
    )
    expect(auditEntry).toBeDefined()
    expect(JSON.stringify(auditEntry)).not.toContain("blood_thinners")
  })

  it("creates, lists, updates, and deletes Safety InteractionRules with AuditLog recording", async () => {
    const harness = createAdminExtensionsHarness()

    const createRes = createMockRes()
    await createAdminSafetyRule(
      {
        scope: harness.container,
        auth_context: { actor_id: "usr_science_1" },
        validatedBody: {
          code: "INT-99",
          ingredient_slug: "ashwagandha",
          trigger_type: "condition",
          trigger_code: "thyroid_medication",
          severity: "caution",
          headline: "Monitor thyroid dosing alongside ashwagandha",
          plain_reason: "Ashwagandha may influence thyroid hormone levels.",
          guidance: "Discuss monitoring with your clinician.",
          is_active: true,
        },
      } as never,
      createRes.res
    )
    const created = (createRes.out.body as { rule: { id: string; code: string } })
      .rule
    expect(created.code).toBe("INT-99")

    const listRes = createMockRes()
    await listAdminSafetyRules(
      { scope: harness.container, validatedQuery: { limit: 50, offset: 0 } } as never,
      listRes.res
    )
    expect((listRes.out.body as { count: number }).count).toBe(1)

    const updRes = createMockRes()
    await updateAdminSafetyRule(
      {
        scope: harness.container,
        params: { id: created.id },
        auth_context: { actor_id: "usr_science_1" },
        validatedBody: {
          code: "INT-99",
          ingredient_slug: "ashwagandha",
          trigger_type: "condition",
          trigger_code: "thyroid_medication",
          severity: "exclude",
          headline: "Updated severity",
          plain_reason: "Updated clinical reason.",
          guidance: "Consult clinician.",
          is_active: true,
        },
      } as never,
      updRes.res
    )
    expect(
      (updRes.out.body as { rule: { severity: string } }).rule.severity
    ).toBe("exclude")

    const delRes = createMockRes()
    await deleteAdminSafetyRule(
      {
        scope: harness.container,
        params: { id: created.id },
        auth_context: { actor_id: "usr_science_1" },
      } as never,
      delRes.res
    )
    expect(harness.safetyRules.size).toBe(0)
    expect(harness.auditLogs.map((l) => l.action)).toEqual(
      expect.arrayContaining([
        "admin.safety.rule_created",
        "admin.safety.rule_updated",
        "admin.safety.rule_deleted",
      ])
    )
  })
})
