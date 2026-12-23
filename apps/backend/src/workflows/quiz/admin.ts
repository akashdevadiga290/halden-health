import type { MedusaContainer } from "@medusajs/framework/types"
import { MedusaError } from "@medusajs/framework/utils"
import {
  StepResponse,
  WorkflowResponse,
  createStep,
  createWorkflow,
} from "@medusajs/framework/workflows-sdk"
import { PRIVACY_MODULE } from "../../modules/privacy"
import { recordPrivacyAuditLog } from "../../modules/privacy/audit"
import type PrivacyModuleService from "../../modules/privacy/service"
import { QUIZ_MODULE } from "../../modules/quiz"
import {
  QUIZ_STEPS_CONFIG,
  seedQuizCatalogAndRules,
  type QuizBranchingRule,
} from "../../modules/quiz/seed"
import type QuizModuleService from "../../modules/quiz/service"

export type AdminOptionInput = {
  id?: string
  value: string
  label: string
  description?: string | null
  display_order?: number
  branching_tag?: string | null
}

export type AdminGetQuizOverviewInput = {
  quiz_id?: string | null
}

export type AdminCreateQuizVersionInput = {
  slug?: string
  title: string
  description?: string | null
  is_active?: boolean
  clone_from_quiz_id?: string | null
  admin_actor_id?: string | null
}

export type AdminUpdateQuizInput = {
  id: string
  title?: string
  description?: string | null
  is_active?: boolean
  admin_actor_id?: string | null
}

export type AdminUpsertQuestionInput = {
  id?: string
  quiz_id: string
  key: string
  step_number: number
  step_key: string
  step_label?: string
  prompt: string
  help_text?: string | null
  question_type:
    | "single_choice"
    | "multi_choice"
    | "ranked_goals"
    | "boolean"
    | "text"
    | "number"
  display_order?: number
  is_required?: boolean
  branching_rule?: QuizBranchingRule | Record<string, unknown> | null
  options?: AdminOptionInput[]
  admin_actor_id?: string | null
}

export type AdminDeleteQuestionInput = {
  id: string
  admin_actor_id?: string | null
}

export type AdminUpsertRecommendationRuleInput = {
  id?: string
  code: string
  condition_type: string
  condition_key: string
  condition_value: string
  product_sku: string
  weight: number
  plain_reason_template: string
  is_active?: boolean
  admin_actor_id?: string | null
}

export type AdminDeleteRecommendationRuleInput = {
  id: string
  admin_actor_id?: string | null
}

const STEP_LABEL_BY_NUMBER: Record<number, { key: string; label: string }> = {
  1: { key: "about_you", label: "About you" },
  2: { key: "goals", label: "Goals" },
  3: { key: "goal_deep_dive", label: "Goal deep-dive" },
  4: { key: "lifestyle", label: "Lifestyle" },
  5: { key: "safety", label: "Safety" },
  6: { key: "preferences", label: "Preferences" },
}

/**
 * Ensures at least the baseline v1 Quiz exists and loads non-PII admin overview statistics.
 */
async function executeAdminGetQuizOverview(
  container: MedusaContainer,
  input: AdminGetQuizOverviewInput
) {
  const quizService = container.resolve<QuizModuleService>(QUIZ_MODULE)

  let quizzes = await quizService.listQuizzes(
    {},
    { take: 50, order: { version: "DESC" } }
  )

  if (quizzes.length === 0) {
    await seedQuizCatalogAndRules(container)
    quizzes = await quizService.listQuizzes(
      {},
      { take: 50, order: { version: "DESC" } }
    )
  }

  const selectedQuiz =
    (input.quiz_id
      ? quizzes.find((q) => q.id === input.quiz_id)
      : undefined) ??
    quizzes.find((q) => q.is_active) ??
    quizzes[0]

  const questions = selectedQuiz
    ? await quizService.listQuestions(
        { quiz_id: selectedQuiz.id },
        { relations: ["options"], take: 200 }
      )
    : []

  const sortedQuestions = [...questions]
    .sort((a, b) => a.step_number - b.step_number || a.display_order - b.display_order)
    .map((q) => ({
      ...q,
      options: [...((q.options as Array<{ display_order?: number }>) ?? [])].sort(
        (a, b) => (a.display_order ?? 0) - (b.display_order ?? 0)
      ),
    }))

  const [, rulesCount] = await quizService.listAndCountRecommendationRules(
    {},
    { select: ["id"], take: 1 }
  )
  const [, responsesCount] = await quizService.listAndCountQuizResponses(
    {},
    { select: ["id"], take: 1 }
  )
  const [, regimensCount] = await quizService.listAndCountRegimen(
    {},
    { select: ["id"], take: 1 }
  )

  let consentCount = 0
  try {
    const privacy = container.resolve<PrivacyModuleService>(PRIVACY_MODULE, {
      allowUnregistered: true,
    })
    if (privacy) {
      const [, count] = await privacy.listAndCountConsentRecords(
        {},
        { select: ["id"], take: 1 }
      )
      consentCount = count
    }
  } catch {
    consentCount = 0
  }

  return {
    selected_quiz: selectedQuiz ?? null,
    quizzes,
    questions: sortedQuestions,
    stats: {
      questions_count: sortedQuestions.length,
      rules_count: rulesCount,
      encrypted_responses_count: responsesCount,
      regimens_count: regimensCount,
      consent_records_count: consentCount,
    },
  }
}

