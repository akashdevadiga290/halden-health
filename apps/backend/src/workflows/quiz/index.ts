import type { MedusaContainer } from "@medusajs/framework/types"
import { MedusaError } from "@medusajs/framework/utils"
import {
  StepResponse,
  WorkflowResponse,
  createStep,
  createWorkflow,
} from "@medusajs/framework/workflows-sdk"
import { recordPrivacyAuditLog } from "../../modules/privacy/audit"
import {
  ensureQuizConsentRecorded,
  linkAnonymousConsentsToCustomer,
  type ConsentSubmissionInput,
} from "../../modules/privacy/consent"
import {
  createExpiringResumeToken,
  decryptQuizAnswers,
  encryptQuizAnswers,
  hashResumeToken,
  type QuizAnswersMap,
} from "../../modules/quiz/encryption"
import {
  buildQuizRegimen,
  filterVisibleQuizQuestions,
  groupRegimenItemsByDailyTiming,
  isUnder18Answer,
  type BuildQuizRegimenResult,
  type HydratedQuestionRecord,
} from "../../modules/quiz/engine"
import { QUIZ_MODULE } from "../../modules/quiz"
import {
  sendQuizPlanEmail,
  sendQuizResumeEmail,
  type QuizPlanEmailResult,
  type QuizResumeEmailResult,
} from "../../modules/quiz/notifications"
import { seedQuizCatalogAndRules } from "../../modules/quiz/seed"
import type QuizModuleService from "../../modules/quiz/service"
import type { RecommendationRuleFixture } from "../../scripts/seed-data/recommendation-rules"

export type GetCurrentQuizInput = {
  partial_answers?: QuizAnswersMap
}

export type SubmitQuizResponseInput = {
  response_id?: string | null
  quiz_id?: string | null
  customer_id?: string | null
  anonymous_id?: string | null
  consent_id?: string | null
  consent?: ConsentSubmissionInput | null
  ip?: string | null
  user_agent?: string | null
  current_step?: number
  answers?: QuizAnswersMap
  complete?: boolean
  save_and_resume?: boolean
  resume_email?: string | null
}

export type GetQuizRegimenInput = {
  response_id: string
  customer_id?: string | null
  anonymous_id?: string | null
  resume_token?: string | null
}

export type ResumeQuizByTokenInput = {
  token: string
  customer_id?: string | null
  anonymous_id?: string | null
}

export type SendQuizSaveLinkInput = {
  response_id: string
  email: string
  customer_id?: string | null
  anonymous_id?: string | null
}

export type LinkQuizResponsesInput = {
  customer_id: string
  anonymous_id: string
}

/**
 * Loads the active Quiz, questions, and options, auto-seeding the default v1
 * Find my plan questionnaire idempotently if none exists yet.
 */
async function loadActiveQuizWithQuestions(container: MedusaContainer) {
  const quizService = container.resolve<QuizModuleService>(QUIZ_MODULE)

  let quizzes = await quizService.listQuizzes(
    { is_active: true },
    { take: 10, order: { version: "DESC" } }
  )

  if (quizzes.length === 0) {
    await seedQuizCatalogAndRules(container)
    quizzes = await quizService.listQuizzes(
      { is_active: true },
      { take: 10, order: { version: "DESC" } }
    )
  }

  const quiz = quizzes[0]
  if (!quiz) {
    throw new MedusaError(
      MedusaError.Types.NOT_FOUND,
      "No active quiz definition was found."
    )
  }

  const questions = await quizService.listQuestions(
    { quiz_id: quiz.id },
    { relations: ["options"], take: 100 }
  )

  return {
    quiz,
    questions: questions as unknown as HydratedQuestionRecord[],
  }
}

/**
 * Loads active RecommendationRule records mapped into the engine fixture format.
 */
