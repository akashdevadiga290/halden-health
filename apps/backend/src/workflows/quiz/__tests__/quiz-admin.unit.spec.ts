/// <reference types="jest" />
import { asValue } from "@medusajs/framework/awilix"
import type { MedusaResponse } from "@medusajs/framework/http"
import {
  ContainerRegistrationKeys,
  createMedusaContainer,
} from "@medusajs/framework/utils"
import { POST as postAdminQuizUpdate } from "../../../api/admin/quiz/[id]/route"
import {
  DELETE as deleteAdminQuizQuestion,
  POST as postAdminQuizQuestionUpdate,
} from "../../../api/admin/quiz/questions/[id]/route"
import {
  GET as getAdminQuizQuestions,
  POST as postAdminQuizQuestionCreate,
} from "../../../api/admin/quiz/questions/route"
import {
  GET as getAdminQuizOverview,
  POST as postAdminQuizVersion,
} from "../../../api/admin/quiz/route"
import {
  DELETE as deleteAdminQuizRule,
  POST as postAdminQuizRuleUpdate,
} from "../../../api/admin/quiz/rules/[id]/route"
import {
  GET as getAdminQuizRules,
  POST as postAdminQuizRuleCreate,
} from "../../../api/admin/quiz/rules/route"
import { PRIVACY_MODULE } from "../../../modules/privacy"
import { QUIZ_MODULE } from "../../../modules/quiz"
import { encryptQuizAnswers } from "../../../modules/quiz/encryption"
import { seedQuizCatalogAndRules } from "../../../modules/quiz/seed"

/**
 * Builds an in-memory container wiring Privacy + Quiz CRUD (including delete & listAndCount methods)
 * to verify Admin Quiz version cloning, question/option CRUD, rule CRUD, and privacy isolation.
 */