/**
 * Deactivates sibling Quiz versions with the same slug when activating a Quiz version.
 */
async function deactivateSiblingQuizVersions(
  quizService: QuizModuleService,
  slug: string,
  keepQuizId: string
): Promise<void> {
  const siblings = await quizService.listQuizzes({ slug }, { take: 50 })
  for (const sibling of siblings) {
    if (sibling.id !== keepQuizId && sibling.is_active) {
      await quizService.updateQuizzes({
        id: sibling.id,
        is_active: false,
      })
    }
  }
}

/**
 * Replaces or creates Option rows attached to a Question cleanly.
 */
async function syncQuestionOptions(
  quizService: QuizModuleService,
  questionId: string,
  incomingOptions: AdminOptionInput[]
) {
  const existing = await quizService.listOptions(
    { question_id: questionId },
    { take: 100 }
  )
  if (existing.length > 0) {
    await quizService.deleteOptions(existing.map((o) => o.id))
  }

  const created: Array<
    Awaited<ReturnType<QuizModuleService["retrieveOption"]>>
  > = []
  for (let i = 0; i < incomingOptions.length; i++) {
    const opt = incomingOptions[i]
    const row = await quizService.createOptions({
      question_id: questionId,
      value: opt.value.trim(),
      label: opt.label.trim(),
      description: opt.description?.trim() || null,
      display_order: opt.display_order ?? i + 1,
      branching_tag: opt.branching_tag?.trim() || null,
    })
    created.push(row)
  }
  return created
}

const adminGetQuizOverviewStep = createStep(
  "admin-get-quiz-overview",
  async (input: AdminGetQuizOverviewInput, { container }) => {
    const overview = await executeAdminGetQuizOverview(container, input)
    return new StepResponse(overview)
  }
)

/**
 * Retrieves Admin Quiz versions, questions/options, and non-PII privacy metrics.
 */
export const adminGetQuizOverviewWorkflow = createWorkflow(
  "admin-get-quiz-overview",
  function (input: AdminGetQuizOverviewInput) {
    const result = adminGetQuizOverviewStep(input)
    return new WorkflowResponse(result)
  }
)

const adminCreateQuizVersionStep = createStep(
  "admin-create-quiz-version",
  async (input: AdminCreateQuizVersionInput, { container }) => {
    const quizService = container.resolve<QuizModuleService>(QUIZ_MODULE)
    const slug = (input.slug ?? "find-my-plan").trim()
    const existing = await quizService.listQuizzes(
      { slug },
      { take: 50, order: { version: "DESC" } }
    )
    const nextVersion =
      existing.length > 0 ? Number(existing[0].version) + 1 : 1
    const isActive = Boolean(input.is_active)

    const createdQuiz = await quizService.createQuizzes({
      slug,
      version: nextVersion,
      title: input.title.trim(),
      description: input.description?.trim() || null,
      is_active: isActive,
      steps_config: QUIZ_STEPS_CONFIG as unknown as Record<string, unknown>,
    })

    if (isActive) {
      await deactivateSiblingQuizVersions(quizService, slug, createdQuiz.id)
    }

    let clonedQuestionCount = 0
    if (input.clone_from_quiz_id) {
      const sourceQuestions = await quizService.listQuestions(
        { quiz_id: input.clone_from_quiz_id },
        { relations: ["options"], take: 200 }
      )
      for (const q of sourceQuestions) {
        const clonedQuestion = await quizService.createQuestions({
          quiz_id: createdQuiz.id,
          key: q.key,
          step_number: q.step_number,
          step_key: q.step_key,
          step_label: q.step_label,
          prompt: q.prompt,
          help_text: q.help_text ?? null,
          question_type: q.question_type,
          display_order: q.display_order,
          is_required: q.is_required,
          branching_rule: q.branching_rule ?? null,
        })
        const sourceOpts =
          (q.options as Array<{
            value: string
            label: string
            description?: string | null
            display_order?: number
            branching_tag?: string | null
          }>) ?? []
        await syncQuestionOptions(quizService, clonedQuestion.id, sourceOpts)
        clonedQuestionCount += 1
      }
    }

    await recordPrivacyAuditLog(container, {
      actor_type: "admin",
      actor_id: input.admin_actor_id ?? null,
      action: "admin.quiz.version_created",
      entity_type: "quiz",
      entity_id: createdQuiz.id,
      after_state: {
        slug,
        version: nextVersion,
        is_active: isActive,
        cloned_questions: clonedQuestionCount,
      },
    })

    return new StepResponse({
      quiz: createdQuiz,
      cloned_questions: clonedQuestionCount,
    })
  }
)