async function loadActiveRecommendationRules(
  quizService: QuizModuleService
): Promise<RecommendationRuleFixture[]> {
  const rows = await quizService.listRecommendationRules(
    { is_active: true },
    { take: 1000 }
  )
  return rows.map((row) => ({
    code: row.code,
    condition_type:
      row.condition_type as RecommendationRuleFixture["condition_type"],
    condition_key: row.condition_key,
    condition_value: row.condition_value,
    product_sku: row.product_sku,
    weight: Number(row.weight),
    plain_reason_template: row.plain_reason_template,
  }))
}

/**
 * Verifies caller ownership for a QuizResponse via customer_id, anonymous_id, or resume_token.
 */
function assertQuizResponseAccess(
  response: {
    id: string
    customer_id?: string | null
    anonymous_id?: string | null
    resume_token_hash?: string | null
    resume_token_expires_at?: Date | string | null
  },
  actor: {
    customer_id?: string | null
    anonymous_id?: string | null
    resume_token?: string | null
  }
): void {
  if (actor.customer_id && response.customer_id === actor.customer_id) {
    return
  }
  if (
    actor.anonymous_id &&
    response.anonymous_id &&
    response.anonymous_id === actor.anonymous_id
  ) {
    return
  }
  if (actor.resume_token && response.resume_token_hash) {
    const incomingHash = hashResumeToken(actor.resume_token)
    const exp = response.resume_token_expires_at
      ? new Date(response.resume_token_expires_at)
      : null
    if (
      incomingHash === response.resume_token_hash &&
      exp &&
      exp.getTime() > Date.now()
    ) {
      return
    }
  }

  // Allow ownerless anonymous draft lookup ONLY if neither customer nor anonymous_id was bound on record
  if (!response.customer_id && !response.anonymous_id) {
    return
  }

  throw new MedusaError(
    MedusaError.Types.NOT_FOUND,
    `QuizResponse '${response.id}' was not found.`
  )
}

/**
 * Persists a newly computed Regimen record for a completed or age-stopped QuizResponse.
 */
async function saveQuizRegimenRecord(
  quizService: QuizModuleService,
  params: {
    response_id: string
    customer_id?: string | null
    anonymous_id?: string | null
    built: BuildQuizRegimenResult
  }
) {
  const existing = await quizService.listRegimen(
    { response_id: params.response_id },
    { take: 1 }
  )

  const payload = {
    response_id: params.response_id,
    customer_id: params.customer_id ?? null,
    anonymous_id: params.anonymous_id ?? null,
    headline_summary: params.built.headline_summary,
    items: params.built.items as unknown as Record<string, unknown>,
    daily_schedule: (params.built.daily_schedule ??
      groupRegimenItemsByDailyTiming(
        params.built.items
      )) as unknown as Record<string, unknown>,
    removed_for_safety: params.built
      .removed_for_safety as unknown as Record<string, unknown>,
    safety_notices: params.built
      .safety_notices as unknown as Record<string, unknown>,
    under_18_blocked: params.built.under_18_blocked,
    metadata: {
      stopped_reason: params.built.stopped_reason,
      excluded_by_diet_count: params.built.excluded_by_diet_count,
    } as Record<string, unknown>,
  }

  if (existing[0]) {
    return quizService.updateRegimen({
      id: existing[0].id,
      ...payload,
    })
  }

  return quizService.createRegimen(payload)
}

/**
 * Executes the full consent-gated submission, field-level encryption, optional resume-link email,
 * safety screening, and regimen generation workflow logic without logging answers.
 */
