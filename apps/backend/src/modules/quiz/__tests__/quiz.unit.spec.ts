/// <reference types="jest" />
import { asValue } from "@medusajs/framework/awilix"
import type { MedusaResponse } from "@medusajs/framework/http"
import {
  ContainerRegistrationKeys,
  createMedusaContainer,
} from "@medusajs/framework/utils"
import { GET as getStoreQuizCurrent } from "../../../api/store/quiz/current/route"
import { GET as getStoreQuizRegimen } from "../../../api/store/quiz/responses/[id]/regimen/route"
import { POST as postStoreQuizSaveLink } from "../../../api/store/quiz/responses/[id]/save-link/route"
import { POST as postStoreQuizLink } from "../../../api/store/quiz/responses/link/route"
import { POST as postStoreQuizResponses } from "../../../api/store/quiz/responses/route"
import { GET as getStoreQuizResume } from "../../../api/store/quiz/resume/route"
import handleQuizCustomerCreated from "../../../subscribers/quiz-customer-linked"
import { RECOMMENDATION_RULES_DATA } from "../../../scripts/seed-data/recommendation-rules"
import { INTEGRATION_MODULE } from "../../integration"
import { PRIVACY_MODULE } from "../../privacy"
import { SAFETY_MODULE } from "../../safety"
import { seedSafetyInteractionRules } from "../../safety/seed"
import {
  decryptQuizAnswers,
  encryptQuizAnswers,
  QUIZ_MODULE,
  sendQuizResumeEmail,
} from "../index"
import { seedQuizCatalogAndRules } from "../seed"

/**
 * Builds an in-memory Medusa container double wiring Privacy, Safety, Quiz, and Integration
 * modules while capturing every logger line, audit log, and integration log for leak checks.
 */