/**
 * Creates a new Quiz version (optionally cloning questions and options from an existing version).
 */
export const adminCreateQuizVersionWorkflow = createWorkflow(
  "admin-create-quiz-version",
  function (input: AdminCreateQuizVersionInput) {
    const result = adminCreateQuizVersionStep(input)
    return new WorkflowResponse(result)
  }
)

const adminUpdateQuizStep = createStep(
  "admin-update-quiz",
  async (input: AdminUpdateQuizInput, { container }) => {
    const quizService = container.resolve<QuizModuleService>(QUIZ_MODULE)
    const existing = await quizService.retrieveQuiz(input.id)

    const updatePayload: Record<string, unknown> = { id: input.id }
    if (input.title !== undefined) {
      updatePayload.title = input.title.trim()
    }
    if (input.description !== undefined) {
      updatePayload.description = input.description?.trim() || null
    }
    if (input.is_active !== undefined) {
      updatePayload.is_active = input.is_active
    }

    const updated = await quizService.updateQuizzes(updatePayload)
    if (input.is_active === true) {
      await deactivateSiblingQuizVersions(
        quizService,
        existing.slug,
        updated.id
      )
    }

    await recordPrivacyAuditLog(container, {
      actor_type: "admin",
      actor_id: input.admin_actor_id ?? null,
      action: "admin.quiz.updated",
      entity_type: "quiz",
      entity_id: updated.id,
      after_state: {
        title: updated.title,
        is_active: updated.is_active,
      },
    })

    return new StepResponse({ quiz: updated })
  }
)

/**
 * Updates Quiz metadata or activates a specific Quiz version.
 */
export const adminUpdateQuizWorkflow = createWorkflow(
  "admin-update-quiz",
  function (input: AdminUpdateQuizInput) {
    const result = adminUpdateQuizStep(input)
    return new WorkflowResponse(result)
  }
)

const adminUpsertQuestionStep = createStep(
  "admin-upsert-question",
  async (input: AdminUpsertQuestionInput, { container }) => {
    const quizService = container.resolve<QuizModuleService>(QUIZ_MODULE)
    const stepDefaults = STEP_LABEL_BY_NUMBER[input.step_number]
    const resolvedStepKey =
      input.step_key.trim() || stepDefaults?.key || "about_you"
    const resolvedStepLabel =
      input.step_label?.trim() || stepDefaults?.label || resolvedStepKey

    const questionData = {
      quiz_id: input.quiz_id,
      key: input.key.trim(),
      step_number: input.step_number,
      step_key: resolvedStepKey,
      step_label: resolvedStepLabel,
      prompt: input.prompt.trim(),
      help_text: input.help_text?.trim() || null,
      question_type: input.question_type,
      display_order: input.display_order ?? 1,
      is_required: input.is_required ?? true,
      branching_rule:
        (input.branching_rule as Record<string, unknown> | null) ?? null,
    }

    const savedQuestion = input.id
      ? await quizService.updateQuestions({ id: input.id, ...questionData })
      : await quizService.createQuestions(questionData)

    const options =
      input.options !== undefined
        ? await syncQuestionOptions(quizService, savedQuestion.id, input.options)
        : await quizService.listOptions(
            { question_id: savedQuestion.id },
            { take: 100, order: { display_order: "ASC" } }
          )

    await recordPrivacyAuditLog(container, {
      actor_type: "admin",
      actor_id: input.admin_actor_id ?? null,
      action: input.id ? "admin.quiz.question_updated" : "admin.quiz.question_created",
      entity_type: "quiz_question",
      entity_id: savedQuestion.id,
      after_state: {
        quiz_id: savedQuestion.quiz_id,
        key: savedQuestion.key,
        step_number: savedQuestion.step_number,
        option_count: options.length,
      },
    })

    return new StepResponse({
      question: {
        ...savedQuestion,
        options,
      },
    })
  }
)