async function executeSubmitQuizResponse(
  container: MedusaContainer,
  input: SubmitQuizResponseInput
) {
  const quizService = container.resolve<QuizModuleService>(QUIZ_MODULE)

  // 1. Enforce explicit consent BEFORE any answer processing or persistence
  const consentRecord = await ensureQuizConsentRecorded(container, {
    customer_id: input.customer_id ?? null,
    anonymous_id: input.anonymous_id ?? null,
    consent_id: input.consent_id ?? null,
    consent: input.consent ?? null,
    ip: input.ip ?? null,
    user_agent: input.user_agent ?? null,
  })

  const { quiz, questions } = await loadActiveQuizWithQuestions(container)
  let existingResponse: Awaited<
    ReturnType<QuizModuleService["retrieveQuizResponse"]>
  > | null = null
  let priorAnswers: QuizAnswersMap = {}

  if (input.response_id) {
    existingResponse = await quizService.retrieveQuizResponse(input.response_id)
    assertQuizResponseAccess(existingResponse, {
      customer_id: input.customer_id,
      anonymous_id: input.anonymous_id,
    })
    priorAnswers = decryptQuizAnswers(existingResponse.encrypted_answers)
  }

  const mergedAnswers: QuizAnswersMap = {
    ...priorAnswers,
    ...(input.answers ?? {}),
  }

  // 2. Encrypt answers at field level (AES-256-GCM) — stored strictly in quiz module
  const encryptedAnswers = encryptQuizAnswers(mergedAnswers)

  const under18 = isUnder18Answer(mergedAnswers)
  const shouldComplete =
    under18 ||
    (input.complete !== undefined
      ? input.complete
      : !input.save_and_resume)

  const status: "in_progress" | "completed" | "stopped_under_18" = under18
    ? "stopped_under_18"
    : shouldComplete
    ? "completed"
    : "in_progress"

  const currentStep = under18 ? 1 : input.current_step ?? (shouldComplete ? 6 : 1)

  let resumeEmailResult: QuizResumeEmailResult | null = null
  let resumeTokenHash: string | null =
    existingResponse?.resume_token_hash ?? null
  let resumeExpiresAt: Date | null = existingResponse?.resume_token_expires_at
    ? new Date(existingResponse.resume_token_expires_at)
    : null
  let generatedResumeToken: string | null = null

  if (input.save_and_resume || input.resume_email) {
    const tokenBundle = createExpiringResumeToken()
    generatedResumeToken = tokenBundle.raw_token
    resumeTokenHash = tokenBundle.token_hash
    resumeExpiresAt = tokenBundle.expires_at
  }

  const responsePayload = {
    quiz_id: input.quiz_id ?? existingResponse?.quiz_id ?? quiz.id,
    quiz_version: quiz.version,
    customer_id:
      input.customer_id ?? existingResponse?.customer_id ?? null,
    anonymous_id:
      input.anonymous_id ?? existingResponse?.anonymous_id ?? null,
    consent_id: consentRecord.id,
    status,
    current_step: currentStep,
    encrypted_answers: encryptedAnswers as unknown as Record<string, unknown>,
    completed_at:
      status === "completed" || status === "stopped_under_18"
        ? new Date()
        : null,
    resume_token_hash: resumeTokenHash,
    resume_token_expires_at: resumeExpiresAt,
  }

  const savedResponse = existingResponse
    ? await quizService.updateQuizResponses({
        id: existingResponse.id,
        ...responsePayload,
      })
    : await quizService.createQuizResponses(responsePayload)

  if (generatedResumeToken && resumeExpiresAt && input.resume_email) {
    resumeEmailResult = await sendQuizResumeEmail(container, {
      response_id: savedResponse.id,
      recipient_email: input.resume_email,
      resume_token: generatedResumeToken,
      expires_at: resumeExpiresAt,
    })
  }

  let savedRegimen: BuildQuizRegimenResult | null = null
  let savedRegimenId: string | null = null
  if (status === "completed" || status === "stopped_under_18") {
    const activeRules = await loadActiveRecommendationRules(quizService)
    savedRegimen = await buildQuizRegimen(container, {
      answers: mergedAnswers,
      rules: activeRules,
    })
    const storedReg = await saveQuizRegimenRecord(quizService, {
      response_id: savedResponse.id,
      customer_id: savedResponse.customer_id,
      anonymous_id: savedResponse.anonymous_id,
      built: savedRegimen,
    })
    savedRegimenId = storedReg.id
  }

  const visibleQuestions = filterVisibleQuizQuestions(questions, mergedAnswers)

  // Write privacy audit entry containing ZERO quiz answer fields
  await recordPrivacyAuditLog(container, {
    actor_type: input.customer_id ? "customer" : "system",
    actor_id: input.customer_id ?? input.anonymous_id ?? null,
    action:
      status === "stopped_under_18"
        ? "quiz.stopped_under_18"
        : status === "completed"
        ? "quiz.completed"
        : "quiz.saved_progress",
    entity_type: "quiz_response",
    entity_id: savedResponse.id,
    after_state: {
      status: savedResponse.status,
      current_step: savedResponse.current_step,
      consent_id: consentRecord.id,
      quiz_version: savedResponse.quiz_version,
    },
    metadata: {
      has_resume_token: Boolean(resumeTokenHash),
    },
  })

  return {
    response_id: savedResponse.id,
    quiz_id: savedResponse.quiz_id,
    quiz_version: savedResponse.quiz_version,
    consent_id: savedResponse.consent_id,
    status: savedResponse.status,
    current_step: savedResponse.current_step,
    under_18_blocked: status === "stopped_under_18",
    next_questions: visibleQuestions,
    regimen_id: savedRegimenId,
    regimen: savedRegimen,
    resume_expires_at: resumeExpiresAt ? resumeExpiresAt.toISOString() : null,
    resume_email: resumeEmailResult
      ? {
          sent: resumeEmailResult.sent,
          skipped_reason: resumeEmailResult.skipped_reason ?? null,
          expires_at: resumeEmailResult.expires_at,
          resume_url: resumeEmailResult.sent
            ? null
            : resumeEmailResult.resume_url,
        }
      : null,
  }
}