function createQuizTestHarness() {
  const loggerCalls: Array<{ level: string; args: unknown[] }> = []
  const captureLogger =
    (level: string) =>
    (...args: unknown[]) => {
      loggerCalls.push({ level, args })
    }

  let seq = 1
  const nextId = (prefix: string) => `${prefix}_${seq++}`

  const consentStore = new Map<string, Record<string, unknown>>()
  const auditStore: Array<Record<string, unknown>> = []
  const integrationLogs: Array<Record<string, unknown>> = []

  const quizStore = new Map<string, Record<string, unknown>>()
  const questionStore = new Map<string, Record<string, unknown>>()
  const optionStore = new Map<string, Record<string, unknown>>()
  const recRuleStore = new Map<string, Record<string, unknown>>()
  const responseStore = new Map<string, Record<string, unknown>>()
  const regimenStore = new Map<string, Record<string, unknown>>()
  const safetyRuleStore = new Map<string, Record<string, unknown>>()

  const customerMetadata = new Map<string, Record<string, unknown>>()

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

  const privacyService = {
    createConsentRecords: async (
      data: Record<string, unknown> | Array<Record<string, unknown>>
    ) => {
      if (Array.isArray(data)) {
        return data.map((item) => {
          const record = { id: nextId("cons"), ...item }
          consentStore.set(String(record.id), record)
          return record
        })
      }
      const record = { id: nextId("cons"), ...data }
      consentStore.set(String(record.id), record)
      return record
    },
    retrieveConsentRecord: async (id: string) => {
      const found = consentStore.get(id)
      if (!found) {
        throw new Error(`ConsentRecord '${id}' not found`)
      }
      return found
    },
    listConsentRecords: async (filters: Record<string, unknown> = {}) =>
      Array.from(consentStore.values()).filter((r) => matchesFilter(r, filters)),
    updateConsentRecords: async (data: Record<string, unknown>) => {
      const existing = consentStore.get(String(data.id))
      if (!existing) {
        throw new Error(`ConsentRecord '${data.id}' not found`)
      }
      const updated = { ...existing, ...data }
      consentStore.set(String(data.id), updated)
      return updated
    },
    createAuditLogs: async (data: Record<string, unknown>) => {
      const record = { id: nextId("aud"), ...data }
      auditStore.push(record)
      return record
    },
  }

  const integrationService = {
    createIntegrationLogs: async (data: Record<string, unknown>) => {
      const record = { id: nextId("ilog"), ...data }
      integrationLogs.push(record)
      return record
    },
  }

  const safetyService = {
    listInteractionRules: async (filters: Record<string, unknown> = {}) =>
      Array.from(safetyRuleStore.values()).filter((r) =>
        matchesFilter(r, filters)
      ),
    createInteractionRules: async (
      data: Record<string, unknown> | Array<Record<string, unknown>>
    ) => {
      if (Array.isArray(data)) {
        return data.map((item) => {
          const record: Record<string, unknown> = {
            id: nextId("srule"),
            ...item,
          }
          safetyRuleStore.set(String(record.code), record)
          return record
        })
      }
      const record: Record<string, unknown> = { id: nextId("srule"), ...data }
      safetyRuleStore.set(String(record.code), record)
      return record
    },
    updateInteractionRules: async (data: Record<string, unknown>) => {
      const existing = Array.from(safetyRuleStore.values()).find(
        (r) => r.id === data.id
      )
      if (!existing) {
        throw new Error(`Safety rule '${data.id}' not found`)
      }
      const updated: Record<string, unknown> = { ...existing, ...data }
      safetyRuleStore.set(String(updated.code), updated)
      return updated
    },
  }

  const quizService = {
    listQuizzes: async (filters: Record<string, unknown> = {}) =>
      Array.from(quizStore.values()).filter((r) => matchesFilter(r, filters)),
    createQuizzes: async (data: Record<string, unknown>) => {
      const record = { id: nextId("quiz"), ...data }
      quizStore.set(String(record.id), record)
      return record
    },
    updateQuizzes: async (data: Record<string, unknown>) => {
      const existing = quizStore.get(String(data.id))
      const updated = { ...existing, ...data }
      quizStore.set(String(data.id), updated)
      return updated
    },
    listQuestions: async (
      filters: Record<string, unknown> = {},
      config?: { relations?: string[] }
    ) => {
      const rows = Array.from(questionStore.values()).filter((r) =>
        matchesFilter(r, filters)
      )
      if (!config?.relations?.includes("options")) {
        return rows
      }
      return rows.map((q) => ({
        ...q,
        options: Array.from(optionStore.values()).filter(
          (opt) => opt.question_id === q.id
        ),
      }))
    },
    createQuestions: async (data: Record<string, unknown>) => {
      const record = { id: nextId("qst"), ...data }
      questionStore.set(String(record.id), record)
      return record
    },
    updateQuestions: async (data: Record<string, unknown>) => {
      const existing = questionStore.get(String(data.id))
      const updated = { ...existing, ...data }
      questionStore.set(String(data.id), updated)
      return updated
    },
    listOptions: async (filters: Record<string, unknown> = {}) =>
      Array.from(optionStore.values()).filter((r) => matchesFilter(r, filters)),
    createOptions: async (data: Record<string, unknown>) => {
      const record = { id: nextId("qopt"), ...data }
      optionStore.set(String(record.id), record)
      return record
    },
    updateOptions: async (data: Record<string, unknown>) => {
      const existing = optionStore.get(String(data.id))
      const updated = { ...existing, ...data }
      optionStore.set(String(data.id), updated)
      return updated
    },
    listRecommendationRules: async (filters: Record<string, unknown> = {}) =>
      Array.from(recRuleStore.values()).filter((r) => matchesFilter(r, filters)),
    createRecommendationRules: async (data: Record<string, unknown>) => {
      const record = { id: nextId("recr"), ...data }
      recRuleStore.set(String(record.id), record)
      return record
    },
    updateRecommendationRules: async (data: Record<string, unknown>) => {
      const existing = recRuleStore.get(String(data.id))
      const updated = { ...existing, ...data }
      recRuleStore.set(String(data.id), updated)
      return updated
    },
    createQuizResponses: async (data: Record<string, unknown>) => {
      const record = { id: nextId("qresp"), ...data }
      responseStore.set(String(record.id), record)
      return record
    },
    retrieveQuizResponse: async (id: string) => {
      const found = responseStore.get(id)
      if (!found) {
        throw new Error(`QuizResponse '${id}' not found`)
      }
      return found
    },
    listQuizResponses: async (filters: Record<string, unknown> = {}) =>
      Array.from(responseStore.values()).filter((r) =>
        matchesFilter(r, filters)
      ),
    updateQuizResponses: async (data: Record<string, unknown>) => {
      const existing = responseStore.get(String(data.id))
      if (!existing) {
        throw new Error(`QuizResponse '${data.id}' not found`)
      }
      const updated = { ...existing, ...data }
      responseStore.set(String(data.id), updated)
      return updated
    },
    listRegimen: async (filters: Record<string, unknown> = {}) =>
      Array.from(regimenStore.values()).filter((r) => matchesFilter(r, filters)),
    createRegimen: async (data: Record<string, unknown>) => {
      const record = { id: nextId("regm"), ...data }
      regimenStore.set(String(record.id), record)
      return record
    },
    updateRegimen: async (data: Record<string, unknown>) => {
      const existing = regimenStore.get(String(data.id))
      const updated = { ...existing, ...data }
      regimenStore.set(String(data.id), updated)
      return updated
    },
  }

  const queryGraph = {
    graph: async ({
      entity,
      filters,
    }: {
      entity: string
      filters?: { id?: string | string[] }
    }) => {
      if (entity === "customer" && typeof filters?.id === "string") {
        const meta = customerMetadata.get(filters.id)
        return { data: meta ? [{ id: filters.id, metadata: meta }] : [] }
      }
      return { data: [] }
    },
  }

  const container = createMedusaContainer()
  container.register({
    [ContainerRegistrationKeys.LOGGER]: asValue({
      info: captureLogger("info"),
      warn: captureLogger("warn"),
      error: captureLogger("error"),
      debug: captureLogger("debug"),
    }),
    [ContainerRegistrationKeys.QUERY]: asValue(queryGraph),
    [PRIVACY_MODULE]: asValue(privacyService),
    [INTEGRATION_MODULE]: asValue(integrationService),
    [SAFETY_MODULE]: asValue(safetyService),
    [QUIZ_MODULE]: asValue(quizService),
  })

  return {
    container,
    loggerCalls,
    consentStore,
    auditStore,
    integrationLogs,
    responseStore,
    regimenStore,
    customerMetadata,
  }
}