function createQuizAdminHarness() {
  let seq = 1
  const nextId = (prefix: string) => `${prefix}_${seq++}`

  const quizStore = new Map<string, Record<string, unknown>>()
  const questionStore = new Map<string, Record<string, unknown>>()
  const optionStore = new Map<string, Record<string, unknown>>()
  const ruleStore = new Map<string, Record<string, unknown>>()
  const responseStore = new Map<string, Record<string, unknown>>()
  const regimenStore = new Map<string, Record<string, unknown>>()
  const consentStore = new Map<string, Record<string, unknown>>()
  const auditLogs: Array<Record<string, unknown>> = []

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

  const deleteByIds = (
    store: Map<string, Record<string, unknown>>,
    ids: string | string[]
  ) => {
    const arr = Array.isArray(ids) ? ids : [ids]
    for (const id of arr) {
      store.delete(id)
    }
  }

  const quizService = {
    listQuizzes: async (filters: Record<string, unknown> = {}) =>
      Array.from(quizStore.values())
        .filter((r) => matchesFilter(r, filters))
        .sort((a, b) => Number(b.version) - Number(a.version)),
    retrieveQuiz: async (id: string) => {
      const found = quizStore.get(id)
      if (!found) {
        throw new Error(`Quiz '${id}' not found`)
      }
      return found
    },
    createQuizzes: async (data: Record<string, unknown>) => {
      const record = { id: nextId("quiz"), ...data }
      quizStore.set(String(record.id), record)
      return record
    },
    updateQuizzes: async (data: Record<string, unknown>) => {
      const updated = { ...quizStore.get(String(data.id)), ...data }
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
    retrieveQuestion: async (id: string) => {
      const found = questionStore.get(id)
      if (!found) {
        throw new Error(`Question '${id}' not found`)
      }
      return found
    },
    createQuestions: async (data: Record<string, unknown>) => {
      const record = { id: nextId("qst"), ...data }
      questionStore.set(String(record.id), record)
      return record
    },
    updateQuestions: async (data: Record<string, unknown>) => {
      const updated = { ...questionStore.get(String(data.id)), ...data }
      questionStore.set(String(data.id), updated)
      return updated
    },
    deleteQuestions: async (ids: string | string[]) => {
      deleteByIds(questionStore, ids)
    },
    listOptions: async (filters: Record<string, unknown> = {}) =>
      Array.from(optionStore.values()).filter((r) => matchesFilter(r, filters)),
    createOptions: async (data: Record<string, unknown>) => {
      const record = { id: nextId("qopt"), ...data }
      optionStore.set(String(record.id), record)
      return record
    },
    updateOptions: async (data: Record<string, unknown>) => {
      const updated = { ...optionStore.get(String(data.id)), ...data }
      optionStore.set(String(data.id), updated)
      return updated
    },
    deleteOptions: async (ids: string | string[]) => {
      deleteByIds(optionStore, ids)
    },
    listRecommendationRules: async (filters: Record<string, unknown> = {}) =>
      Array.from(ruleStore.values()).filter((r) => matchesFilter(r, filters)),
    listAndCountRecommendationRules: async (
      filters: Record<string, unknown> = {}
    ) => {
      const rows = Array.from(ruleStore.values()).filter((r) =>
        matchesFilter(r, filters)
      )
      return [rows, rows.length]
    },
    retrieveRecommendationRule: async (id: string) => {
      const found = ruleStore.get(id)
      if (!found) {
        throw new Error(`Rule '${id}' not found`)
      }
      return found
    },
    createRecommendationRules: async (data: Record<string, unknown>) => {
      const record = { id: nextId("recr"), ...data }
      ruleStore.set(String(record.id), record)
      return record
    },
    updateRecommendationRules: async (data: Record<string, unknown>) => {
      const updated = { ...ruleStore.get(String(data.id)), ...data }
      ruleStore.set(String(data.id), updated)
      return updated
    },
    deleteRecommendationRules: async (ids: string | string[]) => {
      deleteByIds(ruleStore, ids)
    },
    listAndCountQuizResponses: async (filters: Record<string, unknown> = {}) => {
      const rows = Array.from(responseStore.values()).filter((r) =>
        matchesFilter(r, filters)
      )
      return [rows, rows.length]
    },
    listAndCountRegimen: async (filters: Record<string, unknown> = {}) => {
      const rows = Array.from(regimenStore.values()).filter((r) =>
        matchesFilter(r, filters)
      )
      return [rows, rows.length]
    },
  }

  const privacyService = {
    listAndCountConsentRecords: async (
      filters: Record<string, unknown> = {}
    ) => {
      const rows = Array.from(consentStore.values()).filter((r) =>
        matchesFilter(r, filters)
      )
      return [rows, rows.length]
    },
    createAuditLogs: async (data: Record<string, unknown>) => {
      const record = { id: nextId("aud"), ...data }
      auditLogs.push(record)
      return record
    },
  }

  const container = createMedusaContainer()
  container.register({
    [ContainerRegistrationKeys.LOGGER]: asValue({
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
      debug: jest.fn(),
    }),
    [PRIVACY_MODULE]: asValue(privacyService),
    [QUIZ_MODULE]: asValue(quizService),
  })

  return {
    container,
    quizStore,
    questionStore,
    ruleStore,
    responseStore,
    consentStore,
    auditLogs,
  }
}

/**
 * Helper to create a mock HTTP response object for testing Admin route handlers.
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

describe("Admin Quiz Configuration APIs", () => {
  it("loads overview without exposing encrypted customer answers and clones/activates versions", async () => {
    const harness = createQuizAdminHarness()
    const seedInfo = await seedQuizCatalogAndRules(harness.container)

    harness.consentStore.set("cons_1", { id: "cons_1" })
    harness.responseStore.set("qresp_secret", {
      id: "qresp_secret",
      encrypted_answers: encryptQuizAnswers({
        medications: ["warfarin_secret_test"],
      }),
    })

    const { res: resGet, out: outGet } = createMockRes()
    await getAdminQuizOverview(
      { scope: harness.container, query: {} } as never,
      resGet
    )

    const serialized = JSON.stringify(outGet.body)
    expect(serialized).not.toContain("warfarin_secret_test")
    expect(serialized).not.toContain("encrypted_answers")

    const overview = outGet.body as {
      selected_quiz: { id: string; version: number; is_active: boolean }
      questions: Array<{ id: string }>
      stats: {
        questions_count: number
        rules_count: number
        encrypted_responses_count: number
        consent_records_count: number
      }
    }
    expect(overview.selected_quiz.id).toBe(seedInfo.quiz_id)
    expect(overview.stats.questions_count).toBe(20)
    expect(overview.stats.rules_count).toBe(80)
    expect(overview.stats.encrypted_responses_count).toBe(1)
    expect(overview.stats.consent_records_count).toBe(1)

    // Clone v1 into v2 and activate v2 -> v1 should be deactivated automatically
    const { res: resClone, out: outClone } = createMockRes()
    await postAdminQuizVersion(
      {
        scope: harness.container,
        auth_context: { actor_id: "usr_admin_1" },
        validatedBody: {
          title: "Find my plan v2",
          description: "Spring clinical refresh",
          is_active: true,
          clone_from_quiz_id: seedInfo.quiz_id,
        },
      } as never,
      resClone
    )
    expect(outClone.statusCode).toBe(201)
    const cloned = outClone.body as {
      quiz: { id: string; version: number; is_active: boolean }
      cloned_questions: number
    }
    expect(cloned.quiz.version).toBe(2)
    expect(cloned.cloned_questions).toBe(20)
    expect(harness.quizStore.get(seedInfo.quiz_id)?.is_active).toBe(false)

    // Switch active back to v1 cleanly
    const { res: resAct } = createMockRes()
    await postAdminQuizUpdate(
      {
        scope: harness.container,
        params: { id: seedInfo.quiz_id },
        auth_context: { actor_id: "usr_admin_1" },
        validatedBody: { is_active: true },
      } as never,
      resAct
    )
    expect(harness.quizStore.get(seedInfo.quiz_id)?.is_active).toBe(true)
    expect(harness.quizStore.get(cloned.quiz.id)?.is_active).toBe(false)
  })

  it("creates, updates, and deletes quiz questions, options, and recommendation rules", async () => {
    const harness = createQuizAdminHarness()
    const seedInfo = await seedQuizCatalogAndRules(harness.container)

    // Create new question with options + branching
    const { res: resQCreate, out: outQCreate } = createMockRes()
    await postAdminQuizQuestionCreate(
      {
        scope: harness.container,
        auth_context: { actor_id: "usr_admin_1" },
        validatedBody: {
          quiz_id: seedInfo.quiz_id,
          key: "hydration_habit",
          step_number: 4,
          step_key: "lifestyle",
          prompt: "How much plain water do you drink daily?",
          question_type: "single_choice",
          display_order: 25,
          is_required: false,
          branching_rule: { requires_goal_selected: "gut" },
          options: [
            { value: "low", label: "Under 1 L" },
            { value: "adequate", label: "2 L or more" },
          ],
        },
      } as never,
      resQCreate
    )
    expect(outQCreate.statusCode).toBe(201)
    const createdQ = (outQCreate.body as {
      question: { id: string; options: Array<{ value: string }> }
    }).question
    expect(createdQ.options).toHaveLength(2)

    // Update question & replace options
    const { res: resQUpd, out: outQUpd } = createMockRes()
    await postAdminQuizQuestionUpdate(
      {
        scope: harness.container,
        params: { id: createdQ.id },
        auth_context: { actor_id: "usr_admin_1" },
        validatedBody: {
          quiz_id: seedInfo.quiz_id,
          key: "hydration_habit",
          step_number: 4,
          step_key: "lifestyle",
          prompt: "Updated water intake question",
          question_type: "single_choice",
          display_order: 25,
          is_required: true,
          options: [
            { value: "low", label: "Under 1 L" },
            { value: "mid", label: "1-2 L" },
            { value: "high", label: "Over 2 L" },
          ],
        },
      } as never,
      resQUpd
    )
    expect(
      (outQUpd.body as { question: { options: unknown[] } }).question.options
    ).toHaveLength(3)

    // List questions verifying presence, then delete
    const { res: resQList, out: outQList } = createMockRes()
    await getAdminQuizQuestions(
      { scope: harness.container, query: { quiz_id: seedInfo.quiz_id } } as never,
      resQList
    )
    expect((outQList.body as { count: number }).count).toBe(21)

    const { res: resQDel } = createMockRes()
    await deleteAdminQuizQuestion(
      { scope: harness.container, params: { id: createdQ.id } } as never,
      resQDel
    )
    expect(harness.questionStore.has(createdQ.id)).toBe(false)

    // Recommendation rules pagination, create, update, delete
    const { res: resRList, out: outRList } = createMockRes()
    await getAdminQuizRules(
      {
        scope: harness.container,
        validatedQuery: { limit: 50, offset: 0, condition_type: "goal_selected" },
      } as never,
      resRList
    )
    expect((outRList.body as { rules: unknown[] }).rules.length).toBeGreaterThan(
      0
    )

    const { res: resRCreate, out: outRCreate } = createMockRes()
    await postAdminQuizRuleCreate(
      {
        scope: harness.container,
        auth_context: { actor_id: "usr_admin_1" },
        validatedBody: {
          code: "REC-99",
          condition_type: "lifestyle",
          condition_key: "hydration_habit",
          condition_value: "low",
          product_sku: "GUT-01",
          weight: 2.5,
          plain_reason_template: "Supports soluble fibre regularity.",
          is_active: true,
        },
      } as never,
      resRCreate
    )
    const createdRule = (
      outRCreate.body as { rule: { id: string; code: string; weight: number } }
    ).rule
    expect(createdRule.code).toBe("REC-99")

    const { res: resRUpd, out: outRUpd } = createMockRes()
    await postAdminQuizRuleUpdate(
      {
        scope: harness.container,
        params: { id: createdRule.id },
        auth_context: { actor_id: "usr_admin_1" },
        validatedBody: {
          code: "REC-99",
          condition_type: "lifestyle",
          condition_key: "hydration_habit",
          condition_value: "low",
          product_sku: "GUT-01",
          weight: 3.0,
          plain_reason_template: "Updated reason.",
          is_active: false,
        },
      } as never,
      resRUpd
    )
    expect(
      (outRUpd.body as { rule: { is_active: boolean } }).rule.is_active
    ).toBe(false)

    const { res: resRDel } = createMockRes()
    await deleteAdminQuizRule(
      { scope: harness.container, params: { id: createdRule.id } } as never,
      resRDel
    )
    expect(harness.ruleStore.has(createdRule.id)).toBe(false)
    expect(harness.auditLogs.length).toBeGreaterThan(0)
  })
})