const getCurrentQuizStep = createStep(
  "get-current-quiz",
  async (input: GetCurrentQuizInput, { container }) => {
    const { quiz, questions } = await loadActiveQuizWithQuestions(container)
    const filtered = filterVisibleQuizQuestions(
      questions,
      input.partial_answers ?? {}
    )
    const payload = {
      quiz: {
        id: quiz.id,
        slug: quiz.slug,
        version: quiz.version,
        title: quiz.title,
        description: quiz.description,
        steps_config: quiz.steps_config,
      },
      questions: filtered,
      under_18_stopped: isUnder18Answer(input.partial_answers ?? {}),
    }
    return new StepResponse(payload)
  }
)

/**
 * Fetches the active versioned Quiz and applies branching rules to return visible questions.
 */
export const getCurrentQuizWorkflow = createWorkflow(
  "get-current-quiz",
  function (input: GetCurrentQuizInput) {
    const result = getCurrentQuizStep(input)
    return new WorkflowResponse(result)
  }
)

const submitQuizResponseStep = createStep(
  "submit-quiz-response",
  async (input: SubmitQuizResponseInput, { container }) => {
    const result = await executeSubmitQuizResponse(container, input)
    return new StepResponse(result)
  }
)

/**
 * Validates explicit consent, encrypts quiz answers via AES-256-GCM, optionally sends
 * an expiring save-and-resume link, runs Safety first, and persists a 2-4 product Regimen.
 */
export const submitQuizResponseWorkflow = createWorkflow(
  "submit-quiz-response",
  function (input: SubmitQuizResponseInput) {
    const result = submitQuizResponseStep(input)
    return new WorkflowResponse(result)
  }
)