/**
 * Creates or updates a Quiz Question along with its selectable Options and branching rules.
 */
export const adminUpsertQuestionWorkflow = createWorkflow(
  "admin-upsert-question",
  function (input: AdminUpsertQuestionInput) {
    const result = adminUpsertQuestionStep(input)
    return new WorkflowResponse(result)
  }
)

const adminDeleteQuestionStep = createStep(
  "admin-delete-question",
  async (input: AdminDeleteQuestionInput, { container }) => {
    const quizService = container.resolve<QuizModuleService>(QUIZ_MODULE)
    const existing = await quizService.retrieveQuestion(input.id)
    const options = await quizService.listOptions(
      { question_id: existing.id },
      { take: 100 }
    )
    if (options.length > 0) {
      await quizService.deleteOptions(options.map((o) => o.id))
    }
    await quizService.deleteQuestions(existing.id)

    await recordPrivacyAuditLog(container, {
      actor_type: "admin",
      actor_id: input.admin_actor_id ?? null,
      action: "admin.quiz.question_deleted",
      entity_type: "quiz_question",
      entity_id: existing.id,
      before_state: { key: existing.key, quiz_id: existing.quiz_id },
    })

    return new StepResponse({ id: existing.id, deleted: true })
  }
)

/**
 * Deletes a Quiz Question and its associated Option rows.
 */
export const adminDeleteQuestionWorkflow = createWorkflow(
  "admin-delete-question",
  function (input: AdminDeleteQuestionInput) {
    const result = adminDeleteQuestionStep(input)
    return new WorkflowResponse(result)
  }
)

const adminUpsertRecommendationRuleStep = createStep(
  "admin-upsert-recommendation-rule",
  async (input: AdminUpsertRecommendationRuleInput, { container }) => {
    const quizService = container.resolve<QuizModuleService>(QUIZ_MODULE)

    const payload = {
      code: input.code.trim().toUpperCase(),
      condition_type: input.condition_type.trim(),
      condition_key: input.condition_key.trim(),
      condition_value: input.condition_value.trim(),
      product_sku: input.product_sku.trim().toUpperCase(),
      weight: Number(input.weight),
      plain_reason_template: input.plain_reason_template.trim(),
      is_active: input.is_active ?? true,
    }

    if (Number.isNaN(payload.weight) || payload.weight < 0) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Recommendation rule weight must be a non-negative number."
      )
    }

    const rule = input.id
      ? await quizService.updateRecommendationRules({ id: input.id, ...payload })
      : await quizService.createRecommendationRules(payload)

    await recordPrivacyAuditLog(container, {
      actor_type: "admin",
      actor_id: input.admin_actor_id ?? null,
      action: input.id ? "admin.quiz.rule_updated" : "admin.quiz.rule_created",
      entity_type: "quiz_recommendation_rule",
      entity_id: rule.id,
      after_state: {
        code: rule.code,
        product_sku: rule.product_sku,
        is_active: rule.is_active,
      },
    })

    return new StepResponse({ rule })
  }
)

/**
 * Creates or updates a weighted Quiz RecommendationRule mapping answer conditions to a product SKU.
 */
export const adminUpsertRecommendationRuleWorkflow = createWorkflow(
  "admin-upsert-recommendation-rule",
  function (input: AdminUpsertRecommendationRuleInput) {
    const result = adminUpsertRecommendationRuleStep(input)
    return new WorkflowResponse(result)
  }
)

const adminDeleteRecommendationRuleStep = createStep(
  "admin-delete-recommendation-rule",
  async (input: AdminDeleteRecommendationRuleInput, { container }) => {
    const quizService = container.resolve<QuizModuleService>(QUIZ_MODULE)
    const existing = await quizService.retrieveRecommendationRule(input.id)
    await quizService.deleteRecommendationRules(existing.id)

    await recordPrivacyAuditLog(container, {
      actor_type: "admin",
      actor_id: input.admin_actor_id ?? null,
      action: "admin.quiz.rule_deleted",
      entity_type: "quiz_recommendation_rule",
      entity_id: existing.id,
      before_state: { code: existing.code, product_sku: existing.product_sku },
    })

    return new StepResponse({ id: existing.id, deleted: true })
  }
)

/**
 * Deletes a Quiz RecommendationRule by ID.
 */
export const adminDeleteRecommendationRuleWorkflow = createWorkflow(
  "admin-delete-recommendation-rule",
  function (input: AdminDeleteRecommendationRuleInput) {
    const result = adminDeleteRecommendationRuleStep(input)
    return new WorkflowResponse(result)
  }
)