/**
 * Helper to invoke Express-style Medusa route handlers and capture status + JSON body.
 */
function createMockRes() {
  const out = {
    statusCode: 200,
    body: undefined as unknown,
  }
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

describe("Encrypted quiz responses, consent records, branching, and regimen engine", () => {
  it("encrypts and decrypts answers with AES-256-GCM and rejects tampered ciphertexts", () => {
    const sample = {
      age_range: "30_44",
      ranked_goals: ["sleep", "stress"],
      medications: ["blood_thinners"],
    }

    const encrypted = encryptQuizAnswers(
      sample,
      "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
    )

    expect(encrypted.alg).toBe("aes-256-gcm")
    expect(JSON.stringify(encrypted)).not.toContain("blood_thinners")
    expect(JSON.stringify(encrypted)).not.toContain("sleep")

    const decrypted = decryptQuizAnswers(
      encrypted,
      "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
    )
    expect(decrypted).toEqual(sample)

    expect(() =>
      decryptQuizAnswers(
        { ...encrypted, ciphertext: "AAAA" },
        "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
      )
    ).toThrow()
  })

  it("enforces explicit consent before storing answers and blocks withdrawn consent", async () => {
    const harness = createQuizTestHarness()
    await seedSafetyInteractionRules(harness.container)
    await seedQuizCatalogAndRules(harness.container)

    const { res: r1 } = createMockRes()
    await expect(
      postStoreQuizResponses(
        {
          scope: harness.container,
          headers: {},
          ip: "127.0.0.1",
          validatedBody: {
            anonymous_id: "anon_no_consent",
            answers: { age_range: "30_44", ranked_goals: ["sleep"] },
          },
        } as never,
        r1
      )
    ).rejects.toMatchObject({
      message: expect.stringMatching(/Explicit consent/i),
    })

    expect(harness.responseStore.size).toBe(0)

    // Record valid explicit consent via submission
    const { res: r2, out: out2 } = createMockRes()
    await postStoreQuizResponses(
      {
        scope: harness.container,
        headers: { "user-agent": "HaldenJest/1.0" },
        ip: "10.0.0.5",
        validatedBody: {
          anonymous_id: "anon_valid_1",
          consent: {
            accepted: true,
            purpose: "health_quiz_processing",
            version: "2026-12-01",
          },
          answers: {
            age_range: "30_44",
            sex: "female",
            diet: "omnivore",
            ranked_goals: ["sleep", "energy"],
            sleep_pattern: "trouble_winding_down",
            energy_pattern: "indoor_desk_schedule",
            medications: ["none"],
            conditions: ["none"],
            allergies: ["none"],
            preferred_format: "capsule",
            monthly_budget: "balanced_40_80",
          },
        },
      } as never,
      r2
    )

    expect(out2.statusCode).toBe(201)
    const body = out2.body as {
      response_id: string
      consent_id: string
      status: string
    }
    expect(body.consent_id).toBeTruthy()
    const savedConsent = harness.consentStore.get(body.consent_id)
    expect(savedConsent?.purpose).toBe("health_quiz_processing")
    expect(savedConsent?.version).toBe("2026-12-01")
    expect(savedConsent?.given_at).toBeInstanceOf(Date)

    // Withdraw consent and ensure updates using that consent_id fail immediately
    harness.consentStore.set(body.consent_id, {
      ...savedConsent,
      withdrawn_at: new Date(),
    })

    const { res: r3 } = createMockRes()
    await expect(
      postStoreQuizResponses(
        {
          scope: harness.container,
          headers: {},
          validatedBody: {
            response_id: body.response_id,
            anonymous_id: "anon_valid_1",
            consent_id: body.consent_id,
            answers: { monthly_budget: "essential_under_30" },
          },
        } as never,
        r3
      )
    ).rejects.toMatchObject({
      message: expect.stringMatching(/Consent has been withdrawn/i),
    })
  })

  it("applies branching rules: selected goal deep-dives, pregnancy relevance, vegan filter, and under-18 stop", async () => {
    const harness = createQuizTestHarness()
    await seedSafetyInteractionRules(harness.container)
    const seedSummary = await seedQuizCatalogAndRules(harness.container)
    expect(seedSummary.question_count).toBe(20)
    expect(seedSummary.rule_count).toBe(RECOMMENDATION_RULES_DATA.length)

    // 1. Male user picking only "sleep" & "focus" sees ONLY those 2 deep-dives and NO pregnancy question
    const { res: resMale, out: outMale } = createMockRes()
    await getStoreQuizCurrent(
      {
        scope: harness.container,
        validatedQuery: {
          age_range: "30_44",
          sex: "male",
          goals: "sleep,focus",
        },
      } as never,
      resMale
    )
    const maleKeys = (
      (outMale.body as { questions: Array<{ key: string }> }).questions ?? []
    ).map((q) => q.key)
    expect(maleKeys).toContain("sleep_pattern")
    expect(maleKeys).toContain("focus_pattern")
    expect(maleKeys).not.toContain("energy_pattern")
    expect(maleKeys).not.toContain("gut_pattern")
    expect(maleKeys).not.toContain("pregnant_or_breastfeeding")

    // 2. Female user age 30-44 sees pregnancy question
    const { res: resFemale, out: outFemale } = createMockRes()
    await getStoreQuizCurrent(
      {
        scope: harness.container,
        validatedQuery: {
          age_range: "30_44",
          sex: "female",
          goals: "energy",
        },
      } as never,
      resFemale
    )
    const femaleKeys = (
      (outFemale.body as { questions: Array<{ key: string }> }).questions ?? []
    ).map((q) => q.key)
    expect(femaleKeys).toContain("pregnant_or_breastfeeding")
    expect(femaleKeys).toContain("energy_pattern")

    // 3. Under-18 submission immediately halts quiz with empty regimen items
    const { res: resU18, out: outU18 } = createMockRes()
    await postStoreQuizResponses(
      {
        scope: harness.container,
        headers: {},
        validatedBody: {
          anonymous_id: "anon_u18",
          consent: { accepted: true },
          answers: {
            age_range: "under_18",
            ranked_goals: ["focus"],
          },
        },
      } as never,
      resU18
    )
    const u18Body = outU18.body as {
      status: string
      under_18_blocked: boolean
      regimen: { under_18_blocked: boolean; items: unknown[] }
    }
    expect(u18Body.status).toBe("stopped_under_18")
    expect(u18Body.under_18_blocked).toBe(true)
    expect(u18Body.regimen.items).toHaveLength(0)

    // 4. Vegan hides fish-oil / gelatin AND Safety rules filter blood thinners BEFORE recommendation scoring
    const { res: resVegan, out: outVegan } = createMockRes()
    await postStoreQuizResponses(
      {
        scope: harness.container,
        headers: {},
        validatedBody: {
          anonymous_id: "anon_vegan_bt",
          consent: { accepted: true },
          answers: {
            age_range: "30_44",
            sex: "female",
            diet: "vegan",
            ranked_goals: ["focus", "healthy-ageing", "sleep"],
            focus_pattern: "low_oily_fish_intake",
            ageing_pattern: "bone_mineral_maintenance",
            sleep_pattern: "trouble_winding_down",
            medications: ["blood_thinners"],
            conditions: ["none"],
            allergies: ["none"],
            monthly_budget: "comprehensive_80_plus",
          },
        },
      } as never,
      resVegan
    )

    const veganBody = outVegan.body as {
      response_id: string
      regimen: {
        items: Array<{ sku: string; reasons: string[] }>
        removed_for_safety: Array<{ sku: string; reasons: string[] }>
        excluded_by_diet_count: number
      }
    }
    expect(veganBody.regimen.items.length).toBeGreaterThanOrEqual(2)
    expect(veganBody.regimen.items.length).toBeLessThanOrEqual(4)
    expect(veganBody.regimen.excluded_by_diet_count).toBeGreaterThan(0)

    const selectedSkus = veganBody.regimen.items.map((i) => i.sku)
    // Fish oil Omega-3 (FOC-04) is excluded (vegan), bone support K2 (AGE-03) excluded (blood thinners)
    expect(selectedSkus).not.toContain("FOC-04")
    expect(selectedSkus).not.toContain("AGE-03")
    // Verify via GET /store/quiz/responses/:id/regimen too
    const { res: resReg, out: outReg } = createMockRes()
    await getStoreQuizRegimen(
      {
        scope: harness.container,
        params: { id: veganBody.response_id },
        headers: { "x-anonymous-id": "anon_vegan_bt" },
        validatedQuery: {},
      } as never,
      resReg
    )
    const regFetch = outReg.body as { items: Array<{ sku: string }> }
    expect(regFetch.items.map((i) => i.sku)).toEqual(selectedSkus)
  })

  it("supports save-and-resume expiring link, anonymous-to-customer linking, and zero answer leaks in logs", async () => {
    const harness = createQuizTestHarness()
    await seedSafetyInteractionRules(harness.container)
    await seedQuizCatalogAndRules(harness.container)

    // Save partial quiz progress + trigger save-and-resume link email
    const { res: resSave, out: outSave } = createMockRes()
    await postStoreQuizResponses(
      {
        scope: harness.container,
        headers: {},
        validatedBody: {
          anonymous_id: "anon_resume_user",
          consent: { accepted: true },
          current_step: 2,
          complete: false,
          save_and_resume: true,
          resume_email: "alice@example.com",
          answers: {
            age_range: "30_44",
            sex: "female",
            diet: "omnivore",
            ranked_goals: ["stress", "sleep"],
            medications: ["thyroid_medication"],
          },
        },
      } as never,
      resSave
    )

    const saveBody = outSave.body as {
      response_id: string
      status: string
      resume_email: { resume_url: string; expires_at: string }
    }
    expect(saveBody.status).toBe("in_progress")
    expect(saveBody.resume_email.resume_url).toContain("?resume=")

    // Verify encrypted_answers stored in responseStore contains ciphertext, not raw answers
    const storedResp = harness.responseStore.get(saveBody.response_id)
    expect(JSON.stringify(storedResp?.encrypted_answers)).not.toContain(
      "thyroid_medication"
    )

    // Extract token from generated resume_url and resume via GET /store/quiz/resume
    const token = new URL(saveBody.resume_email.resume_url).searchParams.get(
      "token"
    )
    const resumeToken = new URL(
      saveBody.resume_email.resume_url
    ).searchParams.get("resume")
    expect(resumeToken ?? token).toBeTruthy()

    const { res: resResume, out: outResume } = createMockRes()
    await getStoreQuizResume(
      {
        scope: harness.container,
        validatedQuery: { token: resumeToken! },
      } as never,
      resResume
    )
    const resumed = outResume.body as {
      response_id: string
      answers: { medications: string[] }
    }
    expect(resumed.response_id).toBe(saveBody.response_id)
    expect(resumed.answers.medications).toEqual(["thyroid_medication"])

    // Test Resend email mock sending via save-link + expired token rejection
    const capturedEmailPayloads: string[] = []
    const emailResult = await sendQuizResumeEmail(
      harness.container,
      {
        response_id: saveBody.response_id,
        recipient_email: "alice@example.com",
        resume_token: "sample_tok_123",
        expires_at: new Date(Date.now() + 3600_000),
      },
      {
        apiKey: "re_test_mock_key",
        fetchImpl: async (_url, init) => {
          capturedEmailPayloads.push(String(init?.body ?? ""))
          return new Response(JSON.stringify({ id: "email_msg_1" }), {
            status: 200,
          })
        },
      }
    )
    expect(emailResult.sent).toBe(true)
    expect(capturedEmailPayloads[0]).not.toContain("thyroid_medication")

    const { res: resLinkEp, out: outLinkEp } = createMockRes()
    await postStoreQuizSaveLink(
      {
        scope: harness.container,
        params: { id: saveBody.response_id },
        headers: { "x-anonymous-id": "anon_resume_user" },
        validatedBody: { email: "alice@example.com" },
      } as never,
      resLinkEp
    )
    const linkEpBody = outLinkEp.body as { resume_url: string }
    const freshToken = new URL(linkEpBody.resume_url).searchParams.get("resume")
    expect(freshToken).toBeTruthy()

    // Force expiration on stored response and verify resume rejects it
    harness.responseStore.set(saveBody.response_id, {
      ...harness.responseStore.get(saveBody.response_id),
      resume_token_expires_at: new Date(Date.now() - 60_000),
    })

    const { res: resExpired } = createMockRes()
    await expect(
      getStoreQuizResume(
        {
          scope: harness.container,
          validatedQuery: { token: freshToken! },
        } as never,
        resExpired
      )
    ).rejects.toMatchObject({
      message: expect.stringMatching(/expired/i),
    })

    // Trigger anonymous -> customer linking on sign-up event AND explicit link endpoint
    harness.customerMetadata.set("cus_alice_1", {
      anonymous_id: "anon_resume_user",
    })
    await handleQuizCustomerCreated({
      event: { name: "customer.created", data: { id: "cus_alice_1" } },
      container: harness.container,
    } as never)

    const afterSignUp = harness.responseStore.get(saveBody.response_id)
    expect(afterSignUp?.customer_id).toBe("cus_alice_1")
    const linkedConsentAfterSignUp = harness.consentStore.get(
      String(afterSignUp?.consent_id)
    )
    expect(linkedConsentAfterSignUp?.customer_id).toBe("cus_alice_1")

    // Verify explicit POST /store/quiz/responses/link on a separate anonymous response + consent
    const { res: resAnon2, out: outAnon2 } = createMockRes()
    await postStoreQuizResponses(
      {
        scope: harness.container,
        headers: {},
        validatedBody: {
          anonymous_id: "anon_direct_link",
          consent: { accepted: true },
          answers: { age_range: "30_44", ranked_goals: ["sleep"] },
        },
      } as never,
      resAnon2
    )
    const anon2Body = outAnon2.body as { response_id: string }

    const { res: resLinkAcct, out: outLinkAcct } = createMockRes()
    await postStoreQuizLink(
      {
        scope: harness.container,
        auth_context: { actor_type: "customer", actor_id: "cus_bob_2" },
        validatedBody: { anonymous_id: "anon_direct_link" },
      } as never,
      resLinkAcct
    )
    const linkResult = outLinkAcct.body as {
      linked_response_ids: string[]
      linked_consent_count: number
    }
    expect(linkResult.linked_response_ids).toContain(anon2Body.response_id)
    expect(linkResult.linked_consent_count).toBeGreaterThanOrEqual(1)

    // Strict check: ZERO quiz answers in logs, AuditLog, or IntegrationLog
    const allLogBlobs = JSON.stringify({
      loggerCalls: harness.loggerCalls,
      auditStore: harness.auditStore,
      integrationLogs: harness.integrationLogs,
    })
    expect(allLogBlobs).not.toContain("thyroid_medication")
    expect(allLogBlobs).not.toContain("trouble_winding_down")
    expect(allLogBlobs).not.toContain("blood_thinners")
  })
})