const getQuizRegimenStep = createStep(
  "get-quiz-regimen",
  async (input: GetQuizRegimenInput, { container }) => {
    const quizService = container.resolve<QuizModuleService>(QUIZ_MODULE)
    const response = await quizService.retrieveQuizResponse(input.response_id)
    assertQuizResponseAccess(response, {
      customer_id: input.customer_id,
      anonymous_id: input.anonymous_id,
      resume_token: input.resume_token,
    })

    const existingRegimens = await quizService.listRegimen(
      { response_id: response.id },
      { take: 1 }
    )

    let regimenOutput: BuildQuizRegimenResult
    let regimenRecordId: string | null = null
    let regimenName: string | null = null
    let isSaved = false
    let savedAt: string | null = null
    let editedByCustomer = false

    if (existingRegimens[0]) {
      const reg = existingRegimens[0] as unknown as {
        id: string
        name?: string | null
        is_saved?: boolean
        saved_at?: Date | string | null
        edited_by_customer?: boolean
        daily_schedule?: BuildQuizRegimenResult["daily_schedule"]
        under_18_blocked: boolean
        headline_summary: string
        items: BuildQuizRegimenResult["items"]
        removed_for_safety: BuildQuizRegimenResult["removed_for_safety"]
        safety_notices: string[]
        metadata?: Record<string, unknown> | null
      }
      const meta = (reg.metadata ?? {}) as Record<string, unknown>
      const items = (reg.items as unknown as BuildQuizRegimenResult["items"]) ?? []
      regimenRecordId = reg.id
      regimenName = reg.name ?? null
      isSaved = Boolean(reg.is_saved)
      savedAt = reg.saved_at ? new Date(reg.saved_at).toISOString() : null
      editedByCustomer = Boolean(reg.edited_by_customer)
      regimenOutput = {
        under_18_blocked: reg.under_18_blocked,
        stopped_reason:
          typeof meta.stopped_reason === "string" ? meta.stopped_reason : null,
        headline_summary: reg.headline_summary,
        items,
        daily_schedule:
          reg.daily_schedule && Array.isArray(reg.daily_schedule.morning)
            ? reg.daily_schedule
            : groupRegimenItemsByDailyTiming(items),
        removed_for_safety:
          (reg.removed_for_safety as unknown as BuildQuizRegimenResult["removed_for_safety"]) ??
          [],
        safety_notices:
          (reg.safety_notices as unknown as string[]) ?? [],
        excluded_by_diet_count:
          typeof meta.excluded_by_diet_count === "number"
            ? meta.excluded_by_diet_count
            : 0,
      }
    } else {
      const decrypted = decryptQuizAnswers(response.encrypted_answers)
      const rules = await loadActiveRecommendationRules(quizService)
      regimenOutput = await buildQuizRegimen(container, {
        answers: decrypted,
        rules,
      })
      const created = await saveQuizRegimenRecord(quizService, {
        response_id: response.id,
        customer_id: response.customer_id,
        anonymous_id: response.anonymous_id,
        built: regimenOutput,
      })
      regimenRecordId = created.id
    }

    return new StepResponse({
      id: regimenRecordId,
      regimen_id: regimenRecordId,
      response_id: response.id,
      quiz_version: response.quiz_version,
      status: response.status,
      consent_id: response.consent_id,
      name: regimenName,
      is_saved: isSaved,
      saved_at: savedAt,
      edited_by_customer: editedByCustomer,
      ...regimenOutput,
    })
  }
)

/**
 * Retrieves or generates the personalized Safety-checked 2-4 product Regimen for a quiz response.
 */
export const getQuizRegimenWorkflow = createWorkflow(
  "get-quiz-regimen",
  function (input: GetQuizRegimenInput) {
    const result = getQuizRegimenStep(input)
    return new WorkflowResponse(result)
  }
)

const sendQuizSaveLinkStep = createStep(
  "send-quiz-save-link",
  async (input: SendQuizSaveLinkInput, { container }) => {
    const quizService = container.resolve<QuizModuleService>(QUIZ_MODULE)
    const response = await quizService.retrieveQuizResponse(input.response_id)
    assertQuizResponseAccess(response, {
      customer_id: input.customer_id,
      anonymous_id: input.anonymous_id,
    })

    const tokenBundle = createExpiringResumeToken()
    await quizService.updateQuizResponses({
      id: response.id,
      resume_token_hash: tokenBundle.token_hash,
      resume_token_expires_at: tokenBundle.expires_at,
    })

    const emailResult = await sendQuizResumeEmail(container, {
      response_id: response.id,
      recipient_email: input.email,
      resume_token: tokenBundle.raw_token,
      expires_at: tokenBundle.expires_at,
    })

    return new StepResponse({
      response_id: response.id,
      sent: emailResult.sent,
      expires_at: emailResult.expires_at,
      skipped_reason: emailResult.skipped_reason ?? null,
      resume_url: emailResult.sent ? null : emailResult.resume_url,
    })
  }
)

/**
 * Generates an expiring hashed save-and-resume link for an existing encrypted quiz response
 * and emails it via Resend without exposing any quiz answer contents.
 */
export const sendQuizSaveLinkWorkflow = createWorkflow(
  "send-quiz-save-link",
  function (input: SendQuizSaveLinkInput) {
    const result = sendQuizSaveLinkStep(input)
    return new WorkflowResponse(result)
  }
)

const resumeQuizByTokenStep = createStep(
  "resume-quiz-by-token",
  async (input: ResumeQuizByTokenInput, { container }) => {
    const quizService = container.resolve<QuizModuleService>(QUIZ_MODULE)
    const tokenHash = hashResumeToken(input.token)
    const matches = await quizService.listQuizResponses(
      { resume_token_hash: tokenHash },
      { take: 1 }
    )
    const response = matches[0]
    if (!response) {
      throw new MedusaError(
        MedusaError.Types.NOT_FOUND,
        "Quiz resume link is invalid or was not found."
      )
    }

    const expiresAt = response.resume_token_expires_at
      ? new Date(response.resume_token_expires_at)
      : null
    if (!expiresAt || expiresAt.getTime() <= Date.now()) {
      throw new MedusaError(
        MedusaError.Types.NOT_ALLOWED,
        "Quiz resume link has expired. Please start or save a new session."
      )
    }

    await ensureQuizConsentRecorded(container, {
      consent_id: response.consent_id,
      customer_id: response.customer_id,
      anonymous_id: response.anonymous_id,
    })

    const answers = decryptQuizAnswers(response.encrypted_answers)
    const { quiz, questions } = await loadActiveQuizWithQuestions(container)
    const nextQuestions = filterVisibleQuizQuestions(questions, answers)

    return new StepResponse({
      response_id: response.id,
      quiz_id: quiz.id,
      quiz_version: response.quiz_version,
      consent_id: response.consent_id,
      status: response.status,
      current_step: response.current_step,
      anonymous_id: response.anonymous_id,
      answers,
      next_questions: nextQuestions,
      expires_at: expiresAt.toISOString(),
    })
  }
)

/**
 * Validates an expiring save-and-resume token, verifies active consent, decrypts the saved answers,
 * and returns the filtered questionnaire state so the customer can continue seamlessly.
 */
export const resumeQuizByTokenWorkflow = createWorkflow(
  "resume-quiz-by-token",
  function (input: ResumeQuizByTokenInput) {
    const result = resumeQuizByTokenStep(input)
    return new WorkflowResponse(result)
  }
)

const linkQuizResponsesToCustomerStep = createStep(
  "link-quiz-responses-to-customer",
  async (input: LinkQuizResponsesInput, { container }) => {
    const quizService = container.resolve<QuizModuleService>(QUIZ_MODULE)
    const candidates = await quizService.listQuizResponses(
      { anonymous_id: input.anonymous_id },
      { take: 100 }
    )

    const linkedResponseIds: string[] = []
    for (const row of candidates) {
      if (row.customer_id && row.customer_id !== input.customer_id) {
        continue
      }
      if (row.customer_id !== input.customer_id || !row.linked_at) {
        await quizService.updateQuizResponses({
          id: row.id,
          customer_id: input.customer_id,
          linked_at: new Date(),
        })
      }
      linkedResponseIds.push(row.id)

      const regimens = await quizService.listRegimen(
        { response_id: row.id },
        { take: 10 }
      )
      for (const reg of regimens) {
        if (reg.customer_id !== input.customer_id) {
          await quizService.updateRegimen({
            id: reg.id,
            customer_id: input.customer_id,
          })
        }
      }
    }

    const linkedConsents = await linkAnonymousConsentsToCustomer(
      container,
      input.anonymous_id,
      input.customer_id
    )

    if (linkedResponseIds.length > 0 || linkedConsents > 0) {
      await recordPrivacyAuditLog(container, {
        actor_type: "customer",
        actor_id: input.customer_id,
        action: "quiz.anonymous_responses_linked",
        entity_type: "customer",
        entity_id: input.customer_id,
        after_state: {
          linked_response_ids: linkedResponseIds,
          linked_consent_count: linkedConsents,
        },
        metadata: {
          anonymous_id: input.anonymous_id,
        },
      })
    }

    return new StepResponse({
      customer_id: input.customer_id,
      anonymous_id: input.anonymous_id,
      linked_response_ids: linkedResponseIds,
      linked_consent_count: linkedConsents,
    })
  }
)

/**
 * Attaches anonymous quiz responses, regimens, and explicit consent records to a newly
 * authenticated or signed-up customer account without leaking any answer payloads.
 */
export const linkQuizResponsesToCustomerWorkflow = createWorkflow(
  "link-quiz-responses-to-customer",
  function (input: LinkQuizResponsesInput) {
    const result = linkQuizResponsesToCustomerStep(input)
    return new WorkflowResponse(result)
  }
)

export type SendQuizPlanInput = {
  response_id: string
  email: string
  customer_id?: string | null
  anonymous_id?: string | null
}

const sendQuizPlanStep = createStep(
  "send-quiz-plan",
  async (
    input: SendQuizPlanInput,
    { container }
  ): Promise<StepResponse<QuizPlanEmailResult>> => {
    const quizService = container.resolve<QuizModuleService>(QUIZ_MODULE)
    const response = await quizService.retrieveQuizResponse(input.response_id)

    if (
      response.customer_id &&
      input.customer_id &&
      response.customer_id !== input.customer_id
    ) {
      throw new MedusaError(
        MedusaError.Types.NOT_ALLOWED,
        "You do not have access to this quiz plan."
      )
    }
    if (
      !response.customer_id &&
      response.anonymous_id &&
      input.anonymous_id &&
      response.anonymous_id !== input.anonymous_id
    ) {
      throw new MedusaError(
        MedusaError.Types.NOT_ALLOWED,
        "Anonymous session does not match this quiz plan."
      )
    }

    const regimens = await quizService.listRegimen(
      { response_id: response.id },
      { take: 1, order: { created_at: "DESC" } }
    )
    const regimen = regimens[0]
    if (!regimen) {
      throw new MedusaError(
        MedusaError.Types.NOT_FOUND,
        `No personalized regimen has been built yet for quiz response '${response.id}'.`
      )
    }

    const emailResult = await sendQuizPlanEmail(container, {
      response_id: response.id,
      recipient_email: input.email,
      headline_summary: regimen.headline_summary,
      items: Array.isArray(regimen.items) ? regimen.items : [],
    })

    await recordPrivacyAuditLog(container, {
      actor_type: input.customer_id ? "customer" : "system",
      actor_id: input.customer_id ?? input.anonymous_id ?? response.id,
      action: "quiz.plan_emailed",
      entity_type: "quiz_response",
      entity_id: response.id,
      after_state: {
        sent: emailResult.sent,
        regimen_id: regimen.id,
      },
    })

    return new StepResponse(emailResult)
  }
)

/**
 * Emails a customer their personalized regimen plan summary via Resend / Mailpit
 * without including any raw quiz health answers.
 */
export const sendQuizPlanWorkflow = createWorkflow(
  "send-quiz-plan",
  function (input: SendQuizPlanInput) {
    const result = sendQuizPlanStep(input)
    return new WorkflowResponse(result)
  }
)

export * from "./admin"
export * from "./regimen"
